import type * as Phaser from 'phaser';
import { Scene } from 'phaser';
import type { InitResponse } from '../../../shared/api';
import { fetchInit } from '../../api';
import { unlockAudio } from '../../audio/sfx';
import { Button } from '../../ui/Button';
import { drawCard } from '../../ui/card';
import { Scenery } from '../battlefield/Scenery';
import { BACKGROUNDS, COLORS, FRAMES, SNOWMAN_FOOT_Y, TEXTURES, textStyle } from '../theme';

const HOW_TO = [
  'You are the Red team. Guard the Crystal Tree!',
  'Drag your snowmen anywhere on your side.',
  'They throw snowballs on their own.',
  'Hats, scarves and mittens fly off as they get hurt.',
  'Step in front of a snowball to save the tree.',
  'Keep the tree standing until time runs out.',
];

/** The menu is laid out on a 440 x 640 page, scaled to fit the screen. */
const PAGE = { width: 440, height: 640 };
/** Where the snowmen stand on the page. */
const GROUND_Y = 52;

type Actor = { sprite: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; x: number; phase: number };

export class MenuScene extends Scene {
  private scenery!: Scenery;
  private page!: Phaser.GameObjects.Container;
  private help!: Phaser.GameObjects.Container;
  private best!: Phaser.GameObjects.Text;
  private bestPlate!: Phaser.GameObjects.Graphics;
  private tree!: Phaser.GameObjects.Image;
  private red!: Actor;
  private blue!: Actor;
  private ball!: Phaser.GameObjects.Image;

  constructor() {
    super('Menu');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0xcfe9f8);
    this.scenery = new Scenery(this, BACKGROUNDS[0]);

    const logo = this.add.image(0, -212, TEXTURES.logo).setDisplaySize(430, 215);
    const treeShadow = this.add.image(0, GROUND_Y + 2, TEXTURES.shadow).setDisplaySize(170, 34);
    this.tree = this.add.image(0, GROUND_Y, TEXTURES.tree, 0).setOrigin(0.5, 0.85).setDisplaySize(212, 212);
    this.blue = this.createActor(TEXTURES.blue, -138, 0);
    this.red = this.createActor(TEXTURES.red, 138, Math.PI);
    this.red.sprite.setFlipX(true);
    this.ball = this.add.image(0, 0, TEXTURES.snowball).setDisplaySize(20, 20);

    const start = () => {
      unlockAudio();
      this.scene.start('Battle');
    };
    const play = new Button(this, 'Defend the tree', start, { art: 'play', fontSize: 26, width: 290 });
    play.setPosition(0, 124);
    const howTo = new Button(this, 'How to play', () => this.help.setVisible(true), { art: 'how_to_play', width: 200 });
    howTo.setPosition(0, 194);
    this.bestPlate = this.add.graphics();
    this.best = this.add.text(0, 250, '', textStyle(15)).setOrigin(0.5);

    this.page = this.add
      .container(0, 0, [logo, treeShadow, this.tree, this.blue.shadow, this.red.shadow])
      .add([this.blue.sprite, this.red.sprite, this.ball])
      .add([play.container, howTo.container, this.bestPlate, this.best])
      .setDepth(6);
    this.help = this.createHelp().setDepth(20).setVisible(false);

    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));

    const cached: InitResponse | undefined = this.registry.get('init');
    if (cached) this.showBest(cached);
    void fetchInit().then((init) => {
      if (!init || !this.scene.isActive()) return;
      this.registry.set('init', init);
      this.showBest(init);
    });
  }

  private createActor(texture: string, x: number, phase: number): Actor {
    const shadow = this.add.image(x, GROUND_Y + 2, TEXTURES.shadow).setDisplaySize(74, 18);
    const sprite = this.add.image(x, GROUND_Y, texture, FRAMES.full);
    sprite.setOrigin(0.5, SNOWMAN_FOOT_Y).setDisplaySize(142, 142);
    return { sprite, shadow, x, phase };
  }

  private createHelp(): Phaser.GameObjects.Container {
    const dim = this.add.rectangle(0, 0, 4000, 4000, 0x123856, 0.45).setInteractive();
    const card = this.add.graphics();
    drawCard(card, 0, 0, 410, 400);
    const title = this.add.text(0, -162, 'How to play', textStyle(28)).setOrigin(0.5);
    const lines = this.add
      .text(0, -14, HOW_TO.join('\n\n'), {
        ...textStyle(15, COLORS.inkCss, false),
        align: 'center',
        wordWrap: { width: 380 },
      })
      .setOrigin(0.5);
    const close = new Button(this, 'Got it!', () => this.help.setVisible(false), { art: 'resume', width: 170 });
    close.setPosition(0, 156);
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
    receiver.sprite.setFrame(t > 0.85 ? FRAMES.ready : FRAMES.full);
    const from = thrower.x * 0.72;
    const to = receiver.x * 0.72;
    this.ball
      .setPosition(from + (to - from) * t, GROUND_Y - 50 - Math.sin(Math.PI * t) * 150)
      .setRotation(time / 140);
    this.tree.setRotation(Math.sin(time / 900) * 0.008);
  }

  private showBest(init: InitResponse): void {
    const r = init.record;
    if (r && r.games > 0) {
      this.best.setText(`Your best: ${r.bestKnockouts} defeated  ·  ${r.wins} of ${r.games} won`);
    } else if (init.username) {
      this.best.setText(`Welcome, u/${init.username}!`);
    } else {
      return;
    }
    const w = this.best.width + 32;
    this.bestPlate.clear().fillStyle(0xffffff, 0.82).fillRoundedRect(-w / 2, 235, w, 30, 15);
  }

  private layout(): void {
    const { width, height } = this.scale;
    this.cameras.resize(width, height);
    const k = Math.min(1.25, width / PAGE.width, height / PAGE.height);
    const y = height / 2 + 20 * k;
    this.page.setPosition(width / 2, y).setScale(k);
    this.help.setPosition(width / 2, height / 2).setScale(Math.min(1.1, (width - 10) / 420, (height - 10) / 415));
    this.scenery.layout(width, height, y - 30 * k);
  }
}
