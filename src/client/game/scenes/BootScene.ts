import { Scene } from 'phaser';
import { BACKGROUNDS, BUTTONS, FRAME_SIZE, ICONS, PROPS, TEXTURES, textStyle, TREE_FRAME_SIZE } from '../theme';

/** Loads the art, then opens the menu. Battles load their own scenery. */
export class BootScene extends Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.cameras.main.setBackgroundColor(0xcfe9f8);
    const { width, height } = this.scale;
    const label = this.add.text(width / 2, height / 2, 'Packing snow…', textStyle(20)).setOrigin(0.5);
    this.load.on('progress', (p: number) => label.setText(`Packing snow… ${Math.round(p * 100)}%`));

    for (const team of ['red', 'blue'] as const) {
      this.load.spritesheet(TEXTURES[team], `/assets/sheets/snowman_${team}.png`, {
        frameWidth: FRAME_SIZE,
        frameHeight: FRAME_SIZE,
      });
      for (const item of ['hat', 'scarf', 'mittens']) {
        this.load.image(`${team}-${item}`, `/assets/effects/${item}_${team}.png`);
      }
    }
    this.load.spritesheet(TEXTURES.tree, '/assets/tree/tree_states.png', {
      frameWidth: TREE_FRAME_SIZE,
      frameHeight: TREE_FRAME_SIZE,
    });
    this.load.image(TEXTURES.snowball, '/assets/effects/snowball.png');
    this.load.image(TEXTURES.shadow, '/assets/effects/shadow.png');
    this.load.image(TEXTURES.puff, '/assets/effects/snow_puff.png');
    this.load.image(TEXTURES.hitMarks, '/assets/effects/hit_marks.png');
    this.load.image(TEXTURES.shard, '/assets/effects/crystal_shard.png');
    this.load.image(TEXTURES.sparkle, '/assets/effects/crystal_sparkle.png');
    this.load.image(TEXTURES.logo, '/assets/ui/logo.png');
    for (const name of PROPS) this.load.image(`prop-${name}`, `/assets/props/${name}.png`);
    for (const name of ICONS) this.load.image(`ui-${name}`, `/assets/ui/${name}.png`);
    for (const name of BUTTONS) this.load.image(`ui-button-${name}`, `/assets/ui/button_${name}.png`);
    this.load.image(BACKGROUNDS[0].file, `/assets/backgrounds/${BACKGROUNDS[0].file}.jpg`);
  }

  create(): void {
    this.scene.start('Menu');
  }
}
