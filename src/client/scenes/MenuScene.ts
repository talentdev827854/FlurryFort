import type * as Phaser from 'phaser';
import { Scene } from 'phaser';
import type { InitResponse } from '../../shared/api';
import { isUnlocked, nextRound, ROUND_COUNT, roundRules } from '../../shared/sim/rounds';
import { fetchInit } from '../services/api';
import { unlockAudio } from '../audio/sfx';
import { getCrystals, getSelectedRound, setCrystals, setSelectedRound } from '../services/progress';
import { Button } from '../ui/Button';
import { drawCard } from '../ui/card';
import { Scenery } from '../battle/Scenery';
import { TreeCrystals } from '../battle/TreeCrystals';
import type { BattleData } from './BattleScene';
import { backgroundFor, COLORS, FRAMES, loadBackground, SNOWMAN_FOOT_Y, TEXTURES, textStyle } from '../theme';

const HOW_TO = [
  'You are the Red team. Guard the Christmas Tree!',
  'Tap a red snowman, then tap where it should go. They throw snowballs by themselves.',
  'Hats, scarves and mittens fly off as they get hurt. Step in front of a snowball to save the tree.',
  'A blue "!" shows where the next attacker lands. Watch for runners, guardians and giants.',
  'Survive the timer to win a crystal and pick a gift for the next round. Light all 10 crystals!',
];

/** The menu is laid out on a 440 x 640 page, scaled to fit the screen. */
const PAGE = { width: 440, height: 640 };
/** Where the snowmen stand on the page. */
const GROUND_Y = 52;
const TREE_SIZE = 212;
const TREE_ORIGIN_Y = 0.85;
const PICKER_Y = 100;

type Actor = { sprite: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; x: number; phase: number };
type Arrow = { container: Phaser.GameObjects.Container; enabled: boolean };

export class MenuScene extends Scene {
  private scenery!: Scenery;
  private page!: Phaser.GameObjects.Container;
  private help!: Phaser.GameObjects.Container;
  private best!: Phaser.GameObjects.Text;
  private bestPlate!: Phaser.GameObjects.Graphics;
  private treeBox!: Phaser.GameObjects.Container;
  private crystals!: TreeCrystals;
  private red!: Actor;
  private blue!: Actor;
  private ball!: Phaser.GameObjects.Image;
  private play!: Button;
  private roundName!: Phaser.GameObjects.Text;
  private prev!: Arrow;
  private next!: Arrow;
  private round = 1;
  private player: InitResponse | null = null;

  constructor() {
    super('Menu');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0xcfe9f8);
    const crystals = getCrystals(this.registry);
    const chosen = getSelectedRound(this.registry) ?? nextRound(crystals);
    this.round = isUnlocked(chosen, crystals) ? chosen : nextRound(crystals);
    this.scenery = new Scenery(this, backgroundFor(this.round));

    const logo = this.add.image(0, -212, TEXTURES.logo).setDisplaySize(430, 215);
    const treeShadow = this.add.image(0, GROUND_Y + 2, TEXTURES.shadow).setDisplaySize(170, 34);
    const tree = this.add
      .image(0, 0, TEXTURES.tree, 0)
      .setOrigin(0.5, TREE_ORIGIN_Y)
      .setDisplaySize(TREE_SIZE, TREE_SIZE);
    this.treeBox = this.add.container(0, GROUND_Y, [tree]);
    this.crystals = new TreeCrystals(this, this.treeBox, TREE_SIZE, TREE_ORIGIN_Y);
    this.crystals.setCount(crystals);
    this.blue = this.createActor(TEXTURES.blue, -138, 0);
    this.red = this.createActor(TEXTURES.red, 138, Math.PI);
    this.red.sprite.setFlipX(true);
    this.ball = this.add.image(0, 0, TEXTURES.snowball).setDisplaySize(20, 20);

