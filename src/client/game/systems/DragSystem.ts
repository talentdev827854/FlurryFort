import * as Phaser from 'phaser';
import { canDrag, dragRed, releaseRed } from '../../../shared/sim/battle';
import { distance } from '../../../shared/sim/territory';
import type { GameState, Vec2 } from '../../../shared/sim/types';
import type { Battlefield } from '../battlefield/Battlefield';
import { unlockAudio } from '../../audio/sfx';

/** How close (world units) a tap must be to a red snowman to pick it up. Generous for fingers. */
const PICK_RADIUS = 46;

/**
 * Turns mouse and touch input into red-snowman moves. Each finger can drag its
 * own snowman, so on a phone two snowmen can be moved at once.
 */
export class DragSystem {
  /** pointer id -> dragged snowman id */
  private readonly drags = new Map<number, string>();
  /** Offset between the finger and the snowman, so it does not jump under the finger. */
  private readonly offsets = new Map<number, Vec2>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly battlefield: Battlefield,
    private readonly getState: () => GameState,
    private readonly onDragChange: (dragging: boolean) => void
  ) {
    scene.input.addPointer(2);
    scene.input.on('pointerdown', this.onDown, this);
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    scene.input.on('pointerupoutside', this.onUp, this);
    scene.input.on('gameout', this.releaseAll, this);
  }

  get active(): boolean {
    return this.drags.size > 0;
  }

  private onDown(pointer: Phaser.Input.Pointer): void {
    unlockAudio();
    const state = this.getState();
    const p = this.battlefield.screenToWorld(pointer.x, pointer.y);
    const taken = new Set(this.drags.values());

    let best: string | null = null;
    let bestDist = PICK_RADIUS / Math.min(1, this.battlefield.scale);
    for (const s of state.redSnowmen) {
      if (taken.has(s.id) || !canDrag(state, s.id)) continue;
      // Measure to the middle of the sprite, which sits a little above the body center.
      const d = distance(p, { x: s.x, y: s.y - 8 });
      if (d < bestDist) {
        bestDist = d;
        best = s.id;
      }
    }
    if (!best) return;
    const s = state.redSnowmen.find((r) => r.id === best);
    if (!s) return;

    this.drags.set(pointer.id, best);
    this.offsets.set(pointer.id, { x: s.x - p.x, y: s.y - p.y });
    dragRed(state, best, { x: s.x, y: s.y });
    this.onDragChange(true);
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    const id = this.drags.get(pointer.id);
    if (!id) return;
    const state = this.getState();
    const p = this.battlefield.screenToWorld(pointer.x, pointer.y);
    const offset = this.offsets.get(pointer.id) ?? { x: 0, y: 0 };
    // A knocked-out snowman is dropped automatically.
    if (!dragRed(state, id, { x: p.x + offset.x, y: p.y + offset.y })) this.end(pointer.id);
  }

  private onUp(pointer: Phaser.Input.Pointer): void {
    this.end(pointer.id);
  }

  private end(pointerId: number): void {
    const id = this.drags.get(pointerId);
    if (!id) return;
    releaseRed(this.getState(), id);
    this.drags.delete(pointerId);
    this.offsets.delete(pointerId);
    if (this.drags.size === 0) this.onDragChange(false);
  }

  /** Drop every snowman, e.g. when the match ends or pauses. */
  releaseAll(): void {
    for (const pointerId of [...this.drags.keys()]) this.end(pointerId);
  }

  /** Drop snowmen that were knocked out while being dragged. */
  update(): void {
    const state = this.getState();
    for (const [pointerId, id] of this.drags) {
      if (!canDrag(state, id)) this.end(pointerId);
    }
  }

  destroy(): void {
    this.releaseAll();
    this.scene.input.off('pointerdown', this.onDown, this);
    this.scene.input.off('pointermove', this.onMove, this);
    this.scene.input.off('pointerup', this.onUp, this);
    this.scene.input.off('pointerupoutside', this.onUp, this);
    this.scene.input.off('gameout', this.releaseAll, this);
  }
}
