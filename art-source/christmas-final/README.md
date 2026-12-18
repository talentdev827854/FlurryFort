# FlurryFort — Merry Christmas Edition (Updated Art Pack)

**Crystal Tree Defense · Phaser 3 · TypeScript · Reddit Devvit**

This is the updated complete art and implementation-reference package for FlurryFort. It uses the detailed chibi snowman design from the latest approved reference: round snow bodies, expressive faces, carrot noses, red/blue winter coats, knit hats, scarves, mittens and soft snow shadows.

The Red Team protects a magical Crystal Christmas Tree. The Blue Team attacks it in waves. The player repositions Red defenders; all combat is automatic.

> This ZIP is an asset and reference-code package. It is not a replacement for your existing Devvit starter project. Keep your existing `package.json`, `devvit.json`, Reddit entry points and project configuration.

---

## 1. Final game rules

| Feature | Final behavior |
|---|---|
| Red team | Human-controlled defenders |
| Blue team | Computer-controlled attackers |
| Starting teams | 4 Red vs. 4 Blue |
| Red control | Drag with mouse; touch-drag on mobile |
| Red movement | Free repositioning inside the Red half; cannot cross the center line |
| Blue movement | Autonomous; can cross the center line and invade Red territory |
| Combat | Automatic targeting and automatic snowball throwing |
| Reinforcements | Random Blue-only spawns |
| Main objective | Protect the Crystal Christmas Tree on the Red side |
| Victory | Timer reaches zero while the tree remains alive |
| Defeat | Crystal Tree reaches zero integrity |
| Unit knockout | Snowman plays a fall-over pose, disappears in a snow puff, then respawns |

The Crystal Tree is the main objective. The snow castle is no longer the objective; snow fences, gifts, lanterns and snow piles are optional scenery.

## 2. Character health is communicated by clothing — no individual health bars

Keep numeric HP internally for combat calculations, but **never display a floating health bar above a snowman**. Use the character artwork to communicate damage:

| Internal HP | Character appearance | Hit reaction |
|---|---|---|
| 76–100% | Hat + scarf + mittens + clean coat | Normal idle / walk / throw |
| 51–75% | Hat removed; scarf and mittens remain | Hat pops off; surprised face |
| 26–50% | Hat and scarf removed; mittens remain | Scarf flies away; worried face |
| 1–25% | Hat, scarf and mittens removed; coat is visibly scuffed | Mittens fly off; critical wobble |
| 0% | **Final fall-over pose**; no hat, scarf or mittens | Falls onto the snow, then snow puff and respawn |

The final knockout pose is a separate asset (`fall_over.png`). It is not the same as the critical-health standing pose. The fallen character has **no hat, no scarf and no mittens**; only the damaged winter coat remains.

Do not change clothing on every small damage tick. Swap the health-stage image only when HP crosses a threshold. This avoids flicker and makes damage easy to read during fast combat.

## 3. Crystal Tree objective states

The Crystal Tree has five internal integrity points. Its condition is communicated through the tree artwork and five small crystal pips in the HUD, not a large health bar.

- 5–4 integrity: `tree_healthy.png` — bright cyan crystal tree, strong glow.
- 3 integrity: `tree_damaged.png` — cracks appear and glow softens.
- 2–1 integrity: `tree_critical.png` — magenta warning glow, larger cracks and crystal chips.
- 0 integrity: `tree_destroyed.png` — shattered crystal remains; defeat screen appears.

Blue AI advances toward the tree. If a Red defender blocks or attacks a Blue unit, it can engage that defender first; otherwise it continues toward the tree and attacks when in range.

## 4. UI direction — funny, smooth and readable

The match is fast, so the HUD should stay compact and never cover the active battle area.

### Top HUD

- Left: `BLUE DEFEATED` counter with snowflake/knockout icon.
- Center: large countdown timer and thin progress line.
- Right: `CRYSTAL TREE` with five crystal pips, pause and sound controls.
- No individual snowman HP bars.

### Short playful callouts

Use sparingly, for 500–900 ms:

- `PLOP!` — snowball hit.
- `BONK!` — heavy hit or knockout.
- `Brrr!` — critical outfit stage.
- `WAVE INCOMING!` — Blue reinforcements spawn.
- `NICE SAVE!` — Red defender interrupts a tree attack.
- `THE TREE IS IN DANGER!` — tree reaches two integrity points.

Avoid showing a toast for every projectile. The screen should remain easy to read.

### Smoothness targets

- Aim for 60 FPS on desktop and capable mobile devices.
- Use object pools for snowballs and repeated particles.
- Update AI target selection every 150–220 ms, not every rendered frame.
- Keep the background static for the MVP; add only a small number of slow snow particles later.
- Use short hit reactions (80–140 ms), accessory pop-offs (250–450 ms), snowball travel (160–300 ms), and UI toasts (500–900 ms).
- Clamp large frame deltas after a browser tab switch.
- Use tweens for feedback, not as the main movement simulation.

## 5. Asset folder structure

