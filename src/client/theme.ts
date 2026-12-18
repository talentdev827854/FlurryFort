import type * as Phaser from 'phaser';
import type { Reward, Role } from '../shared/sim/types';

export const FONT = '"Arial Rounded MT Bold", "Trebuchet MS", "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export const COLORS = {
  ink: 0x173d5c,
  inkCss: '#173d5c',
  paper: 0xffffff,
  paperCss: '#ffffff',
  muted: '#54748c',
  /** Dark blue HUD plates with gold or light blue edges. */
  plate: 0x1d5788,
  plateEdge: 0x8fd0f2,
  gold: 0xf3c04b,
  goldCss: '#ffd977',
  red: 0xe03131,
  redCss: '#d62f3c',
  ice: 0x6bdcff,
};

/** Text style with crisp rendering on high-DPI screens. */
export const textStyle = (
  size: number,
  color: string = COLORS.inkCss,
  bold = true
): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: FONT,
  fontSize: `${Math.round(size)}px`,
  fontStyle: bold ? 'bold' : 'normal',
  color,
  resolution: Math.min(window.devicePixelRatio || 1, 3),
});

export const TEXTURES = {
  red: 'snowman-red',
  blue: 'snowman-blue',
  tree: 'tree',
  snowball: 'snowball',
  shadow: 'shadow',
  puff: 'snow-puff',
  hitMarks: 'hit-marks',
  shard: 'crystal-shard',
  sparkle: 'crystal-sparkle',
  logo: 'logo',
  /** Crystals earned for the Christmas Tree, one per round cleared. */
  crystal: 'ui-crystal_pip',
  /** The tree's health in a round (drawn in BootScene). */
  heart: 'ui-heart',
} as const;

/** Small images in /assets/props and /assets/ui, loaded under `prop-…` and `ui-…`. */
export const PROPS = ['crystal_cluster', 'gift_green', 'gift_red', 'lantern', 'snow_pile'] as const;
export const ICONS = ['crystal_pip', 'pause', 'play', 'snowflake', 'sound', 'trophy', 'crown'] as const;
export const BUTTONS = ['how_to_play', 'menu', 'play', 'restart', 'resume'] as const;
export type ButtonArt = (typeof BUTTONS)[number];

/**
 * Frames of the team sheets (see tools/pack_assets.py). Standing frames 0-3
 * match the outfit stages; so do the walking and wind-up frames: add the stage.
 */
export const FRAMES = {
  full: 0,
  fallen: 4,
  /** Mid-stride, one per outfit stage (walk + stage). A step alternates it with the standing frame. */
  walk: 5,
  /** Snowball raised to throw, one per outfit stage (windUp + stage). */
  windUp: 9,
  /** The follow-through of a throw, fully dressed. */
  throw: 13,
} as const;
/** Size of one snowman frame in pixels. */
export const FRAME_SIZE = 256;
/** Size of one Christmas Tree frame in pixels. */
export const TREE_FRAME_SIZE = 512;

/**
 * Painted scenery for each round, in order (round 1 first), with how far down
 * the picture its snow field starts (0..1). The day passes as the rounds go by:
 * bright morning, forests, sunrise, the misty "Midnight Battle", the last light
 * of the "Last Stand", and the Christmas Miracle at twilight.
 */
export const BACKGROUNDS = [
  { file: 'bg_01_classic_mountains', horizon: 0.36 },
  { file: 'bg_02_snowy_valley', horizon: 0.44 },
  { file: 'bg_03_pine_forest', horizon: 0.38 },
  { file: 'bg_07_frosty_pines', horizon: 0.3 },
  { file: 'bg_04_blue_mountain_field', horizon: 0.49 },
  { file: 'bg_06_golden_sunrise', horizon: 0.38 },
  { file: 'bg_09_sunrise_peaks', horizon: 0.52 },
  { file: 'bg_10_misty_mountains', horizon: 0.48 },
  { file: 'bg_05_pink_sunset', horizon: 0.41 },
  { file: 'bg_08_twilight_mountains', horizon: 0.43 },
] as const;
export type BackgroundArt = (typeof BACKGROUNDS)[number];

/** The scenery of round `round` (1-based). */
export const backgroundFor = (round: number): BackgroundArt =>
  BACKGROUNDS[Math.max(0, round - 1) % BACKGROUNDS.length] ?? BACKGROUNDS[0];

/** Load a round's scenery if it is not loaded yet. Call `then` when it is ready. */
export const loadBackground = (scene: Phaser.Scene, art: BackgroundArt, then: () => void): void => {
  if (scene.textures.exists(art.file)) {
    then();
    return;
  }
  scene.load.image(art.file, `/assets/backgrounds/${art.file}.jpg`);
  scene.load.once('complete', then);
  scene.load.start();
};

/** Icons from the upgrade kit (public/assets/upgrade/icons), loaded as `icon-…`. */
export const KIT_ICONS = ['crystal', 'crystal_shield', 'frost_power', 'gift', 'snowstorm', 'victory_star', 'warm_winter'] as const;
export type KitIcon = (typeof KIT_ICONS)[number];
export const iconKey = (name: KitIcon): string => `icon-${name}`;

/** Portraits of the blue snowman kinds (public/assets/upgrade/enemies), shown when a round introduces one. */
export const PORTRAITS = { runner: 'blue_runner', guardian: 'blue_guardian', giant: 'blue_giant' } as const;
export const portraitKey = (role: keyof typeof PORTRAITS): string => `portrait-${role}`;

export const ROLE_INFO: Record<keyof typeof PORTRAITS, { name: string; text: string }> = {
  runner: { name: 'Runner', text: 'Fast, but throws from close by' },
  guardian: { name: 'Guardian', text: 'Slow and sturdy behind an ice shield' },
  giant: { name: 'Snow Giant', text: 'Huge, slow, and throws hard' },
};

/** Drawn size of each kind of snowman, relative to a soldier. */
export const ROLE_SCALE: Record<Role, number> = { soldier: 1, runner: 0.88, guardian: 1.1, giant: 1.55 };

/** The rewards offered after a cleared round. */
export const REWARD_INFO: Record<Reward, { icon: KitIcon; name: string; text: string }> = {
  frost_power: { icon: 'frost_power', name: 'Frost Power', text: 'Throw 15% faster' },
  warm_winter: { icon: 'warm_winter', name: 'Warm Winter', text: 'Re-dress one hurt snowman' },
  crystal_shield: { icon: 'crystal_shield', name: 'Crystal Shield', text: 'Block one hit on the tree' },
};

/** Snowman sprite height in world units (the field is 960 x 540). */
export const SNOWMAN_HEIGHT = 92;
/** Where the feet sit on the sprite (fraction of its height). Sprites are anchored here. */
export const SNOWMAN_FOOT_Y = 240 / 256;
/** Distance from the body center (the snowman's game position) down to the feet, in world units. */
export const FOOT_OFFSET = 17;
