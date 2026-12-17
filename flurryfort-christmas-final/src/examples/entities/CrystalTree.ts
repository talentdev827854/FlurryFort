import Phaser from "phaser";

/** The tree's HP is communicated by its artwork and five crystal pips, not a long health bar. */
export class CrystalTree extends Phaser.GameObjects.Container {
  hp = 5;
  readonly maxHp = 5;
  private art: Phaser.GameObjects.Image;
  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y);
    this.art = scene.add.image(0, 0, "tree-healthy").setDisplaySize(150, 188);
    this.add(this.art);
    scene.add.existing(this);
    this.setDepth(y - 1);
  }
  damage(amount = 1) {
    if (this.hp <= 0) return;
    this.hp = Math.max(0, this.hp - amount);
    const state = this.hp >= 4 ? "healthy" : this.hp >= 3 ? "damaged" : this.hp >= 1 ? "critical" : "destroyed";
    this.art.setTexture(`tree-${state}`);
    this.scene.tweens.add({ targets: this, x: this.x + 4, duration: 45, yoyo: true, repeat: 2 });
    this.scene.events.emit("tree-damaged", this.hp);
    if (this.hp === 0) this.scene.events.emit("tree-destroyed");
  }
}
