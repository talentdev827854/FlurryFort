import Phaser from "phaser";
import type { Team, OutfitStage } from "../gameConfig";

/** Internal HP drives combat; clothing and the final fall pose communicate condition. No unit HP bar is drawn. */
export class Snowman extends Phaser.GameObjects.Container {
  readonly team: Team;
  readonly id: string;
  hp = 100;
  readonly maxHp = 100;
  alive = true;
  private body: Phaser.GameObjects.Image;
  private stage: OutfitStage = 0;
  private falling = false;

  constructor(scene: Phaser.Scene, id: string, team: Team, x: number, y: number) {
    super(scene, x, y);
    this.id = id;
    this.team = team;
    this.body = scene.add.image(0, 0, `snowman-${team}-health-100`).setDisplaySize(72, 92);
    this.add(this.body);
    this.setSize(68, 88);
    scene.add.existing(this);
    this.refreshOutfit(true);
  }

  applyDamage(amount: number) {
    if (!this.alive || amount <= 0) return;
    this.hp = Phaser.Math.Clamp(this.hp - amount, 0, this.maxHp);
    this.refreshOutfit();
    this.scene.tweens.add({ targets: this, scaleX: 0.9, scaleY: 1.07, duration: 90, yoyo: true, ease: "Sine.easeOut" });
    this.scene.events.emit("snowman-hit", { team: this.team, x: this.x, y: this.y });
    if (this.hp <= 0) this.knockOut();
  }

  private refreshOutfit(force = false) {
    const pct = this.hp / this.maxHp * 100;
    const next: OutfitStage = pct > 75 ? 0 : pct > 50 ? 1 : pct > 25 ? 2 : 3;
    if (!force && next === this.stage) return;
    const previous = this.stage;
    this.stage = next;
    const fileKey = ["100", "60", "30", "10-scuffed"][next];
    this.body.setTexture(`snowman-${this.team}-health-${fileKey}`);
    this.body.setDisplaySize(72, 92);
    if (!force && next > previous) {
      if (next === 1) this.flyAccessory("hat");
      if (next === 2) this.flyAccessory("scarf");
      if (next === 3) this.flyAccessory("mittens");
    }
  }

  private flyAccessory(kind: "hat" | "scarf" | "mittens") {
    const item = this.scene.add.image(this.x, this.y + (kind === "hat" ? -34 : 4), `${kind}-fly-${this.team}`)
      .setDepth(this.depth + 20);
    item.setDisplaySize(kind === "hat" ? 36 : kind === "scarf" ? 40 : 42, kind === "hat" ? 28 : kind === "scarf" ? 27 : 24);
    this.scene.tweens.add({
      targets: item,
      x: item.x + (this.team === "red" ? -42 : 42),
      y: item.y - 34,
      angle: this.team === "red" ? -55 : 55,
      alpha: 0,
      duration: 360,
      ease: "Cubic.easeOut",
      onComplete: () => item.destroy(),
    });
  }

  private knockOut() {
    if (!this.alive || this.falling) return;
    this.alive = false;
    this.falling = true;
    this.setActive(false);
    // Final pose is already lying down and has no hat, scarf or mittens.
    this.body.setTexture(`snowman-${this.team}-fall-over`).setDisplaySize(112, 112).setAngle(0);
    this.setVisible(true);
    this.scene.tweens.add({
      targets: this.body,
      y: 7,
      scaleX: 1.08,
      scaleY: 0.94,
      duration: 260,
      yoyo: true,
      ease: "Back.easeOut",
      onComplete: () => {
        const puff = this.scene.add.image(this.x, this.y + 8, "snow-puff").setDepth(this.depth + 30).setScale(0.28);
        this.scene.tweens.add({ targets: puff, scale: 0.78, alpha: 0, duration: 380, onComplete: () => puff.destroy() });
        this.setVisible(false);
        this.scene.events.emit("snowman-knockout", { unit: this, team: this.team, id: this.id, x: this.x, y: this.y });
      },
    });
  }

  respawn(x: number, y: number) {
    this.hp = this.maxHp;
    this.alive = true;
    this.falling = false;
    this.setPosition(x, y);
    this.setVisible(true);
    this.setActive(true);
    this.setScale(1);
    this.body.setAngle(0).setDisplaySize(72, 92);
    this.refreshOutfit(true);
    this.setAlpha(0);
    this.scene.tweens.add({ targets: this, alpha: 1, duration: 240, ease: "Sine.easeOut" });
  }
}
