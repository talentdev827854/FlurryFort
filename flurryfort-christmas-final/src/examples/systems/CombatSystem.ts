import Phaser from "phaser";
import type { Snowman } from "../entities/Snowman";
import type { CrystalTree } from "../entities/CrystalTree";
import { GAME } from "../gameConfig";

export class CombatSystem {
  private lastThink = 0;
  private nextShotAt = new Map<string, number>();
  private nextTreeHitAt = new Map<string, number>();
  constructor(private scene: Phaser.Scene, private tree: CrystalTree) {}

  update(time: number, red: Snowman[], blue: Snowman[]) {
    if (time - this.lastThink < GAME.aiThinkMs) return;
    this.lastThink = time;
    for (const unit of [...red, ...blue]) {
      if (!unit.alive) continue;
      const enemies = (unit.team === "red" ? blue : red).filter(e => e.alive);
      const target = enemies.sort((a,b) => Phaser.Math.Distance.Between(unit.x,unit.y,a.x,a.y) - Phaser.Math.Distance.Between(unit.x,unit.y,b.x,b.y))[0];
      const range = unit.team === "red" ? GAME.redAttackRange : GAME.blueAttackRange;
      const targetDistance = target ? Phaser.Math.Distance.Between(unit.x,unit.y,target.x,target.y) : Infinity;
      if (target && targetDistance <= range) {
        if (time >= (this.nextShotAt.get(unit.id) ?? 0)) {
          this.nextShotAt.set(unit.id, time + 620);
          this.throwSnowball(unit, target.x, target.y, () => { if (target.alive) target.applyDamage(GAME.snowballDamage); });
        }
      } else if (unit.team === "blue") {
        const dx = this.tree.x - unit.x, dy = this.tree.y - unit.y;
        const dist = Math.max(1, Math.hypot(dx,dy));
        if (dist <= GAME.treeAttackRange) {
          if (time >= (this.nextTreeHitAt.get(unit.id) ?? 0)) {
            this.nextTreeHitAt.set(unit.id, time + 900);
            this.throwSnowball(unit, this.tree.x, this.tree.y - 28, () => this.tree.damage(1));
          }
        } else {
          const step = 1 - Math.exp(-0.18);
          unit.x += dx / dist * 95 * step;
          unit.y += dy / dist * 95 * step;
          unit.setDepth(unit.y);
        }
      }
    }
  }

  private throwSnowball(from: Snowman, x: number, y: number, hit: () => void) {
    const ball = this.scene.add.image(from.x, from.y - 12, "snowball").setDisplaySize(16,16).setDepth(1500);
    this.scene.tweens.add({ targets: ball, x, y, duration: 220, ease: "Linear", onComplete: () => { ball.destroy(); hit(); } });
  }
}
