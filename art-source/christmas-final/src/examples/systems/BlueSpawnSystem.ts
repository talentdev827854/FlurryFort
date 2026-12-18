import Phaser from "phaser";
import type { Snowman } from "../entities/Snowman";
import { GAME } from "../gameConfig";

export class BlueSpawnSystem {
  private nextSpawnAt = 0;
  constructor(private scene: Phaser.Scene, private spawn: (x:number,y:number)=>Snowman) {}
  update(time: number, blueUnits: Snowman[], field: Phaser.Geom.Rectangle) {
    if (!this.nextSpawnAt) this.nextSpawnAt = time + Phaser.Math.Between(GAME.blueSpawnMinMs,GAME.blueSpawnMaxMs);
    if (time < this.nextSpawnAt || blueUnits.filter(u=>u.alive).length >= GAME.maxBlueUnits) return;
    const x = Phaser.Math.Between(field.left + 45, field.left + field.width * 0.38);
    const y = Phaser.Math.Between(field.top + 45, field.bottom - 45);
    this.spawn(x,y);
    this.scene.events.emit("blue-reinforcement");
    this.nextSpawnAt = time + Phaser.Math.Between(GAME.blueSpawnMinMs,GAME.blueSpawnMaxMs);
  }
}
