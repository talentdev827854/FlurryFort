import type * as Phaser from 'phaser';
import { GAME_CONFIG } from '../../shared/sim/config';
import { RED_TERRITORY } from '../../shared/sim/territory';
import type { Vec2 } from '../../shared/sim/types';
import type { PROPS } from '../theme';

const { field, tree } = GAME_CONFIG;

/** Scenery around the edge of the field: position and height in world units. */
const PROP_SPOTS: { name: (typeof PROPS)[number]; x: number; y: number; size: number }[] = [
  { name: 'lantern', x: field.width / 2, y: 22, size: 46 },
  { name: 'lantern', x: field.width / 2, y: field.height - 4, size: 46 },
  { name: 'snow_pile', x: 34, y: 22, size: 46 },
  { name: 'crystal_cluster', x: 26, y: field.height - 10, size: 44 },
  { name: 'snow_pile', x: field.width - 34, y: field.height - 8, size: 50 },
  { name: 'gift_green', x: field.width - 30, y: 40, size: 32 },
  { name: 'gift_red', x: field.width - 58, y: 30, size: 28 },
];

/**
 * Draws the battlefield and owns the world container that every game object
 * lives in. The world is always 960 x 540 units; the container is scaled to
 * fit the screen. On tall (portrait) screens it is rotated so the field runs
 * top-to-bottom with the red team at the bottom, near the player's thumbs.
 */
export class Battlefield {
  readonly world: Phaser.GameObjects.Container;
  /** Layer for snowballs and effects, above the snowmen. */
  readonly fx: Phaser.GameObjects.Container;
  private readonly territoryHint: Phaser.GameObjects.Graphics;
  private readonly treeZone: Phaser.GameObjects.Graphics;
  /** Flashes when the player taps the blue side: red snowmen stay right of this line. */
  private readonly boundary: Phaser.GameObjects.Graphics;
  private readonly props: Phaser.GameObjects.Image[];
  private danger = -1;

  /** Current world-to-screen scale. */
  scale = 1;
  /** 0 in landscape, PI/2 in portrait. */
  rotation = 0;
  /** Screen y of the field's top edge. */
  top = 0;

  constructor(private readonly scene: Phaser.Scene) {
    this.world = scene.add.container(0, 0);
    const { width, height } = field;

    // A light sheet of ice over the painted snow, so the units stand out.
    const ground = scene.add.graphics();
    ground.fillStyle(0xffffff, 0.34).fillRoundedRect(0, 0, width, height, 26);
    ground.fillStyle(0x4ba6ea, 0.1).fillRoundedRect(0, 0, width / 2, height, { tl: 26, bl: 26, tr: 0, br: 0 });
    ground.fillStyle(0xff8d9b, 0.08).fillRoundedRect(width / 2, 0, width / 2, height, { tl: 0, bl: 0, tr: 26, br: 26 });

    this.territoryHint = scene.add.graphics();
    this.territoryHint.fillStyle(0xff8d9b, 0.2);
    this.territoryHint.fillRoundedRect(
      RED_TERRITORY.minX - GAME_CONFIG.snowmanRadius,
      0,
      width - RED_TERRITORY.minX + GAME_CONFIG.snowmanRadius,
      height,
      { tl: 0, bl: 0, tr: 26, br: 26 }
    );
    this.territoryHint.setVisible(false);

    this.boundary = scene.add.graphics();
    const edge = RED_TERRITORY.minX - GAME_CONFIG.snowmanRadius;
    this.boundary.fillStyle(0xd62f3c, 0.22).fillRect(edge - 26, 0, 26, height);
    this.boundary.lineStyle(5, 0xd62f3c, 0.9).lineBetween(edge, 4, edge, height - 4);
    this.boundary.setAlpha(0);

    this.treeZone = scene.add.graphics();

    const lines = scene.add.graphics();
    const cx = width / 2;
    const cy = height / 2;
    lines.fillStyle(0xa9daf5, 0.35).fillCircle(cx, cy, 54);
    lines.lineStyle(4, 0xffffff, 0.95);
    lines.lineBetween(cx, 0, cx, cy - 54);
    lines.lineBetween(cx, cy + 54, cx, height);
    lines.strokeCircle(cx, cy, 54);
    lines.lineStyle(4, 0xffffff, 0.9);
    for (let j = 0; j < 6; j++) {
      const angle = (j * Math.PI) / 3;
      const x = Math.sin(angle);
      const y = Math.cos(angle);
      lines.lineBetween(cx, cy, cx + 34 * x, cy + 34 * y);
      for (const sign of [-1, 1]) {
        lines.lineBetween(cx + 18 * x, cy + 18 * y, cx + 26 * x + sign * 9 * y, cy + 26 * y - sign * 9 * x);
      }
    }
    lines.lineStyle(7, 0x5aa5d3, 0.45).strokeRoundedRect(0, 0, width, height, 26);
    lines.lineStyle(4, 0xffffff, 1).strokeRoundedRect(0, 0, width, height, 26);

    this.props = PROP_SPOTS.map(({ name, x, y, size }) =>
      scene.add.image(x, y, `prop-${name}`).setOrigin(0.5, 1).setDisplaySize(size, size)
    );

    this.fx = scene.add.container(0, 0);
    this.world.add([ground, this.treeZone, this.territoryHint, lines, this.boundary, ...this.props]);
  }

