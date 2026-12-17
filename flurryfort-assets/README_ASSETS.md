# FlurryFort Art Assets

This folder contains the image assets for FlurryFort. Copy the `public/assets` folder into the root of your existing Devvit/Phaser project. Do not replace your existing `package.json`, `devvit.json`, or `src` folder.

## Folder contents

```text
public/assets/
├── characters/
│   ├── blue/
│   │   ├── snowman_idle.png
│   │   ├── snowman_hat_off.png
│   │   ├── snowman_hat_scarf_off.png
│   │   └── variants/
│   │       ├── snowman_run.png
│   │       ├── snowman_throw.png
│   │       ├── snowman_cheer.png
│   │       └── snowman_attack.png
│   └── red/
│       ├── snowman_idle.png
│       ├── snowman_hat_off.png
│       ├── snowman_hat_scarf_off.png
│       └── variants/
│           ├── snowman_run.png
│           ├── snowman_throw.png
│           ├── snowman_cheer.png
│           └── snowman_attack.png
├── accessories/
│   ├── blue/
│   │   ├── hat.png
│   │   └── scarf.png
│   └── red/
│       ├── hat.png
│       └── scarf.png
├── projectiles/
│   └── snowball.png
├── sheets/
│   ├── snowman_damage_states_blue.png
│   └── snowman_damage_states_red.png
└── reference/
    ├── battlefield_layout_reference.png
    ├── character_pose_reference.png
    ├── accessory_reference.png
    ├── blue_hit_spark.png
    ├── red_hit_spark.png
    ├── ground_shadow.png
    └── bonus_crown.png
```

## Character files

- `snowman_idle.png`: standard character used at match start.
- `snowman_hat_off.png`: first-hit appearance (hat removed, scarf remains).
- `snowman_hat_scarf_off.png`: second-hit appearance (hat and scarf removed).
- `variants/`: alternate poses for movement, throwing, cheering, and holding a snowball.

## Damage sprite sheet format

Both `sheets/snowman_damage_states_*.png` files are horizontal sprite sheets with 3 frames. Each frame is 320 × 320 pixels. Total sheet size is 960 × 320 pixels.

Frame order:

| Frame | State |
|---|---|
| 0 | Hat and scarf on |
| 1 | Hat off, scarf on |
| 2 | Hat and scarf off |

Phaser example:

```ts
this.load.spritesheet('blue-damage-states', '/assets/sheets/snowman_damage_states_blue.png', {
  frameWidth: 320,
  frameHeight: 320,
});

// On the first hit:
blueSnowman.setFrame(1);

// On the second hit:
blueSnowman.setFrame(2);

// On respawn:
blueSnowman.setFrame(0);
```

The separate character images are also available if you prefer to swap textures rather than use a spritesheet.

## Phaser preload example

```ts
this.load.image('blue-snowman', '/assets/characters/blue/snowman_idle.png');
this.load.image('red-snowman', '/assets/characters/red/snowman_idle.png');
this.load.image('snowball', '/assets/projectiles/snowball.png');
this.load.image('blue-hat', '/assets/accessories/blue/hat.png');
this.load.image('blue-scarf', '/assets/accessories/blue/scarf.png');
this.load.image('red-hat', '/assets/accessories/red/hat.png');
this.load.image('red-scarf', '/assets/accessories/red/scarf.png');
```

## Notes

- PNG files use transparency.
- Character art is normalized to 320 × 320 pixels for consistent Phaser sizing.
- The pose/reference sheets are visual references; use the individual files for runtime sprites.
- The battlefield image is a reference only. Draw the actual field with Phaser graphics so it can resize cleanly.
- Merge this pack into your existing project; it intentionally does not include replacement project configuration files.
