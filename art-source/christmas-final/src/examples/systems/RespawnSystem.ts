import Phaser from "phaser";
import type { Snowman } from "../entities/Snowman";
import { GAME } from "../gameConfig";

/** Respawns a knocked-out unit on its own side; Blue reinforcements are handled separately. */
export class RespawnSystem {
  constructor(private scene: Phaser.Scene, private field: Phaser.Geom.Rectangle, private centerX: number) {
    scene.events.on("snowman-knockout", (payload:{unit:Snowman;team:"red"|"blue"}) => {
      const delay = GAME.redRespawnMs;
      scene.time.delayedCall(delay, () => {
        const x = payload.team === "red"
          ? Phaser.Math.Between(this.centerX + 55, Math.min(this.field.right - 170, this.centerX + 280))
          : Phaser.Math.Between(this.field.left + 55, this.centerX - 55);
        const y = Phaser.Math.Between(this.field.top + 55, this.field.bottom - 55);
        payload.unit.respawn(x,y);
      });
    });
  }
}