  /** Add a layer above the field, keeping the effects layer on top. */
  addLayer(layer: Phaser.GameObjects.Container): void {
    this.world.add(layer);
    if (!this.fx.parentContainer) this.world.add(this.fx);
    this.world.bringToTop(this.fx);
  }

  /** The dashed ring blue attacks the tree from. It pulses red while blue is inside. */
  update(dtMs: number, underAttack: boolean): void {
    const target = underAttack ? 0.6 + 0.4 * Math.sin(this.scene.time.now / 160) : 0;
    const next = Math.max(0, this.danger) + (target - Math.max(0, this.danger)) * Math.min(1, dtMs / 120);
    const settled = next < 0.01 ? 0 : next;
    if (Math.abs(settled - this.danger) < 0.01) return;
    this.danger = settled;

    const g = this.treeZone.clear();
    g.fillStyle(0xff5d73, 0.04 + 0.12 * settled).fillCircle(tree.x, tree.y, tree.attackRange);
    g.lineStyle(3, 0xf0566c, 0.5 + 0.5 * settled);
    const dashes = 40;
    for (let i = 0; i < dashes; i++) {
      const from = (i / dashes) * Math.PI * 2;
      const x = tree.x + Math.cos(from) * tree.attackRange;
      // The ring is wider than the space behind the tree; skip what is outside the field.
      if (x > field.width - 6) continue;
      g.beginPath();
      g.arc(tree.x, tree.y, tree.attackRange, from, from + (Math.PI / dashes) * 1.1);
      g.strokePath();
    }
  }

  /** A quick red flash of the line red snowmen cannot cross. */
  flashBoundary(): void {
    this.scene.tweens.killTweensOf(this.boundary);
    this.boundary.setAlpha(1);
    this.scene.tweens.add({ targets: this.boundary, alpha: 0, duration: 520, delay: 120, ease: 'Quad.easeIn' });
  }

  showTerritory(visible: boolean): void {
    this.territoryHint.setVisible(visible);
  }

  /** Fit the field into the screen area below the HUD. */
  layout(width: number, height: number, hudHeight: number): void {
    const margin = Math.max(8, Math.min(width, height) * 0.02);
    const availW = width - margin * 2;
    const portrait = height - hudHeight > availW * 1.15;
    // Leave some sky between the HUD and the field, so the mountains show.
    const sky = portrait ? 16 : height * 0.07;
    const availH = height - hudHeight - sky - margin;

    this.rotation = portrait ? Math.PI / 2 : 0;
    const fieldW = portrait ? field.height : field.width;
    const fieldH = portrait ? field.width : field.height;
    this.scale = Math.min(availW / fieldW, availH / fieldH);

    const left = (width - fieldW * this.scale) / 2;
    this.top = hudHeight + sky + (availH - fieldH * this.scale) * 0.6;
    this.world.setScale(this.scale);
    this.world.setRotation(this.rotation);
    // Rotating by +90deg maps world (x, y) to screen (-y, x), so shift right by the field height.
    this.world.setPosition(portrait ? left + fieldW * this.scale : left, this.top);
    for (const prop of this.props) prop.setRotation(-this.rotation);
  }

  screenToWorld(x: number, y: number): Vec2 {
    const p = this.world.getWorldTransformMatrix().applyInverse(x, y);
    return { x: p.x, y: p.y };
  }

  worldToScreen(x: number, y: number): Vec2 {
    const p = this.world.getWorldTransformMatrix().transformPoint(x, y);
    return { x: p.x, y: p.y };
  }

  /** Converts a world-space direction into screen space (for sprite facing). */
  worldDirToScreenX(dx: number, dy: number): number {
    return this.rotation === 0 ? dx : -dy;
  }

  /** A world position moved up on the screen, whichever way the field is rotated. */
  raise(p: Vec2, height: number): Vec2 {
    return this.rotation === 0 ? { x: p.x, y: p.y - height } : { x: p.x - height, y: p.y };
  }
}
