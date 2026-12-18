import type * as Phaser from 'phaser';
import { canMove, orderRed, redDestination } from '../../shared/sim/battle';
import { distance, RED_TERRITORY } from '../../shared/sim/territory';
import type { GameState, Vec2 } from '../../shared/sim/types';
import type { Battlefield } from './Battlefield';
import { unlockAudio } from '../audio/sfx';
import { FOOT_OFFSET } from '../theme';

/** How close (world units) a tap must be to a red snowman to pick it up. Generous for fingers. */
const PICK_RADIUS = 46;
/** Taps this far (world units) past the center line are on the blue side: red cannot go there. */
const BLUE_SIDE_MARGIN = 30;

export type ControlEvents = {
  /** A snowman is picked up: show the red territory. */
  onShowTerritory: (visible: boolean) => void;
  /** A snowman was picked up (the first time each match shows a hint). */
  onSelect: () => void;
  /** A picked-up snowman was sent to a spot. */
  onOrder: (to: Vec2) => void;
  /** The player tapped the blue side, where red snowmen cannot go. */
  onReject: (at: Vec2) => void;
};

/**
 * How the player moves red snowmen: tap one to pick it up (a ring shows under
 * it, with its throwing range), then tap where it should go and it walks
 * there. With a mouse, the spot it would walk to is previewed under the
 * pointer. A tap on a teammate's spot sends it right beside it; a tap on the
 * blue side is refused with a flash of the center line. Tap the snowman
 * again to put it down.
 */
export class MoveControls {
  private selectedId: string | null = null;
  /** Where the mouse is, to preview the spot it would pick. */
  private hover: Vec2 | null = null;
  private readonly marks: Phaser.GameObjects.Graphics;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly battlefield: Battlefield,
    private readonly getState: () => GameState,
    private readonly events: ControlEvents,
    /** Ground layer for the markers, under the snowmen. */
    ground: Phaser.GameObjects.Container
  ) {
    this.marks = scene.add.graphics();
    ground.add(this.marks);
    scene.input.on('pointerdown', this.onDown, this);
    scene.input.on('pointermove', this.onMove, this);
  }

  /** The snowman picked up, if any. */
  get selected(): string | null {
    return this.selectedId;
  }

  private findRed(p: Vec2): string | null {
    const state = this.getState();
    let best: string | null = null;
    let bestDist = PICK_RADIUS / Math.min(1, this.battlefield.scale);
    for (const s of state.redSnowmen) {
      if (!canMove(state, s.id)) continue;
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
    const p = this.battlefield.screenToWorld(pointer.x, pointer.y);
    // Fingers do not hover, so only a mouse previews the spot.
    this.hover = pointer.wasTouch ? null : p;
    const id = this.findRed(p);
    if (id) {
      // Pick this snowman up, or put it down again.
      this.select(this.selectedId === id ? null : id);
      if (this.selectedId) this.events.onSelect();
      return;
    }
    if (this.selectedId) this.sendSelected(p);
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    this.hover = pointer.wasTouch ? null : this.battlefield.screenToWorld(pointer.x, pointer.y);
  }

  private onBlueSide(p: Vec2): boolean {
    return p.x < RED_TERRITORY.minX - BLUE_SIDE_MARGIN;
  }

  private sendSelected(p: Vec2): void {
    const id = this.selectedId;
    if (!id) return;
    if (this.onBlueSide(p)) {
      // Keep the snowman picked up, so the next tap can send it.
      this.events.onReject(p);
      return;
    }
    this.select(null);
    const to = orderRed(this.getState(), id, p);
    if (to) this.events.onOrder(to);
  }

  private select(id: string | null): void {
    this.selectedId = id;
    this.events.onShowTerritory(id !== null);
  }

  /** Put down the picked-up snowman, e.g. when the match ends or pauses. */
  releaseAll(): void {
    if (this.selectedId) this.select(null);
  }

  /** Put down a snowman knocked out while picked up, and draw the markers. */
  update(): void {
    const state = this.getState();
    if (this.selectedId && !canMove(state, this.selectedId)) this.select(null);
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
    if (!selected || !this.hover) return;
    // Mouse only: preview the spot a click would send the snowman to.
    const from = feet(selected);
    if (this.onBlueSide(this.hover)) {
      const x = feet(this.hover);
      const r = 9;
      g.lineStyle(4, 0xd62f3c, 0.8).lineBetween(x.x - r, x.y - r, x.x + r, x.y + r).lineBetween(x.x - r, x.y + r, x.x + r, x.y - r);
      return;
    }
    const to = feet(redDestination(state, selected.id, this.hover));
    const pulse = 1 + 0.08 * Math.sin(this.scene.time.now / 160);
    const steps = Math.floor(distance(from, to) / 14);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      g.fillStyle(0xffffff, 0.75).fillCircle(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, 2.5);
    }
    const [w, h] = flat(34 * pulse, 15 * pulse);
    g.fillStyle(0xf3c04b, 0.45).fillEllipse(to.x, to.y, w, h);
    g.lineStyle(2.5, 0xb8860b, 0.9).strokeEllipse(to.x, to.y, w, h);
  }

  destroy(): void {
    this.scene.input.off('pointerdown', this.onDown, this);
    this.scene.input.off('pointermove', this.onMove, this);
  }
}
