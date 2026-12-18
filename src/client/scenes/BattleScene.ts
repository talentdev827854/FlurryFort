import * as Phaser from 'phaser';
import { Scene } from 'phaser';
import { createBattle, isOver, pauseBattle, startBattle, stepBattle, stepSetup } from '../../shared/sim/battle';
import { GAME_CONFIG } from '../../shared/sim/config';
import { findSnowman, outfitStage, TREE_ID } from '../../shared/sim/entities';
import { nextRound, ROUND_COUNT, roundRules } from '../../shared/sim/rounds';
import type { BattleEvent, GameState, GiftKind, Reward, Snowman } from '../../shared/sim/types';
import { fetchLeaderboard, submitResult } from '../services/api';
import { getCrystals, setCrystals, setPendingReward, setSelectedRound, takeReward } from '../services/progress';
import { shareResult } from '../services/share';
import { sfx } from '../audio/sfx';
import { Callouts } from '../ui/Callouts';
import { GameHUD, HUD_HEIGHT } from '../ui/GameHUD';
import { PauseMenu } from '../ui/PauseMenu';
import { ResultsScreen, type MatchSummary } from '../ui/ResultsScreen';
import { Battlefield } from '../battle/Battlefield';
import { Scenery } from '../battle/Scenery';
import { SnowmanView } from '../battle/SnowmanView';
import { TreeView } from '../battle/TreeView';
import { MoveControls } from '../battle/MoveControls';
import {
  backgroundFor,
  COLORS,
  FOOT_OFFSET,
  iconKey,
  loadBackground,
  portraitKey,
  REWARD_INFO,
  ROLE_INFO,
  textStyle,
  TEXTURES,
  type BackgroundArt,
} from '../theme';

const { tree, spawn } = GAME_CONFIG;

/** Short fade between rounds, so the screen never flashes empty. */
const FADE_MS = 280;

const GIFT_TEXT: Record<GiftKind, string> = {
  speed: 'SPEEDY BOOTS!',
  slow: 'BLUE IS SLOWED!',
  shield: 'TREE SHIELD!',
};

/** One tip for the retry, based on how the round was lost. */
const lossHint = (state: GameState): string => {
  if (state.overtime) return 'When time runs out, send every snowman at the giant: it has to go down!';
  if (state.redLosses >= 6) return 'A snowman without mittens is one hit from falling: walk it back to safety.';
  if (state.knockouts < state.elapsedTime / 4000) return 'Move your snowmen forward to hit blue before it reaches the tree.';
  return 'Keep one snowman next to the tree: it blocks snowballs thrown at it.';
};

export type BattleData = { round?: number };

/** Seconds of setup before blue starts moving. The player can already move snowmen. */
const COUNTDOWN_SECONDS = 3;
const SNOWBALL_SIZE = 16;
const SNOWBALL_SHADOW_WIDTH = 13;
/** Peak height of a throw's arc, as a fraction of the throw distance (capped). */
const ARC_FACTOR = 0.2;
const ARC_MAX = 42;

type BallSprites = { ball: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image };

export class BattleScene extends Scene {
  private state!: GameState;
  private field!: Battlefield;
  private units!: Phaser.GameObjects.Container;
  private views = new Map<string, SnowmanView>();
  private balls = new Map<string, BallSprites>();
  private ballPool: BallSprites[] = [];
  /** Layer for tracks and snowball shadows, on the ground under the snowmen. */
  private ballShadows!: Phaser.GameObjects.Container;
  private controls!: MoveControls;
  private hud!: GameHUD;
  private scenery!: Scenery;
  private tree!: TreeView;
  private callouts!: Callouts;
  private pauseMenu!: PauseMenu;
  /** The round being played (1-10). Each round has its own scenery. */
  private round = 1;
  private background: BackgroundArt = backgroundFor(1);
  private banner!: Phaser.GameObjects.Text;
  private bannerSub!: Phaser.GameObjects.Text;
  private countdown = 0;
  private lastCount = 0;
  private results: ResultsScreen | null = null;
  /** The tap-to-move hint shows once per match. */
  private hinted = false;
  /** Counts matches, so a late server answer is not shown on a newer match. */
  private matchId = 0;
  /** The reward picked for this round, if any (used up when the round starts). */
  private reward: Reward | null = null;
  private giftView: Phaser.GameObjects.Container | null = null;
  private blizzard!: Phaser.GameObjects.Rectangle;
  private leaving = false;

