import Phaser from "phaser";
import type { Snowman } from "../entities/Snowman";

/** Red defenders can be dragged only on their half of the arena. */
export class DragController {
  private selected?: Snowman;
  private target = new Phaser.Math.Vector2();
  private ring: Phaser.GameObjects.Arc;
  constructor(private scene: Phaser.Scene, private centerX: number, private bounds: Phaser.Geom.Rectangle) {
    this.ring = scene.add.circle(0, 0, 43, 0x6bdcff, 0.12).setStrokeStyle(3, 0x269ed0, 0.9).setVisible(false).setDepth(1800);
    scene.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      const unit = this.findRedAt(p.worldX, p.worldY);
      if (!unit) return;
      this.selected = unit;
      this.target.set(p.worldX, p.worldY);
      this.ring.setVisible(true).setPosition(unit.x, unit.y + 18);
      this.scene.events.emit("unit-selected", unit);
    });
    scene.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (this.selected && p.isDown) this.target.set(p.worldX, p.worldY);
    });
    scene.input.on("pointerup", () => { this.selected = undefined; this.ring.setVisible(false); });
  }
  update(delta: number, redUnits: Snowman[]) {
    if (!this.selected?.alive) return;
    const r = this.selected;
    const minX = this.centerX + 38; // red side only
    const x = Phaser.Math.Clamp(this.target.x, minX, this.bounds.right - 38);
    const y = Phaser.Math.Clamp(this.target.y, this.bounds.top + 38, this.bounds.bottom - 38);
    const t = 1 - Math.exp(-delta / 45); // smooth follow without sluggish drag
    r.x = Phaser.Math.Linear(r.x, x, t);
    r.y = Phaser.Math.Linear(r.y, y, t);
    r.setDepth(r.y);
    this.ring.setPosition(r.x, r.y + 18);
  }
  private findRedAt(x: number, y: number): Snowman | undefined {
    const list = this.scene.registry.get("redUnits") as Snowman[] | undefined;
    return list?.find(u => u.alive && u.getBounds().contains(x, y));
  }
}
