import type * as Phaser from 'phaser';
import type { Battlefield } from '../game/battlefield/Battlefield';
import { COLORS, textStyle } from '../game/theme';

/** Shortest time between two callouts with the same words (ms), so the screen stays readable. */
const REPEAT_MS: Record<string, number> = { 'PLOP!': 2200, 'BONK!': 900, 'Brrr!': 1600, 'WAVE INCOMING!': 9000 };

/** Short playful words: small ones over the action and one banner at the top of the field. */
export class Callouts {
  private readonly lastShown = new Map<string, number>();
  private banner: Phaser.GameObjects.Container | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly field: Battlefield
  ) {}

  private allowed(text: string): boolean {
    const now = this.scene.time.now;
    if (now - (this.lastShown.get(text) ?? -Infinity) < (REPEAT_MS[text] ?? 400)) return false;
    this.lastShown.set(text, now);
    return true;
  }

  /** A word that pops up over a spot on the field. */
  pop(text: string, x: number, y: number, color: string, size = 22): void {
    if (!this.allowed(text)) return;
    const { field } = this;
    const from = field.raise({ x, y }, 62);
    const to = field.raise({ x, y }, 92);
    const label = this.scene.add
      .text(from.x, from.y, text, { ...textStyle(size, color), stroke: '#ffffff', strokeThickness: 6 })
      .setOrigin(0.5)
      .setRotation(-field.rotation)
      .setScale(0.4);
    field.fx.add(label);
    this.scene.tweens.add({ targets: label, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: label, ...to, duration: 700, ease: 'Quad.easeOut' });
    this.scene.tweens.add({ targets: label, alpha: 0, delay: 450, duration: 250, onComplete: () => label.destroy() });
  }

  /** A short announcement at the top of the field. */
  announce(text: string, color: number = COLORS.plate): void {
    if (!this.allowed(text)) return;
    this.banner?.destroy();
    const { width } = this.scene.scale;
    const label = this.scene.add.text(0, 0, text, textStyle(19, '#ffffff')).setOrigin(0.5);
    const w = label.width + 40;
    const plate = this.scene.add.graphics();
    plate.fillStyle(color, 0.94).fillRoundedRect(-w / 2, -19, w, 38, 19);
    plate.lineStyle(2.5, 0xffffff, 0.9).strokeRoundedRect(-w / 2, -19, w, 38, 19);
    const y = this.field.top + 30;
    const k = Math.min(1, (width - 20) / w);
    const banner = this.scene.add
      .container(width / 2, y, [plate, label])
      .setDepth(12)
      .setScale(k * 0.6)
      .setAlpha(0);
    this.banner = banner;
    this.scene.tweens.add({ targets: banner, scale: k, alpha: 1, duration: 160, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: banner,
      y: y - 14,
      alpha: 0,
      delay: 720,
      duration: 180,
      onComplete: () => banner.destroy(),
    });
  }
}
