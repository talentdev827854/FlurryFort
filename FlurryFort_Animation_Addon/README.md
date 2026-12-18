# FlurryFort — additional enemy animation and effect add-on

This is the missing artwork add-on for the previous upgrade kit. Copy the `public/assets/upgrade/` subfolders into your existing game's assets, and integrate the reference TypeScript animation map. Do not overwrite your original red/blue soldier assets or your app configuration.

- **Three blue enemy roles:** guardian, runner and giant boss.
- **For each role:** 4 living damage states × 5 pose frames (idle, walk A, walk B, windup, release), with a separate knockout PNG. The normalized 5-column × 4-row atlas uses 256×256 cells; individual PNGs are also included.
- **Eight effects:** snowball, small impact, burst impact, dizzy stars, respawn puff, shield, victory sparkle, speed trail.
- Source art PNGs for reference; no SVG and no audio.
- `docs/INTEGRATION.md` explains Phaser usage, state machine, timing, tween effects and QA. `src/upgrade/animation-map.ts` provides frame indices and effect names.

The two walking poses are a short pose loop; they are not a full 8-frame hand-animated cycle. Idle breathing, hit recoil, accessory toss, defeat fade and effects require in-engine tweens. Generated artwork can vary between poses (guardian shield shifts sides on windup, fallen sprites are concept art, and small variations in foot position/face occur). Use the separate frame PNGs to correct visual issues before you enable the new class in production. New enemy classes are blue only, existing red fighters can use the effects. Full red class variants are not included. The generated files were checked for size/transparency and the frame map was validated, but the actual Phaser/Devvit project has not been provided or tested.
