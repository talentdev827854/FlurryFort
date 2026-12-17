import type * as Phaser from 'phaser';
import { COLORS, textStyle } from '../game/theme';
import { Button } from './Button';
import { drawCard } from './card';

export class PauseMenu {
  private readonly root: Phaser.GameObjects.Container;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly card: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, actions: { resume: () => void; restart: () => void; menu: () => void }) {
    this.dim = scene.add.rectangle(0, 0, 10, 10, 0x123856, 0.4).setOrigin(0).setInteractive();
    const panel = scene.add.graphics();
    drawCard(panel, 0, 0, 300, 290);
    const title = scene.add.text(0, -108, 'Paused', textStyle(34)).setOrigin(0.5);
    const hint = scene.add.text(0, -76, 'Catch your breath!', textStyle(15, COLORS.muted, false)).setOrigin(0.5);
    const buttons = [
      new Button(scene, 'Resume', actions.resume, { art: 'resume', width: 210 }).setPosition(0, -28),
      new Button(scene, 'Restart', actions.restart, { art: 'restart', width: 210 }).setPosition(0, 32),
      new Button(scene, 'Menu', actions.menu, { art: 'menu', width: 210 }).setPosition(0, 92),
    ];
    this.card = scene.add.container(0, 0, [panel, title, hint, ...buttons.map((b) => b.container)]);
    this.root = scene.add.container(0, 0, [this.dim, this.card]).setDepth(25).setVisible(false);
  }

  setVisible(visible: boolean): void {
    this.root.setVisible(visible);
  }

  layout(width: number, height: number, top: number): void {
    // The HUD stays clear, so its pause button also resumes.
    this.dim.setPosition(0, top).setSize(width, height - top);
    this.card
      .setPosition(width / 2, top + (height - top) / 2)
      .setScale(Math.min(1, (width - 20) / 310, (height - top - 10) / 310));
  }
}
