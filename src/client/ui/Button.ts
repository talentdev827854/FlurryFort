import type * as Phaser from 'phaser';
import { textStyle, type ButtonArt } from '../game/theme';

export type ButtonOptions = {
  art: ButtonArt;
  fontSize?: number;
  width: number;
};

/** A glossy candy-colored button. */
export class Button {
  readonly container: Phaser.GameObjects.Container;
  private readonly face: Phaser.GameObjects.Container;
  private readonly label: Phaser.GameObjects.Text;

  constructor(
    scene: Phaser.Scene,
    text: string,
    private readonly onClick: () => void,
    options: ButtonOptions
  ) {
    const fontSize = options.fontSize ?? 20;
    const { width } = options;
    const height = fontSize * 2.5;
    this.label = scene.add
      .text(0, -1, text, { ...textStyle(fontSize, '#ffffff'), stroke: '#173d5c', strokeThickness: 4 })
      .setOrigin(0.5);
    const art = scene.add.image(0, 0, `ui-button-${options.art}`).setDisplaySize(width, height);
    const zone = scene.add.zone(0, 0, width, height).setInteractive({ useHandCursor: true });
    this.face = scene.add.container(0, 0, [art, this.label]);
    this.container = scene.add.container(0, 0, [this.face, zone]);

    zone.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      this.press();
    });
    zone.on('pointerover', () => this.face.setScale(1.05));
    zone.on('pointerout', () => this.face.setScale(1));
  }

  private press(): void {
    this.face.setScale(0.93);
    this.container.scene.time.delayedCall(90, () => {
      this.face.setScale(1);
      this.onClick();
    });
  }

  setText(text: string): this {
    this.label.setText(text);
    return this;
  }

  setPosition(x: number, y: number): this {
    this.container.setPosition(x, y);
    return this;
  }
}
