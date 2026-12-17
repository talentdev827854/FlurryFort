import * as Phaser from 'phaser';
import { AUTO, Game } from 'phaser';
import { BattleScene } from './game/scenes/BattleScene';
import { BootScene } from './game/scenes/BootScene';
import { MenuScene } from './game/scenes/MenuScene';

const config: Phaser.Types.Core.GameConfig = {
  type: AUTO,
  // Reddit controls focus for its embedded game frame.
  autoFocus: false,
  parent: 'game-container',
  backgroundColor: '#cfe9f8',
  scale: {
    // The canvas fills the post; each scene lays itself out for the current size.
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 1024,
    height: 640,
  },
  render: {
    antialias: true,
    // The art is drawn much smaller than its source. Mipmaps keep the outlines smooth.
    mipmapFilter: 'LINEAR_MIPMAP_LINEAR',
  },
  input: {
    activePointers: 3,
  },
  scene: [BootScene, MenuScene, BattleScene],
};

document.addEventListener('DOMContentLoaded', () => {
  new Game(config);
});
