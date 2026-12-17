import type * as Phaser from 'phaser';
import { GAME_CONFIG } from '../../../shared/sim/config';
import { TEXTURES, TREE_FRAME_SIZE } from '../theme';

const { tree } = GAME_CONFIG;

const TREE_HEIGHT = 190;
/** The middle of the snowy base, as a fraction of the picture's height. */
const BASE_Y = 0.83;

/** Frames: 0 healthy, 1 damaged, 2 critical, 3 destroyed. */
const frameFor = (integrity: number): number => {
  if (integrity >= 4) return 0;
  if (integrity >= 3) return 1;
  return integrity >= 1 ? 2 : 3;
};

/** The Crystal Tree: its picture shows how much integrity is left. */
export class TreeView {
  readonly container: Phaser.GameObjects.Container;
  private readonly art: Phaser.GameObjects.Image;
  private readonly sparkles: Phaser.GameObjects.Image[];
  private readonly scale = TREE_HEIGHT / TREE_FRAME_SIZE;
  private shake = 0;
  private integrity: number = tree.integrity;

  constructor(
    private readonly scene: Phaser.Scene,
    layer: Phaser.GameObjects.Container
  ) {
    this.art = scene.add.image(0, 0, TEXTURES.tree, 0).setOrigin(0.5, BASE_Y).setScale(this.scale);
    this.sparkles = [
      { x: -30, y: -70 },
      { x: 26, y: -44 },
      { x: 8, y: -112 },
    ].map(({ x, y }) => scene.add.image(x, y, TEXTURES.sparkle).setScale(0));
    this.container = scene.add.container(tree.x, tree.y, [this.art, ...this.sparkles]);
    layer.add(this.container);
  }

  /** @param covering true while a red snowman stands behind the tree, so it can be seen and grabbed */
  update(dtMs: number, rotation: number, covering: boolean): void {
    const t = this.scene.time.now;
    this.container.setRotation(-rotation);
    this.shake = Math.max(0, this.shake - dtMs / 380);
    this.art.setX(Math.sin(t / 18) * 6 * this.shake);
    // A slow breath, quicker when the tree is in danger.
    const breath = this.integrity > 0 ? Math.sin(t / (this.integrity <= 2 ? 150 : 520)) * 0.012 : 0;
    this.art.setScale(this.scale * (1 - breath * 0.5 + this.shake * 0.05), this.scale * (1 + breath - this.shake * 0.05));
    const alpha = covering ? 0.5 : 1;
    this.art.setAlpha(this.art.alpha + (alpha - this.art.alpha) * Math.min(1, dtMs / 110));
    this.sparkles.forEach((s, i) => {
      const wave = Math.sin(t / 620 + i * 2.1);
      s.setScale(this.integrity > 2 ? Math.max(0, wave) * 0.15 : 0).setAlpha(this.art.alpha);
    });
  }

  hit(integrity: number): void {
    this.integrity = integrity;
    this.shake = 1;
    this.art.setFrame(frameFor(integrity));
    this.burst(integrity > 0 ? 6 : 16, integrity > 0 ? 1 : 1.7);
  }

  /** Throw crystal chips out of the tree. */
  private burst(count: number, size: number): void {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * (0.08 + (0.84 * (i + Math.random() * 0.6)) / count);
      const reach = (48 + Math.random() * 34) * size;
      const shard = this.scene.add.image(0, -50, TEXTURES.shard).setScale(0.13 * size).setAngle(Math.random() * 360);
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