```text
flurryfort/
├── README.md
├── QUICK_START.txt
├── ASSET_LICENSE_NOTES.md
├── ASSET_PREVIEW.jpg
├── public/
│   └── assets/
│       ├── backgrounds/                 # 10 snowy mountain scenes
│       ├── characters/
│       │   ├── red/
│       │   │   ├── health/               # 4 clothing stages + fall_over.png
│       │   │   └── poses/                # idle/walk/throw/hit frames + fall_over
│       │   ├── blue/
│       │   │   ├── health/               # 4 clothing stages + fall_over.png
│       │   │   └── poses/                # blue-tinted action frames + fall_over
│       │   └── health-state-map.json
│       ├── accessories/
│       │   ├── red/                      # red hat, scarf, mittens
│       │   ├── blue/                     # blue hat, scarf, mittens
│       │   └── common/                   # coat scuff and ground shadow
│       ├── crystal-tree/                 # healthy, damaged, critical, destroyed
│       ├── effects/                      # snow puff, hit marks, accessory pop-offs, shards
│       ├── projectiles/                  # snowball
│       ├── ui/                            # icons, buttons, panel card
│       ├── props/                         # gifts, lantern, snow fence, snow piles, crystals
│       ├── logo/                          # FlurryFort logo
│       └── sheets/                        # source sheets, sprite strips and previews
└── src/
    └── examples/                          # Phaser/TypeScript integration examples
```

### Important character files

For both `red` and `blue`:

- `health/health_100.png` — full outfit.
- `health/health_60_hat_off.png` — hat removed.
- `health/health_30_hat_scarf_off.png` — hat and scarf removed.
- `health/health_10_gloves_off.png` — hat/scarf/mittens removed, damaged coat.
- `health/fall_over.png` — final knockout pose, lying down, no hat/scarf/mittens.
- `poses/idle.png`, `walk.png`, `throw.png`, `hit.png` — convenience first frames.
- `poses/idle_01.png` etc. — four animation frames per action.
- `poses/fall_over.png` — copy of the final knockout pose.

Backward-compatible aliases (`health_60.png`, `health_30.png`, `health_10_scuffed.png`) are also included for the previous example code.

## 6. Install the package

1. Download and extract this ZIP.
2. Open your existing `flurryfort` Devvit project.
3. Copy the package's `public/assets` folder into your project's `public` folder.
4. Merge folders if prompted; do not delete existing files.
5. Copy `src/examples` into your project as a reference, or selectively merge its logic into your existing Phaser scene.
6. Keep your current `package.json`, `devvit.json`, Reddit integration and starter entry points.
7. In Windows PowerShell, run the development command used by your project, usually:

```powershell
npm.cmd run dev
```

If your Devvit template serves static files from a different base path, keep its convention and update the `/assets/...` URLs in the examples.

## 7. Load the assets in Phaser

The updated `src/examples/scenes/BattleScene.example.ts` demonstrates these keys:

```ts
this.load.image("bg", "/assets/backgrounds/bg_01_classic_mountains.png");

for (const team of ["red", "blue"]) {
  this.load.image(`snowman-${team}-health-100`, `/assets/characters/${team}/health/health_100.png`);
  this.load.image(`snowman-${team}-health-60`, `/assets/characters/${team}/health/health_60_hat_off.png`);
  this.load.image(`snowman-${team}-health-30`, `/assets/characters/${team}/health/health_30_hat_scarf_off.png`);
  this.load.image(`snowman-${team}-health-10-scuffed`, `/assets/characters/${team}/health/health_10_gloves_off.png`);
  this.load.image(`snowman-${team}-fall-over`, `/assets/characters/${team}/health/fall_over.png`);
}

this.load.image("tree-healthy", "/assets/crystal-tree/tree_healthy.png");
this.load.image("tree-damaged", "/assets/crystal-tree/tree_damaged.png");
this.load.image("tree-critical", "/assets/crystal-tree/tree_critical.png");
this.load.image("tree-destroyed", "/assets/crystal-tree/tree_destroyed.png");
this.load.image("snowball", "/assets/projectiles/snowball.png");
this.load.image("snow-puff", "/assets/effects/snow_puff.png");
```

## 8. Clothing-health logic

Use HP from 0 to 100 internally. The outfit stage is discrete:

```ts
function outfitStage(hp: number): 0 | 1 | 2 | 3 {
  const pct = Math.max(0, Math.min(100, hp));
  if (pct > 75) return 0; // full outfit
  if (pct > 50) return 1; // hat removed
  if (pct > 25) return 2; // hat and scarf removed
  return 3;               // mittens removed; coat scuffed
}
```

When the stage changes:

1. Swap the body texture to the matching team health image.
2. Play the hat pop-off effect at stage 1.
3. Play the scarf pop-off effect at stage 2.
4. Play the mitten pop-off effect at stage 3.
5. Do not draw a health bar above the snowman.

At zero HP, do not keep the character standing in the critical pose. Switch to `fall_over.png`, which already shows the snowman lying down without the hat, scarf or mittens.

