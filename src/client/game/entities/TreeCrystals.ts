import type * as Phaser from 'phaser';
import { TintModes } from 'phaser';
import { ROUND_COUNT } from '../../../shared/sim/rounds';
import { TEXTURES, TREE_FRAME_SIZE } from '../theme';

/** Where each round's crystal hangs, in pixels of one 512 x 512 tree frame (round 1 at the top). */
const SLOTS = [
  { x: 256, y: 138 },
  { x: 232, y: 182 },
  { x: 286, y: 190 },
  { x: 250, y: 238 },
  { x: 178, y: 272 },
  { x: 334, y: 262 },
  { x: 214, y: 316 },
  { x: 352, y: 340 },
  { x: 158, y: 352 },
  { x: 300, y: 372 },
] as const;
/** Crystal size in tree-frame pixels. */
const SIZE = 36;
const EMPTY_TINT = 0x0b4a26;

/**
 * The crystals hung on the Christmas Tree. Earned ones shine; the rest are
 * dark outlines, so the player can see how many rounds are left.
 */
export class TreeCrystals {
  private readonly gems: Phaser.GameObjects.Image[];
  private readonly scale: number;
  private count = 0;

  /**
   * @param layer added to this container, which must be positioned at the tree's origin
   * @param treeHeight the tree's height on screen
   * @param originY the tree picture's vertical origin (0..1)
   */
  constructor(
    private readonly scene: Phaser.Scene,
    layer: Phaser.GameObjects.Container,
    treeHeight: number,
    originY: number
  ) {
    this.scale = treeHeight / TREE_FRAME_SIZE;
    const top = originY * TREE_FRAME_SIZE;
    this.gems = SLOTS.slice(0, ROUND_COUNT).map(({ x, y }) =>
      scene.add
        .image((x - TREE_FRAME_SIZE / 2) * this.scale, (y - top) * this.scale, TEXTURES.crystal)
        .setDisplaySize(SIZE * this.scale, SIZE * this.scale)
    );
    layer.add(this.gems);
    this.setCount(0);
  }

  get shown(): number {
    return this.count;
  }

  /** Show `count` earned crystals. */
  setCount(count: number): void {
    this.count = count;
    this.gems.forEach((g, i) => {
      if (i < count) g.clearTint().setAlpha(1);
      else g.setTint(EMPTY_TINT).setTintMode(TintModes.FILL).setAlpha(0.32);
    });
  }

  /** Where crystal `index` hangs, in the layer's coordinates. */
  slot(index: number): { x: number; y: number } {
    const g = this.gems[index];
    return g ? { x: g.x, y: g.y } : { x: 0, y: 0 };
  }

  /** Hide or show every crystal (e.g. when the tree is knocked down). */
  setVisible(visible: boolean): void {
    for (const g of this.gems) g.setVisible(visible);
  }

  /** A gentle twinkle on the earned crystals. */
  update(time: number, alpha = 1): void {
    this.gems.forEach((g, i) => {
      if (i >= this.count) return;
      g.setAlpha(alpha * (0.82 + 0.18 * Math.sin(time / 380 + i * 1.7)));
    });
  }

  /** Light up crystal `index` with a pop. */
  pop(index: number): void {
    const g = this.gems[index];
    if (!g) return;
    this.setCount(Math.max(this.count, index + 1));
    const size = SIZE * this.scale;
    g.setDisplaySize(size * 2.4, size * 2.4);
    const scale = g.scaleX / 2.4;
    this.scene.tweens.add({ targets: g, scaleX: scale, scaleY: scale, duration: 420, ease: 'Back.easeOut' });
  }
}
