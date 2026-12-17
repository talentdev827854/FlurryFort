import type * as Phaser from 'phaser';
import { COLORS } from '../game/theme';

/** Draws a snowy white card centered on (x, y). */
export const drawCard = (g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void => {
  const left = x - w / 2;
  const top = y - h / 2;
  g.fillStyle(0x123856, 0.28).fillRoundedRect(left, top + 8, w, h, 24);
  g.fillStyle(0xdceffb).fillRoundedRect(left, top, w, h, 24);
  g.fillStyle(0xffffff).fillRoundedRect(left, top, w, h - 10, 24);
  g.lineStyle(4, 0x6fb3de).strokeRoundedRect(left, top, w, h, 24);
};

/** Draws a dark blue HUD plate with a colored edge. */
export const drawPlate = (
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  edge: number
): void => {
  const r = Math.min(16, h / 2);
  g.fillStyle(0x0e3554, 0.3).fillRoundedRect(x, y + 3, w, h, r);
  g.fillStyle(COLORS.plate, 0.94).fillRoundedRect(x, y, w, h, r);
  g.fillStyle(0xffffff, 0.12).fillRoundedRect(x + 4, y + 3, w - 8, h * 0.36, r * 0.5);
  g.lineStyle(2.5, edge).strokeRoundedRect(x, y, w, h, r);
};
