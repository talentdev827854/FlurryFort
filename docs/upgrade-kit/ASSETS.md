# New PNG assets — usage and mapping

All files below are generated original art. No SVG files. Existing character, outfit/animation, tree, battlefield, UI panels, and audio should remain from your current project. These new files are an **incremental** art pack, not the entire asset library. Source PNG sheets are included for future production reference; they are not uniform animation atlases. Use the separately cropped PNGs directly.

## Icons (192×192 RGBA)

| File under `public/assets/upgrade/icons/` | Key | Use |
|---|---|---|
| `gift.png` | `reward:gift` | Mystery gift pickup or reward screen |
| `frost_power.png` | `reward:frost_power` | +15% attack frequency next round |
| `warm_winter.png` | `reward:warm_winter` | One-time refill when red fighter reaches 1 HP |
| `crystal_shield.png` | `reward:crystal_shield` | Absorb next tree hit |
| `crystal.png` | `reward:crystal` | Collected crystal flies onto tree, progress icons |
| `victory_star.png` | `reward:star` | Final/tree celebration |
| `red_hat.png` | `fx:red_hat` | Red hat loss or cosmetic icon (only if it matches actual character style) |
| `snowstorm.png` | `event:snowstorm` | Blizzard warning/event UI |

Recommended display: 36–56px for reward card icons and 20–32px for HUD, preserve proportions. Gift pickup 30–40 logical px. Use pointer feedback and animation in Phaser; avoid embedding button labels in images. These are cropped from a generated irregular reference sheet, so soft outer glow may be trimmed. Inspect at actual game scale.

## Blue enemy concept poses (384×384 RGBA)

| File under `public/assets/upgrade/enemies/` | Key | Intended use |
|---|---|---|
| `blue_soldier.png` | `concept:blue_soldier` | Soldier reference |
| `blue_guardian.png` | `concept:blue_guardian` | Slow defender/armored opponent reference |
| `blue_runner.png` | `concept:blue_runner` | Fast snowman with ski goggles |
| `blue_giant.png` | `concept:blue_giant` | Giant/boss reference |

These are isolated **single poses**, not complete walking/attack/hit/damage animations and not identical to your current artwork. Preview for class selection, reward/info cards, or prototypes. Create matching consistent sprites for each enabled class and team: full/hat_off/scarf_off/gloves_off × idle/walk/windup/throw/hit, plus fallen; versioned 4–6 frames per loop or placeholder pose + tween. Align all foot anchors; keep no hat/scarf/gloves in the fallen pose. For runner removal state treat goggles as the first accessory or use a matching ski hat across final art. Do not replace old live sprites with this pack wholesale. Use old soldier animations for P0 and enable new classes only after missing states are generated/tested. Scale giant bigger in the game by role-specific display size and collision radius; concept crops themselves share canvas size.

## Source art
- `public/assets/upgrade/sheets/reward_icons_source.png`
- `public/assets/upgrade/sheets/blue_enemies_source.png`

## Preload sample
```ts
const icons = ['gift','frost_power','warm_winter','crystal_shield','crystal','victory_star','red_hat','snowstorm'];
const keys = ['reward:gift','reward:frost_power','reward:warm_winter','reward:crystal_shield','reward:crystal','reward:star','fx:red_hat','event:snowstorm'];
icons.forEach((name,i)=>this.load.image(keys[i], `/assets/upgrade/icons/${name}.png`));
```
Use the asset URL path convention appropriate for your Devvit/Vite deployment, verify every URL in playtest. Avoid loading source sheets in production; use the trimmed individual PNGs, and audit bundle size. Generated assets are design material; review their visual consistency, rights and any platform review requirements before publishing. No third-party licensing/stock assets are included. Keep existing accessory and background asset paths unless deliberately migrating.