    const pickerPlate = this.add.graphics();
    pickerPlate.fillStyle(0x123856, 0.25).fillRoundedRect(-162, PICKER_Y - 16, 324, 36, 18);
    pickerPlate.fillStyle(0xffffff, 0.9).fillRoundedRect(-162, PICKER_Y - 18, 324, 36, 18);
    this.roundName = this.add.text(0, PICKER_Y, '', textStyle(15)).setOrigin(0.5);
    this.prev = this.createArrow(-162, -1);
    this.next = this.createArrow(162, 1);

    const start = () => {
      unlockAudio();
      const data: BattleData = { round: this.round };
      this.scene.start('Battle', data);
    };
    this.play = new Button(this, '', start, { art: 'play', fontSize: 26, width: 290 });
    this.play.setPosition(0, 160);
    const howTo = new Button(this, 'How to play', () => this.help.setVisible(true), { art: 'how_to_play', width: 200 });
    howTo.setPosition(0, 224);
    this.bestPlate = this.add.graphics();
    this.best = this.add.text(0, 274, '', textStyle(15)).setOrigin(0.5);

    this.page = this.add
      .container(0, 0, [logo, treeShadow, this.treeBox, this.blue.shadow, this.red.shadow])
      .add([this.blue.sprite, this.red.sprite, this.ball])
      .add([pickerPlate, this.roundName, this.prev.container, this.next.container])
      .add([this.play.container, howTo.container, this.bestPlate, this.best])
      .setDepth(6);
    this.help = this.createHelp().setDepth(20).setVisible(false);
    this.showRound();
    this.showBest();

    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));

    void this.fetchPlayer();
  }

  private async fetchPlayer(): Promise<void> {
    const init = await fetchInit();
    if (!init || !this.scene.isActive()) return;
    this.player = init;
    // The server keeps the crystals of logged-in players.
    const crystals = init.record?.crystals;
    if (crystals !== undefined) {
      const chosen = getSelectedRound(this.registry);
      setCrystals(this.registry, crystals);
      this.crystals.setCount(crystals);
      this.selectRound(chosen !== null && isUnlocked(chosen, crystals) ? chosen : nextRound(crystals));
    }
    this.showBest();
  }

  private createActor(texture: string, x: number, phase: number): Actor {
    const shadow = this.add.image(x, GROUND_Y + 2, TEXTURES.shadow).setDisplaySize(74, 18);
    const sprite = this.add.image(x, GROUND_Y, texture, FRAMES.full);
    sprite.setOrigin(0.5, SNOWMAN_FOOT_Y).setDisplaySize(142, 142);
    return { sprite, shadow, x, phase };
  }

  /** A round button at the end of the round picker. */
  private createArrow(x: number, step: -1 | 1): Arrow {
    const g = this.add.graphics();
    g.fillStyle(0x0e3554, 0.3).fillCircle(0, 3, 21);
    g.fillStyle(COLORS.plate).fillCircle(0, 0, 21);
    g.lineStyle(2.5, COLORS.gold).strokeCircle(0, 0, 21);
    g.fillStyle(0xffffff).fillTriangle(step * 8, 0, -step * 5, -9, -step * 5, 9);
    const zone = this.add.zone(0, 0, 48, 48).setInteractive({ useHandCursor: true });
    const arrow: Arrow = { container: this.add.container(x, PICKER_Y, [g, zone]), enabled: true };
    zone.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      if (arrow.enabled) this.selectRound(this.round + step);
    });
    return arrow;
  }

  private selectRound(round: number): void {
    const crystals = getCrystals(this.registry);
    if (!isUnlocked(round, crystals)) return;
    const changed = round !== this.round;
    this.round = round;
    setSelectedRound(this.registry, round);
    this.showRound();
    if (!changed) return;
    // Show the round's scenery once it has loaded, unless another round was picked meanwhile.
    const art = backgroundFor(round);
    loadBackground(this, art, () => {
      if (!this.scene.isActive() || this.round !== round) return;
      this.scenery.destroy();
      this.scenery = new Scenery(this, art);
      this.layout();
    });
  }

  private showRound(): void {
    const crystals = getCrystals(this.registry);
    const { number, name } = roundRules(this.round);
    const cleared = number <= crystals;
    this.roundName.setText(`Round ${number} of ${ROUND_COUNT}: ${name}${cleared ? '  ✓' : ''}`);
    this.play.setText(cleared ? `Replay round ${number}` : `Play round ${number}`);
    for (const [arrow, round] of [
      [this.prev, this.round - 1],
      [this.next, this.round + 1],
    ] as const) {
      arrow.enabled = isUnlocked(round, crystals);
      arrow.container.setAlpha(arrow.enabled ? 1 : 0.3);
    }
  }

  private createHelp(): Phaser.GameObjects.Container {
    const dim = this.add.rectangle(0, 0, 4000, 4000, 0x123856, 0.45).setInteractive();
    const card = this.add.graphics();
    drawCard(card, 0, 0, 410, 420);
    const title = this.add.text(0, -172, 'How to play', textStyle(28)).setOrigin(0.5);
    const lines = this.add
      .text(0, -14, HOW_TO.join('\n\n'), {
        ...textStyle(15, COLORS.inkCss, false),
        align: 'center',
        wordWrap: { width: 370 },
      })
      .setOrigin(0.5);
    const close = new Button(this, 'Got it!', () => this.help.setVisible(false), { art: 'resume', width: 170 });
    close.setPosition(0, 166);
    return this.add.container(0, 0, [dim, card, title, lines, close.container]);
  }

  /** The snowmen sway and trade a snowball in an arc over the tree. */
  override update(time: number, delta: number): void {
    this.scenery.update(delta);
    for (const { sprite, shadow, x, phase } of [this.blue, this.red]) {
      const wave = Math.sin(time / 420 + phase);
      sprite.setX(x + wave * 4).setRotation(wave * 0.05);
      shadow.setX(x + wave * 4);
    }

    const period = 1900;
    const blueThrows = Math.floor(time / period) % 2 === 0;
    const t = (time % period) / period;
    const thrower = blueThrows ? this.blue : this.red;
    const receiver = blueThrows ? this.red : this.blue;
    thrower.sprite.setFrame(t < 0.22 ? FRAMES.throw : FRAMES.full);
    receiver.sprite.setFrame(t > 0.85 ? FRAMES.windUp : FRAMES.full);
    const from = thrower.x * 0.72;
    const to = receiver.x * 0.72;
    this.ball
      .setPosition(from + (to - from) * t, GROUND_Y - 50 - Math.sin(Math.PI * t) * 150)
      .setRotation(time / 140);
    this.treeBox.setRotation(Math.sin(time / 900) * 0.008);
    this.crystals.update(time);
  }

  private showBest(): void {
    const crystals = getCrystals(this.registry);
    const parts = [`${crystals} of ${ROUND_COUNT} crystals`];
    const r = this.player?.record;
    if (r && r.games > 0) parts.push(`best ${r.bestKnockouts} defeated`);
    else if (this.player?.username && crystals === 0) parts.splice(0, 1, `Welcome, u/${this.player.username}!`);
    this.best.setText(parts.join('  ·  '));
    const w = this.best.width + 32;
    this.bestPlate.clear().fillStyle(0xffffff, 0.82).fillRoundedRect(-w / 2, 259, w, 30, 15);
  }

  private layout(): void {
    const { width, height } = this.scale;
    this.cameras.resize(width, height);
    const k = Math.min(1.25, width / PAGE.width, height / PAGE.height);
    const y = height / 2 + 20 * k;
    this.page.setPosition(width / 2, y).setScale(k);
    this.help.setPosition(width / 2, height / 2).setScale(Math.min(1.1, (width - 10) / 420, (height - 10) / 435));
    this.scenery.layout(width, height, y - 30 * k);
  }
}
