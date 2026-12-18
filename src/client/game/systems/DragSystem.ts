import type * as Phaser from 'phaser';
import { canDrag, dragRed, orderRed, redMoveSpots, releaseRed } from '../../../shared/sim/battle';
import { distance, RED_TERRITORY } from '../../../shared/sim/territory';
import type { GameState, Vec2 } from '../../../shared/sim/types';
import type { Battlefield } from '../battlefield/Battlefield';
import { unlockAudio } from '../../audio/sfx';
import { FOOT_OFFSET } from '../theme';

/** How close (world units) a tap must be to a red snowman to pick it up. Generous for fingers. */
const PICK_RADIUS = 46;
/** A press that moves less than this (screen pixels) is a tap, not a drag. */
const TAP_SLOP = 10;
/** A tap this close (world units) to a free spot sends the snowman to that spot. */
const SNAP_RADIUS = 60;
const SPOT_RADIUS = 9;

/** A press on a red snowman that may still become a tap (select) or a drag. */
type Press = { id: string; screen: Vec2; offset: Vec2; dragging: boolean };

export type ControlEvents = {
  /** A snowman is being dragged, or one is picked up: show the red territory. */
  onShowTerritory: (visible: boolean) => void;
  /** A snowman was picked up by a tap (the first time each match shows a hint). */
  onSelect: () => void;
  /** A picked-up snowman was sent to a spot. */
  onOrder: (to: Vec2) => void;
};

/**
 * Turns mouse and touch input into red-snowman moves, in two ways:
 *  - Tap a snowman to pick it up: the free spots it can go to light up. Tap
 *    one (or anywhere on the red side) and it walks there.
 *  - Press and drag a snowman to move it at once. Each finger can drag its
 *    own snowman, so on a phone two snowmen can be moved together.
 */
