import type * as Phaser from 'phaser';
import { GAME_CONFIG } from '../../shared/sim/config';
import { iconKey, TEXTURES, TREE_FRAME_SIZE } from '../theme';
import { TreeCrystals } from './TreeCrystals';

const { tree } = GAME_CONFIG;

const TREE_HEIGHT = 190;
/** The middle of the snowy base, as a fraction of the picture's height. */
const BASE_Y = 0.83;

/** Frames: 0 healthy, 1 damaged, 2 critical, 3 knocked down. */
const frameFor = (integrity: number): number => {
  if (integrity >= 4) return 0;
  if (integrity >= 3) return 1;
  return integrity >= 1 ? 2 : 3;
};

/**
 * The Christmas Tree: its picture shows how much health is left, and the
 * crystals hung on it show how many rounds the player has cleared.
 */
export class TreeView {
  readonly container: Phaser.GameObjects.Container;
  /** The picture and its crystals, which shake and breathe together. */
  private readonly body: Phaser.GameObjects.Container;
  private readonly art: Phaser.GameObjects.Image;
  private readonly crystals: TreeCrystals;
  private readonly sparkles: Phaser.GameObjects.Image[];
  /** Soft glow behind the tree: orange at two hearts, red at one. */
  private readonly warning: Phaser.GameObjects.Graphics;
  /** An ice dome while a Crystal Shield protects the tree. */
  private readonly dome: Phaser.GameObjects.Container;
  private shake = 0;
  private integrity: number = tree.integrity;
  private shields = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    layer: Phaser.GameObjects.Container,
    crystals: number
  ) {
    this.art = scene.add
      .image(0, 0, TEXTURES.tree, 0)
      .setOrigin(0.5, BASE_Y)
      .setScale(TREE_HEIGHT / TREE_FRAME_SIZE);
    this.body = scene.add.container(0, 0, [this.art]);
    this.crystals = new TreeCrystals(scene, this.body, TREE_HEIGHT, BASE_Y);
    this.crystals.setCount(crystals);
    this.sparkles = [
      { x: -30, y: -70 },
      { x: 26, y: -44 },
      { x: 8, y: -112 },
    ].map(({ x, y }) => scene.add.image(x, y, TEXTURES.sparkle).setScale(0));
    this.warning = scene.add.graphics().setAlpha(0);
    const domeShape = scene.add.graphics();
    domeShape.fillStyle(0x9fe3ff, 0.18).fillEllipse(0, -70, 150, 200);
    domeShape.lineStyle(3, 0xbff0ff, 0.8).strokeEllipse(0, -70, 150, 200);
    const badge = scene.add.image(52, -150, iconKey('crystal_shield')).setDisplaySize(34, 34);
    this.dome = scene.add.container(0, 0, [domeShape, badge]).setVisible(false);
    this.container = scene.add.container(tree.x, tree.y, [this.warning, this.body, this.dome, ...this.sparkles]);
    layer.add(this.container);
  }

  /** Show the ice dome while the tree has shields. */
  setShields(count: number): void {
    if (count === this.shields) return;
    const gained = count > this.shields;
    this.shields = count;
    this.dome.setVisible(count > 0);
    if (gained) {
      this.dome.setScale(0.6).setAlpha(0);
      this.scene.tweens.add({ targets: this.dome, scale: 1, alpha: 1, duration: 320, ease: 'Back.easeOut' });
    }
  }

  /** The shield takes a hit and shatters. */
  shieldBlock(shieldsLeft: number): void {
    this.shake = 0.5;
    this.burst(10, 1.1, 0x9fe3ff);
    this.setShields(shieldsLeft);
  }

  /** @param covering true while a red snowman stands behind the tree, so it can be seen and grabbed */
  update(dtMs: number, rotation: number, covering: boolean): void {
    const t = this.scene.time.now;
    this.container.setRotation(-rotation);
    this.shake = Math.max(0, this.shake - dtMs / 380);
    this.body.setX(Math.sin(t / 18) * 6 * this.shake);
    // A slow breath, quicker when the tree is in danger.
    const breath = this.integrity > 0 ? Math.sin(t / (this.integrity <= 2 ? 150 : 520)) * 0.012 : 0;
    this.body.setScale(1 - breath * 0.5 + this.shake * 0.05, 1 + breath - this.shake * 0.05);
    const alpha = covering ? 0.5 : 1;
    this.body.setAlpha(this.body.alpha + (alpha - this.body.alpha) * Math.min(1, dtMs / 110));
    this.crystals.update(t);
    // Danger warning: a calm orange pulse at two hearts, a quicker red one at the last heart.
    const danger = this.integrity > 0 && this.integrity <= 2;
    this.warning.setVisible(danger);
    if (danger) {
      const last = this.integrity === 1;
      const wave = 0.5 + 0.5 * Math.sin(t / (last ? 140 : 300));
      this.warning
        .clear()
        .fillStyle(last ? 0xff3b4f : 0xff9a3c, 0.16 + 0.2 * wave)
        .fillEllipse(0, -80, 170 + 20 * wave, 230 + 20 * wave);
      this.warning.setAlpha(1);
    }
    this.sparkles.forEach((s, i) => {
      const wave = Math.sin(t / 620 + i * 2.1);
      s.setScale(this.integrity > 2 ? Math.max(0, wave) * 0.15 : 0).setAlpha(this.body.alpha);
    });
  }

  hit(integrity: number): void {
    this.integrity = integrity;
    this.shake = 1;
    this.art.setFrame(frameFor(integrity));
    if (integrity <= 0) this.crystals.setVisible(false);
    this.burst(integrity > 0 ? 6 : 16, integrity > 0 ? 1 : 1.7);
  }

  /**
   * A new crystal floats down from above and hangs itself on the tree.
   * @param index which crystal (round number - 1)
   */
  earnCrystal(index: number, onDone?: () => void): void {
    const to = this.crystals.slot(index);
    const gem = this.scene.add.image(to.x, to.y - 230, TEXTURES.crystal).setDisplaySize(54, 54).setAlpha(0);
    const glow = this.scene.add.image(to.x, to.y - 230, TEXTURES.sparkle).setScale(0.5).setAlpha(0);
    this.body.add([glow, gem]);
    this.scene.tweens.add({ targets: [gem, glow], alpha: 1, duration: 250 });
    this.scene.tweens.add({ targets: glow, angle: 180, duration: 1150 });
    this.scene.tweens.add({
      targets: [gem, glow],
      y: to.y,
      duration: 900,
      delay: 250,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        gem.destroy();
        this.scene.tweens.add({ targets: glow, scale: 1.1, alpha: 0, duration: 380, onComplete: () => glow.destroy() });
        this.crystals.pop(index);
        this.shake = 0.35;
        onDone?.();
      },
    });
  }

  /** Throw chips out of the tree. */
  private burst(count: number, size: number, tint = 0x2fae4f): void {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * (0.08 + (0.84 * (i + Math.random() * 0.6)) / count);
      const reach = (48 + Math.random() * 34) * size;
      const shard = this.scene.add.image(0, -50, TEXTURES.shard).setScale(0.13 * size).setAngle(Math.random() * 360);
      shard.setTint(tint);
      this.container.add(shard);
      this.scene.tweens.add({ targets: shard, x: Math.cos(angle) * reach, angle: '+=260', duration: 620 });
      this.scene.tweens.add({
        targets: shard,
        y: -50 + Math.sin(angle) * reach,
        duration: 260,
        ease: 'Quad.easeOut',
        onComplete: () => {
          this.scene.tweens.add({
            targets: shard,
            y: 6,
            alpha: 0,
            duration: 360,
            ease: 'Quad.easeIn',
            onComplete: () => shard.destroy(),
          });
        },
      });
    }
  }
}
