import type * as Phaser from 'phaser';
import type { BackgroundArt } from '../theme';

const FLAKES = 34;
/** How much taller the snow field may be drawn than painted. More would distort the bushes. */
const MAX_SNOW_STRETCH = 1.7;

type Flake = { dot: Phaser.GameObjects.Arc; x: number; speed: number; phase: number };

/** The painted mountains behind everything, and a few slow snowflakes in front of them. */
export class Scenery {
  private readonly sky: Phaser.GameObjects.Image | null = null;
  private readonly snow: Phaser.GameObjects.Image | null = null;
  private readonly flakes: Flake[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    art: BackgroundArt
  ) {
    // If the picture did not load, the camera's sky color shows instead.
    if (scene.textures.exists(art.file)) {
      const texture = scene.textures.get(art.file);
      const { width, height } = texture.getSourceImage();
      const split = Math.round(height * art.horizon);
      if (!texture.has('sky')) {
        texture.add('sky', 0, 0, 0, width, split);
        texture.add('snow', 0, 0, split, width, height - split);
      }
      this.sky = scene.add.image(0, 0, art.file, 'sky').setOrigin(0.5, 1).setDepth(-100);
      this.snow = scene.add.image(0, 0, art.file, 'snow').setOrigin(0.5, 0).setDepth(-101);
    }
    for (let i = 0; i < FLAKES; i++) {
      const dot = scene.add.circle(0, Math.random() * 900, 1.2 + Math.random() * 2, 0xffffff, 0.85).setDepth(5);
      this.flakes.push({ dot, x: Math.random(), speed: 14 + Math.random() * 22, phase: Math.random() * 6 });
    }
  }

  /**
   * Cover the screen with the snow field starting at `horizonY`. The snow may be
   * stretched a little, so the mountains above it do not have to be cropped.
   */
  layout(width: number, height: number, horizonY: number): void {
    const { sky, snow } = this;
    if (!sky || !snow) return;
    const snowScale = (height - horizonY) / snow.height;
    const scale = Math.max(width / sky.width, horizonY / sky.height, snowScale / MAX_SNOW_STRETCH);
    sky.setScale(scale).setPosition(width / 2, horizonY + 0.5);
    snow.setScale(scale, Math.max(scale, snowScale)).setPosition(width / 2, horizonY);
  }

  destroy(): void {
    this.sky?.destroy();
    this.snow?.destroy();
    for (const f of this.flakes) f.dot.destroy();
    this.flakes.length = 0;
  }

  update(dtMs: number): void {
    const { width, height } = this.scene.scale;
    const t = this.scene.time.now / 1000;
    for (const f of this.flakes) {
      let y = f.dot.y + (f.speed * dtMs) / 1000;
      if (y > height + 5) {
        y = -5;
        f.x = Math.random();
      }
      f.dot.setPosition(f.x * width + Math.sin(t * 0.7 + f.phase) * 12, y);
    }
  }
}