export class DragSystem {
  /** pointer id -> press on a snowman */
  private readonly presses = new Map<number, Press>();
  private selectedId: string | null = null;
  /** Where the mouse is, to highlight the spot it would pick. */
  private hover: Vec2 | null = null;
  private spots: Vec2[] = [];
  private readonly marks: Phaser.GameObjects.Graphics;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly battlefield: Battlefield,
    private readonly getState: () => GameState,
    private readonly events: ControlEvents,
    /** Ground layer for the spot markers, under the snowmen. */
    ground: Phaser.GameObjects.Container
  ) {
    this.marks = scene.add.graphics();
    ground.add(this.marks);
    scene.input.addPointer(2);
    scene.input.on('pointerdown', this.onDown, this);
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    scene.input.on('pointerupoutside', this.onUp, this);
    scene.input.on('gameout', this.releaseAll, this);
  }

  /** The snowman picked up by a tap, if any. */
  get selected(): string | null {
    return this.selectedId;
  }

  private findRed(p: Vec2, exclude: Set<string>): string | null {
    const state = this.getState();
    let best: string | null = null;
    let bestDist = PICK_RADIUS / Math.min(1, this.battlefield.scale);
    for (const s of state.redSnowmen) {
      if (exclude.has(s.id) || !canDrag(state, s.id)) continue;
      // Measure to the middle of the sprite, which sits a little above the body center.
      const d = distance(p, { x: s.x, y: s.y - 8 });
      if (d < bestDist) {
        bestDist = d;
        best = s.id;
      }
    }
    return best;
  }

  private onDown(pointer: Phaser.Input.Pointer): void {
    unlockAudio();
    const state = this.getState();
    const p = this.battlefield.screenToWorld(pointer.x, pointer.y);
    const taken = new Set([...this.presses.values()].map((press) => press.id));
    const id = this.findRed(p, taken);
    const s = id ? state.redSnowmen.find((r) => r.id === id) : undefined;
    if (id && s) {
      this.presses.set(pointer.id, {
        id,
        screen: { x: pointer.x, y: pointer.y },
        offset: { x: s.x - p.x, y: s.y - p.y },
        dragging: false,
      });
      return;
    }
    // A tap on the field sends the picked-up snowman there.
    if (this.selectedId) this.sendSelected(p);
  }

  private sendSelected(p: Vec2): void {
    const id = this.selectedId;
    if (!id) return;
    this.select(null);
    // Taps on the blue side just put the snowman down.
    if (p.x < RED_TERRITORY.minX - SNAP_RADIUS) return;
    const spot = this.nearestSpot(p);
    const to = orderRed(this.getState(), id, spot ?? p);
    if (to) this.events.onOrder(to);
  }

  private nearestSpot(p: Vec2): Vec2 | null {
    let best: Vec2 | null = null;
    let bestDist = SNAP_RADIUS;
    for (const spot of this.spots) {
      const d = distance(p, spot);
      if (d < bestDist) {
        bestDist = d;
        best = spot;
      }
    }
    return best;
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    const p = this.battlefield.screenToWorld(pointer.x, pointer.y);
    this.hover = p;
    const press = this.presses.get(pointer.id);
    if (!press) return;
    if (!press.dragging) {
      if (Math.hypot(pointer.x - press.screen.x, pointer.y - press.screen.y) < TAP_SLOP) return;
      // It is a drag: the snowman follows the finger instead.
      press.dragging = true;
      if (this.selectedId === press.id) this.select(null);
      this.events.onShowTerritory(true);
    }
    // A knocked-out snowman is dropped automatically.
    const state = this.getState();
    if (!dragRed(state, press.id, { x: p.x + press.offset.x, y: p.y + press.offset.y })) this.end(pointer.id);
  }

  private onUp(pointer: Phaser.Input.Pointer): void {
    const press = this.presses.get(pointer.id);
    if (press && !press.dragging) {
      // A tap: pick this snowman up, or put it down again.
      this.presses.delete(pointer.id);
      this.select(this.selectedId === press.id ? null : press.id);
      if (this.selectedId) this.events.onSelect();
      return;
    }
    this.end(pointer.id);
  }

  private select(id: string | null): void {
    this.selectedId = id;
    this.spots = id ? redMoveSpots(this.getState(), id) : [];
    if (!this.dragging()) this.events.onShowTerritory(id !== null);
  }

  private dragging(): boolean {
    return [...this.presses.values()].some((p) => p.dragging);
  }

  private end(pointerId: number): void {
    const press = this.presses.get(pointerId);
    if (!press) return;
    this.presses.delete(pointerId);
    if (!press.dragging) return;
    releaseRed(this.getState(), press.id);
    if (!this.dragging()) this.events.onShowTerritory(this.selectedId !== null);
  }

  /** Drop every snowman, e.g. when the match ends or pauses. */
  releaseAll(): void {
    for (const pointerId of [...this.presses.keys()]) this.end(pointerId);
    this.select(null);
  }

  /** Drop snowmen knocked out while held, and draw the free spots. */
  update(): void {
    const state = this.getState();
    for (const [pointerId, press] of this.presses) {
      if (!canDrag(state, press.id)) this.end(pointerId);
    }
    if (this.selectedId && !canDrag(state, this.selectedId)) this.select(null);
    // Teammates move, so the free spots are found again each frame.
    if (this.selectedId) this.spots = redMoveSpots(state, this.selectedId);
    this.draw(state);
  }

  private draw(state: GameState): void {
    const g = this.marks.clear();
    // Markers lie on the ground at the snowmen's feet, whichever way the field is turned.
    const rot = this.battlefield.rotation;
    const feet = (p: Vec2): Vec2 => ({ x: p.x + Math.sin(rot) * FOOT_OFFSET, y: p.y + Math.cos(rot) * FOOT_OFFSET });
    const flat = (w: number, h: number): [number, number] => (rot === 0 ? [w, h] : [h, w]);
    // Where each walking snowman is heading.
    for (const s of state.redSnowmen) {
      if (!s.goal || s.status !== 'alive') continue;
      const from = feet(s);
      const to = feet(s.goal);
      g.lineStyle(2, 0xffffff, 0.5).lineBetween(from.x, from.y, to.x, to.y);
      g.fillStyle(0xf3c04b, 0.85).fillEllipse(to.x, to.y, ...flat(30, 13));
      g.lineStyle(2.5, 0xb8860b).strokeEllipse(to.x, to.y, ...flat(30, 13));
    }

    const selected = this.selectedId ? state.redSnowmen.find((s) => s.id === this.selectedId) : undefined;
    if (!selected) return;
    const pulse = 1 + 0.12 * Math.sin(this.scene.time.now / 180);
    const hovered = this.hover ? this.nearestSpot(this.hover) : null;
    for (const spot of this.spots) {
      const p = feet(spot);
      g.fillStyle(0xffffff, 0.75).fillCircle(p.x, p.y, SPOT_RADIUS * pulse);
      g.lineStyle(2.5, 0x269ed0, 0.9).strokeCircle(p.x, p.y, SPOT_RADIUS * pulse);
    }
    if (hovered) {
      const from = feet(selected);
      const to = feet(hovered);
      g.lineStyle(3, 0xffffff, 0.8).lineBetween(from.x, from.y, to.x, to.y);
      g.fillStyle(0xf3c04b).fillCircle(to.x, to.y, SPOT_RADIUS * 1.5);
      g.lineStyle(3, 0xb8860b).strokeCircle(to.x, to.y, SPOT_RADIUS * 1.5);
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
