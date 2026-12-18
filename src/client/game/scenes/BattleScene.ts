import * as Phaser from 'phaser';
import { Scene } from 'phaser';
import { createBattle, isOver, pauseBattle, startBattle, stepBattle, stepSetup } from '../../../shared/sim/battle';
import { GAME_CONFIG } from '../../../shared/sim/config';
import { findSnowman, outfitStage, TREE_ID } from '../../../shared/sim/entities';
import { nextRound, ROUND_COUNT, roundRules } from '../../../shared/sim/rounds';
import type { BattleEvent, GameState, Snowman } from '../../../shared/sim/types';
import { submitResult } from '../../api';
import { getCrystals, setCrystals, setSelectedRound } from '../../progress';
import { sfx } from '../../audio/sfx';
import { Callouts } from '../../ui/Callouts';
import { GameHUD, HUD_HEIGHT } from '../../ui/GameHUD';
import { PauseMenu } from '../../ui/PauseMenu';
import { ResultsScreen, type MatchSummary } from '../../ui/ResultsScreen';
import { Battlefield } from '../battlefield/Battlefield';
import { Scenery } from '../battlefield/Scenery';
import { SnowmanView } from '../entities/SnowmanView';
import { TreeView } from '../entities/TreeView';
import { DragSystem } from '../systems/DragSystem';
import { backgroundFor, COLORS, FOOT_OFFSET, textStyle, TEXTURES, type BackgroundArt } from '../theme';

const { tree } = GAME_CONFIG;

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
  private drag!: DragSystem;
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

  constructor() {
    super('Battle');
  }

  init(data: BattleData): void {
    this.round = roundRules(data.round ?? nextRound(getCrystals(this.registry))).number;
    setSelectedRound(this.registry, this.round);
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

    this.state = createBattle(Date.now(), this.round);
    this.scenery = new Scenery(this, this.background);
    this.field = new Battlefield(this);
    this.ballShadows = this.add.container(0, 0);
    this.units = this.add.container(0, 0);
    this.field.addLayer(this.ballShadows);
    this.field.addLayer(this.units);
    this.tree = new TreeView(this, this.units, getCrystals(this.registry));

    for (const s of [...this.state.redSnowmen, ...this.state.blueSnowmen]) this.addView(s);

    this.hinted = false;
    this.drag = new DragSystem(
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
      },
      this.ballShadows
    );
    this.hud = new GameHUD(this, () => this.togglePause());

    this.callouts = new Callouts(this, this.field);
    this.pauseMenu = new PauseMenu(this, {
      resume: () => this.resumeBattle(),
      restart: () => this.playRound(this.round),
      menu: () => this.scene.start('Menu'),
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
    const { number, name } = this.state.round;
    this.setBanner('', `Round ${number} of ${ROUND_COUNT}: ${name}\nTap a snowman, then tap where it should go!`);

    this.layout();
    this.scale.on('resize', this.layout, this);
    this.game.events.on('hidden', this.onHidden, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.layout, this);
      this.game.events.off('hidden', this.onHidden, this);
      this.drag.destroy();
    });
  }

  private playRound(round: number): void {
    this.scene.restart({ round });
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
    this.results?.layout(width, height);
  }

  private onHidden(): void {
    if (this.state.gameStatus === 'playing') this.togglePause();
  }

  private togglePause(): void {
    if (this.state.gameStatus === 'playing') {
      this.drag.releaseAll();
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
    this.drag.update();
    this.scenery.update(delta);
    const playing = this.state.gameStatus === 'playing';
    this.field.update(delta, playing && this.state.blueSnowmen.some((s) => s.targetId === TREE_ID));
    this.tree.update(delta, this.field.rotation, this.isTreeCovering());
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
        if (e.integrity === 2) this.callouts.announce('THE TREE IS IN DANGER!', COLORS.red);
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
        this.callouts.announce('WAVE INCOMING!');
        sfx.reinforcement();
        break;
      }
      case 'end':
        this.endMatch(e.status);
        break;
    }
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
    for (const s of [...this.state.redSnowmen, ...this.state.blueSnowmen]) {
      const view = this.views.get(s.id) ?? this.addView(s);
      view.setSelected(s.id === this.drag.selected);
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
    this.drag.releaseAll();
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

    const summary: MatchSummary = {
      round,
      won,
      knockouts: this.state.knockouts,
      survivedMs: Math.min(this.state.elapsedTime, this.state.round.durationMs),
      treeIntegrity: this.state.treeIntegrity,
      earned,
      crystals,
    };
    this.setBanner(won ? 'Victory!' : 'Oh no!', '');

    this.time.delayedCall(earned ? 2500 : 1300, () => {
      if (!isOver(this.state)) return;
      this.setBanner('');
      this.results = new ResultsScreen(this, summary, {
        next: () => this.playRound(won ? Math.min(ROUND_COUNT, round + 1) : round),
        menu: () => this.scene.start('Menu'),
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