  constructor() {
    super('Battle');
  }

  init(data: BattleData): void {
    this.round = roundRules(data.round ?? nextRound(getCrystals(this.registry))).number;
    setSelectedRound(this.registry, this.round);
    this.reward = takeReward(this.registry, this.round);
  }

  preload(): void {
    this.background = backgroundFor(this.round);
    const { file } = this.background;
    if (!this.textures.exists(file)) this.load.image(file, `/assets/backgrounds/${file}.jpg`);
  }

  create(): void {
    this.views = new Map();
    this.balls = new Map();
    this.ballPool = [];
    this.results = null;
    this.matchId += 1;
    this.cameras.main.setBackgroundColor(0xcfe9f8);

    this.leaving = false;
    this.giftView = null;
    this.cameras.main.fadeIn(FADE_MS, 0xcf, 0xe9, 0xf8);
    this.state = createBattle(Date.now(), this.round, this.reward);
    this.scenery = new Scenery(this, this.background);
    this.field = new Battlefield(this);
    this.ballShadows = this.add.container(0, 0);
    this.units = this.add.container(0, 0);
    this.field.addLayer(this.ballShadows);
    this.field.addLayer(this.units);
    this.tree = new TreeView(this, this.units, getCrystals(this.registry));

    for (const s of [...this.state.redSnowmen, ...this.state.blueSnowmen]) this.addView(s);

    this.hinted = false;
    this.controls = new MoveControls(
      this,
      this.field,
      () => this.state,
      {
        onShowTerritory: (visible) => this.field.showTerritory(visible),
        onSelect: () => {
          sfx.pick();
          if (this.hinted) return;
          this.hinted = true;
          this.callouts.announce('TAP A SPOT TO GO THERE');
        },
        onOrder: () => sfx.order(),
        onReject: (at) => {
          this.field.flashBoundary();
          this.callouts.pop('STAY ON YOUR SIDE!', at.x, at.y, COLORS.redCss, 18);
        },
      },
      this.ballShadows
    );
    this.hud = new GameHUD(this, () => this.togglePause());
    // A snowstorm veil over the field during a blizzard.
    this.blizzard = this.add.rectangle(0, 0, 10, 10, 0xffffff, 1).setOrigin(0).setAlpha(0).setDepth(9);

    this.callouts = new Callouts(this, this.field);
    this.pauseMenu = new PauseMenu(this, {
      resume: () => this.resumeBattle(),
      restart: () => this.playRound(this.round),
      menu: () => this.leaveTo('Menu'),
    });
    this.banner = this.add
      .text(0, 0, '', { ...textStyle(58, '#ffffff'), stroke: '#1d5788', strokeThickness: 12 })
      .setOrigin(0.5)
      .setDepth(20);
    this.bannerSub = this.add
      .text(0, 0, '', { ...textStyle(18, '#ffffff'), stroke: '#1d5788', strokeThickness: 6, align: 'center' })
      .setOrigin(0.5)
      .setDepth(20);
    this.countdown = COUNTDOWN_SECONDS * 1000;
    this.lastCount = COUNTDOWN_SECONDS + 1;
    const { number, name, tagline } = this.state.round;
    this.setBanner('', `Round ${number} of ${ROUND_COUNT}: ${name}\n${tagline}`);
    this.showIntroCard();

    this.layout();
    this.scale.on('resize', this.layout, this);
    this.game.events.on('hidden', this.onHidden, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.layout, this);
      this.game.events.off('hidden', this.onHidden, this);
      this.controls.destroy();
    });
  }

  private playRound(round: number): void {
    // Load the round's scenery first, then fade, so the screen never flashes empty.
    loadBackground(this, backgroundFor(round), () => this.leaveTo('Battle', { round }));
  }

  private leaveTo(scene: 'Menu' | 'Battle', data?: BattleData): void {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(FADE_MS, 0xcf, 0xe9, 0xf8);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      if (scene === 'Battle') this.scene.restart(data);
      else this.scene.start('Menu');
    });
  }

  /**
   * During the countdown: a card showing the new kind of blue snowman this
   * round brings, or the reward the player picked.
   */
  private showIntroCard(): void {
    const introduces = this.state.round.introduces;
    const role = introduces === 'soldier' ? null : introduces;
    let icon: string;
    let title: string;
    let text: string;
    if (role) {
      icon = portraitKey(role);
      title = `NEW: ${ROLE_INFO[role].name}`;
      text = ROLE_INFO[role].text;
    } else if (this.reward) {
      const info = REWARD_INFO[this.reward];
      icon = iconKey(info.icon);
      title = `GIFT: ${info.name}`;
      text = info.text;
    } else {
      return;
    }
    const plate = this.add.graphics();
    plate.fillStyle(0x0e3554, 0.3).fillRoundedRect(-150, -36, 300, 80, 18);
    plate.fillStyle(0xffffff, 0.95).fillRoundedRect(-150, -40, 300, 80, 18);
    plate.lineStyle(3, role ? 0x2c74ad : COLORS.gold).strokeRoundedRect(-150, -40, 300, 80, 18);
    const image = this.add.image(-108, 0, icon).setDisplaySize(role ? 86 : 58, role ? 86 : 58);
    const label = this.add.text(-56, -14, title, textStyle(17, role ? '#2c74ad' : '#b8860b')).setOrigin(0, 0.5);
    const info = this.add.text(-56, 12, text, { ...textStyle(13, COLORS.inkCss, false), wordWrap: { width: 196 } }).setOrigin(0, 0.5);
    const card = this.add.container(0, 0, [plate, image, label, info]).setDepth(21).setAlpha(0);
    const place = () => {
      const { width, height } = this.scale;
      const k = Math.min(1, (width - 20) / 300);
      card.setScale(k).setPosition(width / 2, Math.min(height - 50 * k, HUD_HEIGHT + (height - HUD_HEIGHT) / 2 + 110 * k));
    };
    place();
    this.scale.on('resize', place);
    this.tweens.add({ targets: card, alpha: 1, duration: 250, delay: 200 });
    this.time.delayedCall(COUNTDOWN_SECONDS * 1000 + 400, () => {
      this.tweens.add({
        targets: card,
        alpha: 0,
        duration: 250,
        onComplete: () => {
          this.scale.off('resize', place);
          card.destroy();
        },
      });
    });
  }

  /** Big center text and the hint under it. Empty strings hide them. */
  private setBanner(main: string, sub?: string): void {
    this.banner.setText(main).setVisible(main !== '');
    if (sub !== undefined) this.bannerSub.setText(sub).setVisible(sub !== '');
  }

  private addView(s: Snowman): SnowmanView {
    const view = new SnowmanView(this, s, {
      units: this.units,
      ground: this.ballShadows,
      fx: this.field.fx,
    });
    this.views.set(s.id, view);
    return view;
  }

  private layout(): void {
    const { width, height } = this.scale;
    this.cameras.resize(width, height);
    this.field.layout(width, height, HUD_HEIGHT);
    this.scenery.layout(width, height, this.field.top - 6);
    this.hud.layout(width);
    const midY = HUD_HEIGHT + (height - HUD_HEIGHT) / 2;
    const k = Math.min(1, width / 390, (height - HUD_HEIGHT) / 180);
    this.banner.setScale(k).setPosition(width / 2, midY - 30 * k);
    // The hint shrinks to fit narrow screens.
    const subK = Math.min(k, (width - 24) / Math.max(1, this.bannerSub.width));
    this.bannerSub.setScale(subK).setPosition(width / 2, midY + 34 * k);
    this.pauseMenu.layout(width, height, HUD_HEIGHT);
    this.blizzard.setSize(width, height);
    this.results?.layout(width, height);
  }

  private onHidden(): void {
    if (this.state.gameStatus === 'playing') this.togglePause();
  }

  private togglePause(): void {
    if (this.state.gameStatus === 'playing') {
      this.controls.releaseAll();
      pauseBattle(this.state);
      this.setBanner('', '');
      this.hud.setPaused(true);
      this.pauseMenu.setVisible(true);
    } else if (this.state.gameStatus === 'paused') {
      this.resumeBattle();
    }
  }

  private resumeBattle(): void {
    if (this.state.gameStatus !== 'paused') return;
    startBattle(this.state);
    this.hud.setPaused(false);
    this.pauseMenu.setVisible(false);
  }

  override update(_time: number, delta: number): void {
    if (this.state.gameStatus === 'waiting') this.updateCountdown(delta);

    stepSetup(this.state, delta);
    const events = stepBattle(this.state, delta);
    for (const e of events) this.handleEvent(e);

    this.syncSnowmen(delta);
    this.syncSnowballs(delta);
    this.controls.update();
    this.scenery.update(delta);
    const playing = this.state.gameStatus === 'playing';
    this.field.update(delta, playing && this.state.blueSnowmen.some((s) => s.targetId === TREE_ID));
    this.tree.update(delta, this.field.rotation, this.isTreeCovering());
    this.tree.setShields(this.state.treeShields);
    this.updateGift();
    this.hud.update(this.state);
  }

  /** Is a red snowman hidden behind the tree? */
  private isTreeCovering(): boolean {
    const portrait = this.field.rotation !== 0;
    return this.state.redSnowmen.some((s) => {
      if (s.status !== 'alive') return false;
      const behind = portrait ? tree.x - s.x : tree.y - s.y;
      const aside = Math.abs(portrait ? tree.y - s.y : tree.x - s.x);
      return behind > 20 && behind < 165 && aside < 62;
    });
  }

  private updateCountdown(delta: number): void {
    this.countdown -= delta;
    const n = Math.ceil(this.countdown / 1000);
    if (n !== this.lastCount) {
      this.lastCount = n;
      if (n > 0) {
        this.setBanner(String(n));
        sfx.tick();
      }
    }
    if (this.countdown <= 0) {
      startBattle(this.state);
      sfx.go();
      this.setBanner('Go!', '');
      this.time.delayedCall(600, () => {
        if (this.state.gameStatus === 'playing') this.setBanner('');
      });
    }
  }

  private handleEvent(e: BattleEvent): void {
    switch (e.type) {
      case 'throw':
        this.views.get(e.snowmanId)?.throwPose();
        sfx.throw();
        break;
      case 'hit':
        this.views.get(e.targetId)?.flinch();
        this.burst(e.x, e.y - 14, 6, 1);
        sfx.hit();
        this.hitCallout(e.targetId, e.x, e.y);
        break;
      case 'treeHit':
        this.tree.hit(e.integrity);
        this.burst(e.x, e.y - 14, 8, 1.2);
        if (e.integrity > 0) sfx.treeHit();
        else sfx.treeShatter();
        if (e.integrity === 2) this.callouts.announce('THE TREE IS IN DANGER!', 0xe07b1f);
        if (e.integrity === 1) this.callouts.announce('LAST HEART! PROTECT THE TREE!', COLORS.red);
        break;
      case 'save':
        this.callouts.pop('NICE SAVE!', e.x, e.y, '#1f9d57', 24);
        sfx.save();
        break;
      case 'miss':
        this.burst(e.x, e.y, 3, 0.6);
        break;
      case 'defeated':
        this.burst(e.x, e.y - 10, 10, 1.4);
        sfx.knockout(e.team);
        this.callouts.pop('BONK!', e.x, e.y, e.team === 'blue' ? '#1c7ed6' : COLORS.redCss, 26);
        break;
      case 'respawned':
        if (e.team === 'red') sfx.respawn();
        break;
      case 'reinforcement': {
        const s = findSnowman(this.state, e.snowmanId);
        if (s) this.addView(s).dropIn();
        sfx.reinforcement();
        break;
      }
      case 'spawnWarning':
        this.spawnMarker(e.x, e.y, e.role === 'giant');
        if (e.boss) this.callouts.announce('THE GIANT BOSS IS COMING!', COLORS.red);
        else if (e.role === 'giant') this.callouts.announce('A SNOW GIANT IS COMING!', COLORS.red);
        break;
      case 'roundEvent':
        this.roundEvent(e.kind);
        break;
      case 'giftSpawned':
        this.showGift(e.x, e.y);
        this.callouts.announce('A GIFT! WALK A SNOWMAN ONTO IT', 0x1f9d57);
        sfx.save();
        break;
      case 'giftCollected':
        this.removeGift(true);
        this.callouts.pop(GIFT_TEXT[e.kind], e.x, e.y, '#1f9d57', 24);
        sfx.victory();
        break;
      case 'giftExpired':
        this.removeGift(false);
        break;
      case 'shieldBlock':
        this.tree.shieldBlock(e.shieldsLeft);
        this.callouts.pop('BLOCKED!', e.x, e.y, '#2c74ad', 24);
        sfx.save();
        break;
      case 'warmWinter':
        this.views.get(e.snowmanId)?.warmGlow();
        this.callouts.pop('WARM WINTER!', e.x, e.y, '#d97a00', 22);
        sfx.respawn();
        break;
      case 'end':
        this.endMatch(e.status);
        break;
    }
  }

  /** A pulsing ring where a blue snowman will land in a moment. */
  private spawnMarker(x: number, y: number, big: boolean): void {
    const r = big ? 34 : 22;
    const ring = this.add.graphics();
    ring.lineStyle(3, big ? 0xd62f3c : 0x1c7ed6, 0.9).strokeEllipse(0, 0, r * 2, r * 0.9);
    ring.fillStyle(big ? 0xd62f3c : 0x1c7ed6, 0.18).fillEllipse(0, 0, r * 2, r * 0.9);
    const mark = this.add
      .text(0, -r * 0.9, '!', { ...textStyle(big ? 30 : 22, '#ffffff'), stroke: big ? '#d62f3c' : '#1c7ed6', strokeThickness: 6 })
      .setOrigin(0.5, 1);
    const marker = this.add.container(x, y + FOOT_OFFSET * 0.6, [ring, mark]).setRotation(-this.field.rotation);
    this.ballShadows.add(marker);
    marker.setScale(0.3);
    this.tweens.add({ targets: marker, scale: 1, duration: 220, ease: 'Back.easeOut' });
    this.tweens.add({ targets: mark, y: -r * 0.9 - 6, duration: 180, yoyo: true, repeat: -1 });
    this.time.delayedCall(spawn.warningMs, () => marker.destroy());
  }

  private roundEvent(kind: string): void {
    switch (kind) {
      case 'blizzardWarning':
        this.callouts.announce('A BLIZZARD IS COMING!', 0x5f86a6);
        break;
      case 'blizzard':
        this.tweens.add({ targets: this.blizzard, alpha: 0.32, duration: 600 });
        this.callouts.announce('BLIZZARD! EVERYONE IS SLOWER', 0x5f86a6);
        break;
      case 'blizzardEnd':
        this.tweens.add({ targets: this.blizzard, alpha: 0, duration: 800 });
        break;
      case 'calm':
        this.callouts.announce('A SHORT BREATHER...', 0x1f9d57);
        break;
      case 'surge':
        this.callouts.announce('HERE THEY COME!', COLORS.red);
        sfx.reinforcement();
        break;
      case 'overtime':
        this.callouts.announce('TIME! NOW DEFEAT THE GIANT!', COLORS.red);
        sfx.go();
        break;
    }
  }

  private showGift(x: number, y: number): void {
    this.removeGift(false);
    const glow = this.add.image(0, -16, TEXTURES.sparkle).setScale(0.32).setTint(0xfff1a8);
    const box = this.add.image(0, -16, iconKey('gift')).setDisplaySize(38, 38);
    const view = this.add.container(x, y + FOOT_OFFSET, [glow, box]).setScale(0);
    this.units.add(view);
    this.tweens.add({ targets: view, scale: 1, duration: 360, ease: 'Back.easeOut' });
    this.tweens.add({ targets: glow, angle: 360, duration: 3000, repeat: -1 });
    this.tweens.add({ targets: box, y: -24, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.giftView = view;
  }

  private updateGift(): void {
    this.giftView?.setRotation(-this.field.rotation);
  }

  private removeGift(opened: boolean): void {
    const view = this.giftView;
    if (!view) return;
    this.giftView = null;
    this.tweens.killTweensOf(view.list);
    this.tweens.add({
      targets: view,
      scale: opened ? 1.6 : 0,
      alpha: 0,
      duration: opened ? 380 : 260,
      onComplete: () => view.destroy(),
    });
  }

  private hitCallout(id: string, x: number, y: number): void {
    const s = findSnowman(this.state, id);
    if (!s || s.status !== 'alive') return;
    if (outfitStage(s) === 3) this.callouts.pop('Brrr!', x, y, '#3f8fc4');
    else this.callouts.pop('PLOP!', x, y, COLORS.inkCss, 20);
  }

  /** Where a snowman is looking: its opponent, or the tree it attacks. */
  private targetOf(s: Snowman): { x: number; y: number } | undefined {
    if (s.targetId === TREE_ID) return tree;
    return s.targetId ? findSnowman(this.state, s.targetId) : undefined;
  }

  private syncSnowmen(delta: number): void {
    const rot = this.field.rotation;
    // Knocked-out blue snowmen leave the field for good.
    for (const [id, view] of this.views) {
      if (findSnowman(this.state, id)) continue;
      view.destroy();
      this.views.delete(id);
    }
    for (const s of [...this.state.redSnowmen, ...this.state.blueSnowmen]) {
      const view = this.views.get(s.id) ?? this.addView(s);
      view.setSelected(s.id === this.controls.selected);
      // A walking snowman looks where it is going; otherwise at what it throws at.
      const target = s.team === 'red' && s.goal ? s.goal : this.targetOf(s);
      // Face the target on screen; without one, face the way the team is heading.
      const dx = target ? target.x - s.x : s.facing;
      const dy = target ? target.y - s.y : 0;
      const facing = this.field.worldDirToScreenX(dx, dy);
      view.sync(s, rot, Math.abs(facing) > 4 || !target ? Math.sign(facing) : 0, delta);
    }
    // Draw snowmen nearer the bottom of the screen in front of those behind them.
    const portrait = rot !== 0;
    this.units.list.sort((a, b) => {
      const pa = a instanceof Phaser.GameObjects.Container ? (portrait ? a.x : a.y) : 0;
      const pb = b instanceof Phaser.GameObjects.Container ? (portrait ? b.x : b.y) : 0;
      return pa - pb;
    });
  }

  /** The world-space direction that points up on screen (the field may be rotated). */
  private screenUp(): { x: number; y: number } {
    return this.field.rotation === 0 ? { x: 0, y: -1 } : { x: -1, y: 0 };
  }

  /**
   * Snowballs fly in an arc above their shadow. The simulation moves them in a
   * straight line on the ground; the arc is only drawn, so hits stay fair.
   */
  private syncSnowballs(delta: number): void {
    const up = this.screenUp();
    const live = new Set<string>();
    for (const b of this.state.snowballs) {
      live.add(b.id);
      let sprites = this.balls.get(b.id);
      if (!sprites) {
        sprites = this.ballPool.pop() ?? this.createBallSprites();
        sprites.ball.setVisible(true);
        sprites.shadow.setVisible(true);
        this.balls.set(b.id, sprites);
      }
      const t = b.traveled / b.flightDistance;
      const peak = Math.min(ARC_MAX, b.flightDistance * ARC_FACTOR);
      // Up and over to the target; a miss keeps falling until it lands in the snow.
      const height = t <= 1 ? Math.sin(Math.PI * t) * peak : -Math.min(FOOT_OFFSET, (t - 1) * b.flightDistance * 0.5);
      sprites.ball.setPosition(b.x + up.x * height, b.y + up.y * height);
      sprites.ball.rotation += (delta / 1000) * 8;

      const groundHeight = height + FOOT_OFFSET;
      const k = Math.max(0.4, 1 - groundHeight / 90);
      sprites.shadow
        .setPosition(b.x - up.x * FOOT_OFFSET, b.y - up.y * FOOT_OFFSET)
        .setRotation(-this.field.rotation)
        .setScale((SNOWBALL_SHADOW_WIDTH / sprites.shadow.width) * k)
        .setAlpha(0.4 + 0.6 * k);
    }
    for (const [id, sprites] of this.balls) {
      if (live.has(id)) continue;
      sprites.ball.setVisible(false);
      sprites.shadow.setVisible(false);
      this.ballPool.push(sprites);
      this.balls.delete(id);
    }
  }

  private createBallSprites(): BallSprites {
    const ball = this.add.image(0, 0, TEXTURES.snowball).setDisplaySize(SNOWBALL_SIZE, SNOWBALL_SIZE);
    const shadow = this.add.image(0, 0, TEXTURES.shadow);
    this.field.fx.add(ball);
    this.ballShadows.add(shadow);
    return { ball, shadow };
  }

  /** A puff of snow flakes. */
  private burst(x: number, y: number, count: number, size: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const dist = (14 + Math.random() * 14) * size;
      const flake = this.add.circle(x, y, (2 + Math.random() * 2.5) * size, COLORS.paper).setStrokeStyle(1.5, 0x8cc4e6);
      this.field.fx.add(flake);
      this.tweens.add({
        targets: flake,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        alpha: 0,
        scale: 0.4,
        duration: 320 + Math.random() * 160,
        ease: 'Quad.easeOut',
        onComplete: () => flake.destroy(),
      });
    }
  }

  private endMatch(status: 'victory' | 'defeat'): void {
    this.controls.releaseAll();
    this.field.showTerritory(false);
    const won = status === 'victory';
    for (const s of won ? this.state.redSnowmen : this.state.blueSnowmen) this.views.get(s.id)?.cheer();
    if (won) sfx.victory();
    else sfx.defeat();

    // Clearing the next round hangs a new crystal on the tree.
    const { round, matchId } = this;
    const before = getCrystals(this.registry);
    const earned = won && before < ROUND_COUNT && round === nextRound(before);
    const crystals = earned ? before + 1 : before;
    if (earned) {
      setCrystals(this.registry, crystals);
      if (round < ROUND_COUNT) setSelectedRound(this.registry, round + 1);
      this.time.delayedCall(500, () => {
        this.tree.earnCrystal(round - 1, () => {
          sfx.save();
          this.callouts.pop('CRYSTAL!', tree.x, tree.y - 60, '#1f8fd1', 30);
        });
      });
    }

    const state = this.state;
    const timeLeftMs = won ? 0 : Math.max(0, state.round.durationMs - state.elapsedTime);
    const summary: MatchSummary = {
      round,
      won,
      knockouts: state.knockouts,
      survivedMs: Math.min(state.elapsedTime, state.round.durationMs),
      timeLeftMs,
      treeIntegrity: state.treeIntegrity,
      earned,
      crystals,
      cause: state.treeIntegrity > 0 ? 'The giant held out until the end.' : 'The Christmas Tree was knocked over.',
      hint: lossHint(state),
    };
    const close = won && state.treeIntegrity <= 2;
    this.setBanner(won ? (close ? 'Phew!' : 'Victory!') : timeLeftMs > 0 && timeLeftMs <= 15_000 ? 'So close!' : 'Oh no!', '');
    if (close) this.callouts.announce('WHAT A CLOSE CALL!', 0x1f9d57);
    // Get the next round's scenery ready while the results show.
    const upcoming = won ? Math.min(ROUND_COUNT, round + 1) : round;
    loadBackground(this, backgroundFor(upcoming), () => undefined);
    this.removeGift(false);
    this.blizzard.setAlpha(0);

    this.time.delayedCall(earned ? 2500 : 1300, () => {
      if (!isOver(this.state)) return;
      this.setBanner('');
      this.results = new ResultsScreen(this, summary, {
        next: () => this.playRound(upcoming),
        menu: () => this.leaveTo('Menu'),
        share: () => void shareResult({ round, won, crystals: getCrystals(this.registry), knockouts: summary.knockouts }),
        chooseReward: (reward) => setPendingReward(this.registry, reward ? { round: upcoming, reward } : null),
        retryLeaderboard: () => {
          void fetchLeaderboard().then((res) => {
            if (this.results && this.scene.isActive() && matchId === this.matchId) {
              this.results.setLeaderboard(res ? res.leaderboard : null);
            }
          });
        },
      });
      this.layout();
    });

    void submitResult({ round, won, knockouts: summary.knockouts, survivedMs: summary.survivedMs }).then((res) => {
      // The server keeps the crystals of logged-in players.
      if (res?.record) setCrystals(this.registry, res.record.crystals);
      const show = () => {
        if (!this.results || !this.scene.isActive() || matchId !== this.matchId) return;
        this.results.setRecord(res?.record ?? null, res?.newBest ?? false);
        this.results.setLeaderboard(res ? res.leaderboard : null);
      };
      if (this.results) show();
      else this.time.delayedCall(earned ? 2600 : 1400, show);
    });
  }
}