See `src/examples/entities/Snowman.ts` for the updated implementation example.

## 9. Final fall-over and respawn sequence

Recommended sequence:

1. HP reaches zero; mark the unit inactive so it cannot attack or receive further damage.
2. Swap to `snowman-red-fall-over` or `snowman-blue-fall-over`.
3. Keep the fallen pose visible for approximately 600–800 ms; add a tiny bounce or settling motion.
4. Play `snow-puff.png` and fade the unit out.
5. Emit the knockout event and schedule respawn after the configured delay (initial suggestion: 3 seconds).
6. Respawn on the unit's own side, restore HP to 100 and restore the full hat/scarf/mittens outfit.

The fall-over image is the final action before the snow puff and respawn. The fallen character must not wear a hat, scarf or mittens.

## 10. Crystal Tree integrity

Use five integrity points (`treeHp = 5`). On each successful Blue tree attack, subtract one point. Swap the tree image based on remaining integrity and update the five HUD crystal pips. At zero, play the crystal-shatter effect, disable further input and show the defeat screen.

## 11. Player drag controls

- Only Red snowmen respond to pointer/touch selection.
- Show a soft selection ring around the selected Red unit.
- Clamp drag movement to the Red half of the arena; Red cannot cross the center line.
- Blue units ignore player pointer input and use AI movement.
- Keep drag responsive with light smoothing; avoid long easing tweens.
- On release, the Red unit stays at its new position.

See `src/examples/systems/DragController.ts`.

## 12. Automatic combat and Blue AI

Recommended target priorities:

1. Blue units advance toward the Crystal Tree.
2. If a Red defender is in engagement range, Blue can fight that defender first.
3. If no Red defender is in range, Blue continues toward the tree.
4. When within tree attack range, Blue damages the Crystal Tree.
5. Red defenders automatically target nearby Blue attackers and throw snowballs.

Use a projectile pool in production. The simple tween in `CombatSystem.ts` is only a readable starting point.

## 13. Blue-only reinforcements and respawns

- New reinforcements spawn only in the Blue starting area.
- Initial random spawn interval: 6.5–10.5 seconds.
- Suggested maximum living Blue population: 14.
- Avoid spawning on top of another unit, boundary or objective.
- A reinforcement is a new Blue attacker; a respawn restores a previously knocked-out unit. Keep these two systems separate.
- Suggested respawn delay: 3 seconds. Red respawns on the Red side; Blue respawns on the Blue side if Blue respawn is enabled.

## 14. Backgrounds and layering

Ten wide snowy mountain backgrounds are included. Start with `bg_01_classic_mountains.png`. Other options include snowy valley, pine forest, blue mountain field, pink sunset, golden sunrise, frosty pines, twilight mountains, sunrise peaks and misty mountains.

Keep background, territory tints, arena frame, center line, Crystal Tree, characters, projectiles, effects and HUD as separate Phaser objects. This allows background changes without modifying combat logic.

Recommended draw order (back to front): background; subtle snow particles; battlefield surface and zones; arena boundaries; props; Crystal Tree; unit shadows; snowmen; snowballs; hit/accessory effects; floating callouts; HUD.

## 15. Performance and mobile notes

- Use a logical game size such as 960 × 540 and Phaser `FIT` scaling.
- Keep pointer input unified for mouse and touch.
- Use object pooling for snowballs, hit puffs and repeated particles.
- Avoid per-frame texture swaps; update outfits only when crossing an HP threshold.
- Avoid excessive snow particles and long screen shakes.
- Test on a narrow mobile viewport as well as desktop.
- Ensure pause stops timers, AI, projectiles and animations consistently.

## 16. Asset notes

- PNGs are ready for Phaser; SVG source files are included for selected vector props and Crystal Tree states.
- Sprite strips are provided for the cropped action frames; individual frames are also supplied.
- The full source sheets in `public/assets/sheets/` are reference artwork, not necessarily game-ready sprite atlases. Use the individual PNGs or the generated strips in-game.
- Transparent character PNGs are centered on 512 × 512 canvases. Scale them to suit your logical game resolution.
- The ten background images are wide landscape assets; use `setDisplaySize()` or a cover-style crop for your arena.

## 17. Included implementation examples

- `src/examples/entities/Snowman.ts` — clothing-based health and final fall-over action.
- `src/examples/entities/CrystalTree.ts` — tree integrity states.
- `src/examples/systems/DragController.ts` — Red drag controls.
- `src/examples/systems/CombatSystem.ts` — automatic combat starting point.
- `src/examples/systems/BlueSpawnSystem.ts` — random Blue reinforcements.
- `src/examples/systems/RespawnSystem.ts` — respawn flow.
- `src/examples/ui/HUD.ts` — timer, defeated counter and Crystal Tree pips.
- `src/examples/scenes/BattleScene.example.ts` — scene integration example.

These examples are starting points; integrate and test them with the exact Devvit Phaser template version in your project.
