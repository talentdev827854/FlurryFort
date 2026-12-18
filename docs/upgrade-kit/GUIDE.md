# FlurryFort — Christmas gameplay upgrade kit

**Version:** 1.0 · **Target:** the existing `r/flurryfort_dev` Devvit Web + Phaser/TypeScript game · **Date:** December 18, 2026

This is an incremental implementation guide and reference-code/PNG pack, not a replacement for the existing app. Preserve your working game, assets, Devvit configuration, server and saved progress. The recommendations follow the 154-second recording of rounds 8 and 9. I have not received your actual source code, so paths, scene names, event hooks and storage adapters below must be mapped to your project. The supplied standalone rules module has automated tests; the Phaser and Devvit integration examples are illustrative and must be tested in your app.

## 1. Product goal and what stays unchanged

Make the player laugh, understand what is happening at a glance, feel clever for positioning defenders, and want to return tomorrow. The player leads four red snowmen; four blue AI snowmen start each round, then randomized reinforcements arrive. Red units cannot cross the center line, blue units can; combat and snowball power are automatic, and only movement is directly controlled. Do not introduce character HP bars. A red team's Christmas Crystal Tree has five tree hearts, and the campaign completes after ten crystals. Retain your isometric/2.5D scenic snowy arena, existing artwork and red/blue identity. Keep the game family-friendly and touch-friendly; no real combat weapons.

### Observed pain points

| Recording | Observation | Required improvement |
|---|---|---|
| 00:14, 02:08 | Full grid of destination markers appears during selection | Replace with a local destination preview, selected ring, optional subtle range |
| 00:42, 00:55, 02:08 | Blue units bunch together at center/tree | Separation steering, attack slots, spawn cap, distinct lanes |
| 00:57–00:59 | Round 8 clears with 1 of 5 tree hearts and 30 defeats | Celebrate a close win and show the newly collected crystal visibly |
| 01:01 | Blank blue frame during round change | Preload next background and transition without clearing the scene prematurely |
| 01:03–01:05 | Round 9 begins from 1:35 with a 3-second countdown | Shorten and diversify campaign pacing; preserve readable countdown |
| 02:29–02:32 | Round 9 loses with 10 seconds left, 29 defeated and 8 crystals | Communicate approaching danger, allow a fair retry, show helpful feedback |
| 00:59, 02:31 | Leaderboard still displays a loading status in sampled results | Results must appear immediately; load leaderboard asynchronously with retry and timeout |

The recording included an audio track, but this review is based on visual frames; audio improvements are proposals rather than verified defects.

## 2. Prioritized roadmap

### P0 — improve the existing game first (1–2 focused days)
1. Fix enemy collision/overlap and make the tree attack cap fair.
2. Separate action state from damage state; animate every surviving outfit consistently.
3. Improve selection: drag or tap-to-move, no persistent full-field grid, clip red movement to red territory.
4. Slow/compress timing thoughtfully, telegraph all spawns, cap effects and show tree warnings.
5. Improve round clear, defeat, respawn and transitions; load leaderboard non-blockingly.
6. Test on mobile and desktop, including slower hardware and background/resume.

### P1 — add replay value (2–4 focused days)
- Introduce two blue variants first (runner + guardian), then bigger enemies/boss.
- Christmas mystery gifts and a single choice of optional next-round reward; no manual attacks.
- Distinct round modifiers and boss telegraphs.
- Original funny sound effects, accessible mute/reduced-motion options.
- Persistent campaign checkpoint and stats; daily fixed seed, personal best and legitimate shareable result.

### P2 — after holiday launch
- More skins, difficulty settings, rotating daily modifiers, more balanced role variants, stronger server-verifiable leaderboard, seasonal events beyond Christmas. Avoid multiplayer/networking until the solo experience is stable. Review dates are not guaranteed; publish stable versions, not an unfinished mega-update.

## 3. Setup: safest way to integrate

1. Back up your working project, commit all current work, then make a branch:
   ```cmd
   cd /d "D:\Reddit Game\flurryfort"
   git status
   git checkout -b upgrade/christmas-polish
   npm install
   ```
   Use your own real project path. If PowerShell blocks npm scripts, use Command Prompt or `npm.cmd` / `npx.cmd` rather than changing system-wide script policy.
2. Extract this ZIP elsewhere, copy `src/upgrade/game-rules.ts` **into** your existing client/shared source tree and copy `public/assets/upgrade/` into the static asset directory your Phaser build actually serves. Do not overwrite `package.json`, `devvit.json`, game scenes, existing character textures or server.
3. Use `docs/ASSETS.md` to map paths. For Vite with `public/`, the usual served prefix is `/assets/upgrade/`; Devvit deployment may require relative URLs or importing via bundler according to your template. Verify with a playtest (no 404s).
4. Run reference tests from the extracted kit (Node 24, or Node 22.18+ with built-in type stripping):
   ```cmd
   node --test tests/game-rules.test.ts
   ```
   With other Node versions, use your project's TypeScript/Vitest runner or transpile first. No external dependency is required for the supplied pure module tests. These tests do not test your game build.
5. Inspect your existing Phaser version and Devvit packages in `package.json`. Use its existing build/test scripts; don't blindly change to a newer major Phaser or Devvit version.

Suggested (adapt, do not replace):
```text
flurryfort/
  public/assets/                   # Existing assets remain here
    characters/red/                # Existing character states/actions
    characters/blue/
    trees/
    backgrounds/
    upgrade/icons/                 # New PNGs in this kit
    upgrade/enemies/               # Concept sprites, not full animation sets
    upgrade/sheets/
  src/
    client/                        # Whatever your actual entrypoint is
      scenes/                      # Existing menu, battle, results scenes
      systems/                     # Input, movement, combat, FX, audio, rounds
    upgrade/game-rules.ts          # Reusable rules (adjust path)
    server/                        # Authenticated Devvit endpoints/Redis adapter
  devvit.json
  package.json
```

## 4. Gameplay loop and state ownership

`MENU → COUNTDOWN → PLAYING → ROUND_CLEAR → CHOOSE_GIFT → COUNTDOWN(next)`. Alternative: `PLAYING → DEFEAT → RETRY_ROUND / MENU`; final win `PLAYING → CAMPAIGN_CLEAR`. `PAUSED` overlays playing; resume to same state. Maintain a single phase owner (`RoundController`). Separate simulation time (`simTime`, stops while paused) from real time and visual FX. Use exactly one game loop; never set up duplicate spawn or attack timers when restarting scenes.

Keep `Unit{id, team, role, hp, action, x,y, destination, targetId, nextAttackAt, actionEndsAt, generation, alive}` plus `Projectile{id, ownerId, team, targetId, velocity, radius, ttl}` and `Tree{hp, shield,lastHitMs}`. `Unit.hp` is authoritative inside simulation, not an image. All damage events reduce one accessory stage. Maintain `RoundState{round, remainingMs, blueDefeated, totalKills, crystals, phase, reward, seed, nextSpawnAt}`. Start each round with 4 full-HP red and 4 blues; reset tree to 5 hearts per round, like the recording. A clear awards exactly one crystal. Defeat preserves already cleared rounds; retry only the failed round, no extra crystal. Store checkpoints only after server-accepted round transitions.

Use fixed timestep 60 Hz for movement and combat; clamp frame delta to 100 ms and run a maximum 6 fixed updates per frame, drop excess rather than fast-forward. Use visibility/pause events to freeze the timer and reset accumulator. Client-side local gameplay is responsive; ranked daily runs must be validated server-side (section 12). On cleanup cancel timers/tweens, input listeners, sounds, pending network work and pooled sprites. Do not advance while overlay or tab pause is active.

## 5. Damage, outfit, actions and visual comedy

| HP | Outfit directory (proposed) | On hit |
|---:|---|---|
| 4 | `full` | Hat flies off |
| 3 | `hat_off` | Scarf unravels/floats away |
| 2 | `scarf_off` | Mittens pop outward |
| 1 | `gloves_off` | Fall over; no hat, scarf, gloves |
| 0 | `fallen` | Snow puff; remove from targeting; optional respawn |

For each of the 4 standing states, map idle, walk, windup, throw, hit. Use the exact same outfit when action changes, even after a hit during throw. For existing `attack.png`, map windup and throw to it until you have separate frames. Use original images from your previous asset packs; this kit does not include a complete new outfit/action set. Red respawns after 2.4 seconds in a safe red spawn spot (in your current rules); blue defeats are removed and replaced only through the wave director. On respawn restore HP and accessories, use a short invulnerability flash (~0.6s) so spawn is fair.

### Update sprite texture from both axes
```ts
import { outfit, hitUnit } from '../upgrade/game-rules';
// Adapt u/sprite references to your Phaser scene.
function syncUnitTexture(u, sprite, action, scene) {
  const k = u.hp <= 0 ? `${u.team}:fallen:fall` : `${u.team}:${outfit(u.hp)}:${action}`;
  const fallback = u.hp <= 0 ? `${u.team}:fallen:fall` : `${u.team}:${outfit(u.hp)}:idle`;
  const chosen = scene.textures.exists(k) ? k : fallback;
  if (scene.textures.exists(chosen) && sprite.texture.key !== chosen) sprite.setTexture(chosen);
  // Never fall back to healthy art for damaged units. Log missing outfit art at preload.
  sprite.setDepth(Math.round(u.y));
}
```
For animated sheets use `sprite.play(key, true)` rather than resetting frames every update; this example uses single-pose textures. All art should share an equal frame size and foot/ground anchor; `setOrigin(0.5, 1)` with a padded image (or define pivot metadata). Keep body hitbox stable across all textures. Never scale hitbox based on hat/coat size.

### Timing budget (starting values)
- Idle: subtle breathing 1.2–1.8 seconds, scaleY 0.98–1.02, stagger units.
- Walk: four to six frames at 8–10 fps; if only one pose, use a 2–3 px hop and mild lean; shadow remains on ground.
- Attack: 220 ms windup, release projectile *once* at release frame, 140–220 ms recovery; interval ~1.3s for soldier. Never release twice from tween callbacks.
- Hit: 180 ms brief recoil, 6 px displacement visually only, snow puff; accessory launched 300–500 ms arc + spin then fade. Play on both teams. Hit cancels unreleased windup; projectile already released remains valid unless round ends. Use generation token to ignore stale scheduled callbacks.
- Final hit: 560 ms fall animation; immediately set alive=false, disable input/collisions/targeting; don't leave KO corpse in attack targeting. Fade corpse after 450–700 ms; red reappears from snow puff after respawn.
- Text reactions: select one at most per hit (BONK!, PLOP!, BRRR!, OOPS!); show 450–650 ms, tiny bounce, high contrast; limit to 3–5 visible labels; never cover tree hearts or control buttons.

### Accessory particle recipe (Phaser example)
```ts
// Existing team accessories indexed by `${team}:hat`, etc.
const icon = scene.add.image(unit.x, unit.y - 20, accessoryKey).setDepth(2000);
scene.tweens.add({targets:icon,x:unit.x+18,y:unit.y-32,angle:150, duration:250,
  onComplete:()=>scene.tweens.add({targets:icon,y:unit.y+8,alpha:0,duration:300,
    onComplete:()=>icon.destroy()})});
```
Use pool/cap for intense waves; verify that any scene teardown invalidates callbacks. Do not use the supplied red hat icon for blue; use your existing blue accessory or generate matching art.

## 6. Movement and combat readability

### Destination input
- Red units only. Pointer down on friendly sprite: select and show ring under feet; show a thin range outline on demand, not full movement grid. Expand hit area to at least ~44 CSS pixels where feasible without overlapping neighbor taps. During drag, show a translucent destination marker and path, don't move unit instantly; on release convert screen pointer to world coordinates and set destination. Tap-to-select, then tap-to-move is mobile alternative. Tap empty area outside valid territory: clamp or reject with a brief boundary flash. No drag input during countdown/paused/results; accept repositioning before countdown only if existing round rules support it.
- Use logical viewport (e.g. 640×520; scale FIT), camera world coordinates and safe area. Clamp red destination to right side including character radius; blue can cross. Account for tree footprint, already occupied area and arena bounds. When snapping to legal point, do not teleport into occupied location. Prefer small offset or nearest free candidate.
- Maintain keyboard arrow/WASD optional accessibility (selected red only), not a requirement for combat. Test pointer-cancel, tapping after drag, selection cancellation, and release outside canvas.

```ts
// illustrative Phaser 3 event handler, call this once in scene create:
scene.input.on('pointerup', (pointer) => {
  if (phase !== 'playing' || !selectedUnit?.alive || selectedUnit.team !== 'red') return;
  // Gate this callback with your selection-vs-gesture state so the initial selection does not also move.
  if (!isValidMoveGesture) return;
  const point = scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
  selectedUnit.destination = clampDestination(point, 'red', arenaBounds);
});
```

### Separation and tree attack slots
1. For each living unit calculate movement toward destination/target; add small separation correction from nearby units (`separation` in reference module). Blend e.g. 0.75 desired direction + 0.25 separation, normalize. Apply class move speed * dt; clamp and resolve tree obstacle. Do not shove player-controlled unit across midline; apply the clamp after correction too. For >30 units use spatial buckets instead of pairwise search; at current cap pairwise is fine.
2. Give blue attackers three approach lanes (upper/mid/lower) chosen at spawn and steer toward offset points near tree. Do not force everyone to same x/y. Midline crossing should be smooth. Each enemy reserves a non-overlapping slot in tree perimeter; release when it dies or switches target. At most 3 tree attackers at once, others attack red defenders or queue outside zone. A tree-directed projectile must come from a reserving attacker; validate actual collision. Apply global tree damage cooldown 1.1s to prevent many simultaneous hits draining all hearts in one frame. Telegraph red danger ring and reserve no damage during shield/invulnerability.
3. Prefer defenders in range and Line of Sight; if out of range walk toward lane or tree slot. Red fighters auto-target nearest blue within range (optional priority: enemy threatening tree); remain at player-set position otherwise. Use target hysteresis (don't swap every frame): keep current target until dead/out of range or a closer target is significantly better. Use face-left/right flip on original directional art (not baked asymmetric text). Depth sort by feet Y.
4. Use swept collision or capped fixed steps to avoid fast snowballs tunneling; projectile arcs are cosmetic, hit logic uses game-space position. Render snowball 8–12 px, subtle icy shadow/trail for 100ms; only show colored rim when necessary. Resolve each projectile at most once and ignore dead/duplicate hits. Limit active projectiles to 48; pool them and FX.

### Wave director (starting balance)
Initial 4 blues, then spawn one at a time at seeded random left-edge locations (with warning marker 900ms before spawn). Enforce per-round alive caps; if cap reached reschedule, do not backlog waves. Let blue spawn farther from current crowd; keep upper/lower lane distribution. Queue at most one planned spawn, no instant burst when cap clears. Do not spawn during pause or once terminal state is reached. In round 9, introduce brief recovery gaps at 1/3 and 2/3 time; after those, telegraph pressure spikes. Adjust after testing rather than adding ever more simultaneous enemies.

## 7. Ten themed rounds and balance

Values in `ROUNDS` are intended as starting values, not proven balance. Total 540 seconds plus transitions. Default soldier 48 logical pixels/sec, 1300ms fire interval, 130 range. Keep four red units initially; start with all soldiers or optional squad choice with fixed powers. Introduce blue runner and guardian first; class visuals are in the kit, but require matching damage/walk/throw art before enabling them in production. Giants can use 4 HP for initial launch to preserve damage logic; later add special armor (not extra hidden HP). Never use a larger enemy's concept pose as its complete animation set.

| Round | Theme | Seconds | Spawn ms | Alive cap | Modifier |
|---:|---|---:|---:|---:|---|
| 1 | First Snow | 30 | 7000 | 6 | Training, auto attacks |
| 2 | Frost Attack | 35 | 6000 | 7 | Introduce 1 in 5 runners |
| 3 | Christmas Gifts | 40 | 5200 | 8 | One gift event |
| 4 | Frozen Lake | 45 | 4800 | 8 | Ice zone movement ×1.15, careful steering |
| 5 | Snow Giant | 50 | 4500 | 9 | Mid-round mini-boss, clear warning |
| 6 | Blizzard | 55 | 4200 | 10 | 5s snowstorm slows movement ×0.8, no hidden units |
| 7 | Crystal Guardians | 60 | 3900 | 11 | Blue guardians in selected waves |
| 8 | Midnight Battle | 65 | 3600 | 12 | Upper/lower flank lanes; no spawn behind defenders |
| 9 | Last Stand | 70 | 3300 | 13 | Two short pressure spikes, tree danger warning |
| 10 | Christmas Miracle | 90 | 3000 | 14 | Final boss at 60% elapsed and finale |

- Runner: speed 74, interval 1100, range 95; guardian: speed 34, interval 1650, range 105; wizard (optional later): speed 42, interval 1800, range 155, slow target by 25% for 800ms with non-stacking refresh; giant: speed 25, interval 2200, range 145. All damage still one accessory per valid hit; class strengths are range, cadence, speed, or special behavior. Ensure visual scale doesn't change hit stage readability.
- Round 5 mini-boss uses normal timer clear (defeat boss is optional bonus). Round 10 requires timer survival **and** final boss defeated; stop normal reinforcements at 0 time and continue boss-only fight with a visible 'Defeat the giant!' label, capped at a 15-second overtime; if still alive after overtime, defeat. This overtime policy must be implemented by RoundController; `outcome()` only expresses the timer/boss gate, not overtime.
- Prefer small bursts of pressure and breathing space to simply raising speed. Track median completion, fail reason, tree hearts, and time per round; tune each round after 10–20 human playtests. New users should understand movement in 3–5 seconds; early rounds should be winnable, late rounds tense but not arbitrary.

## 8. Gifts, rewards and effects

**Between rounds** select one reward (or skip). No forced sharing or ads. Reward applies to next round only. With default full HP reset every round, `Warm Winter` would be meaningless: make it a **one-time auto-refill** of the first knocked-out/critically injured red fighter during that next round; trigger once when red reaches 1 HP, restore to 4 and re-equip accessories, with a visible warm glow. `rewardEffects.restoreDefenders` signals that armed one-shot; state must track consumed. Frost Power: attack frequency +15%, interval divided by 1.15. Crystal Shield: absorb one tree hit. Prevent duplicate claims via a round/reward ID; do not stack. For MVP, make rewards deterministic and optionally turn off on daily ranked mode or ensure identical seeds and scoring for all.

**During rounds** one mystery gift on round 3 spawns in a legal red area, indicated by glowing gift. Collect it automatically when a friendly defender enters radius (no manual power control). Select one of harmless effects from seed: 3s move speed boost, 3s slower blues, or one-time shield. For fairness in daily mode record event seed and collection. Never reward clicks, votes, invites, or fake engagement. Use shield and rare bonus for close calls but avoid guaranteed wins.

**Tree damage** only valid impacts: 5,4,3,2,1,0 hearts, color change and visible cracks/dim lights; add soft orange pulse at 2 hearts and urgent red pulse at 1 heart. No excessive shake; indicate remaining hearts in the HUD. Avoid re-triggering repetitive warning every frame. With global cooldown, three enemies cannot take multiple hearts at once. If tree HP reaches 0, defeat takes priority even if timer reaches zero same update. At clear, stop spawning/combat, freeze sim, show crystal flying from defeated wave toward tree (600ms), add ornament, warm sparkle (400ms), red units hop and cheer (700ms). Honor reduced motion by replacing motion with a short dissolve.

## 9. UI: a polished, readable game (no SVG)

### Start screen
Use the existing upgraded logo, mountain panorama and two snowman visuals. Keep UI text dynamic (username from authenticated server context, not baked into PNG; generic greeting if unavailable). One clear CTA `Defend the tree`. Show concise 1-line tutorial: 'Drag a red snowman. They throw automatically. Protect the tree.' If campaign resume exists, offer primary `Continue round X` with optional new run confirmation. Avoid advertising or overlays before first action.

### HUD and arena
Left: defeated count for current round; center: round X/10 + remaining time; right: tree hearts & pause/sound; optional small crystal progress under timer. Reserve playfield; no constant grid or per-unit HP bars; distinguish teams with coat + outline/marker shape if color vision deficiency. Larger mobile tap targets, no UI scroll, keep text readable at 320px width. Do not add icons without clear meaning. Use loaded PNGs for icons, characters and particles, Phaser Graphics for dynamic rings/lines (not SVG files), DOM/Phaser text live. Use anchored layers for background, arena, characters, particles, HUD, modal. Border and background should not steal attention from combat silhouettes.

### Round clear
Make it a moment, not a blocking pipeline. Freeze actors, show 'ROUND X CLEAR!' and crystal count X/10; animate earned crystal onto tree, show defeated count, tree hearts, next round theme, choose optional gift and `Next round`. Render stats immediately, then leaderboard asynchronously; after ~3s show `Leaderboard unavailable · Retry` without gating next. Do not flash empty screen: preload next background, fade current/next layers over 250–350ms, then 3-2-1 and ready. Save clear result idempotently and handle server failure separately (allow continue local/unranked, retry sync).

### Defeat
Show `So close!` if <15s left, cause 'Crystal Tree knocked over'; X/10 crystals collected, personal best, defeated count, hold-out time, one helpful hint (e.g. 'Keep one defender near the tree'). `Retry round` primary, `Menu` secondary. No fake leaderboard positions, no punitive reset of already earned crystals. Use funny wobble + collapse and sad snowmen, not harsh red flash.

### Campaign victory
Tree fully lights up (ten ornaments), snow warriors cheer, warm bells, compact result summary, `Play daily challenge`, `Replay`, `Share result` (explicit player action). Make shareable text naturally include subreddit or actual game post link, not a request to vote.

## 10. Audio, accessibility and performance

Use original/freely licensed SFX: snowball whoosh, muffled bonk, hat pop, shiver, snow puff, crystal chime, round bells, low tree crack. Audio starts after an explicit user gesture; persist mute preference as appropriate, mix short effects with volume cap, randomize pitch ±5% and limit duplicates to ~3/s. No copyrighted Christmas recording unless licensed; public-domain compositions may have copyrighted recordings. Create or commission original music, or verify exact file's license before use. No audio packaged here.

Add reduced motion toggle (or respect system preference), avoid rapidly flashing effects, provide visual cues for every sound. Use accessible button labels, contrast, responsive layout, and opt-in music volume. Keep PNG assets trimmed/padded correctly; 64–128px display sizes don't need full 1448px sprites. Preload required textures; defer optional boss pack between rounds. Bundle assets locally; avoid fetching external images at runtime. Pool projectiles, FX, accessory particles, don't create per-frame DOM or network requests. Low-quality option disables background snow and extra trails. Aim 60fps on desktop, playable >=30fps on typical mobile; measure real devices rather than assume. Devvit inline webview cannot rely on scrolling. Keep loading and error fallback visible and playable.

## 11. Phaser integration order (one concrete path)

1. `PreloadScene`: load `icons/<name>.png` once via `scene.load.image('reward:gift', '/assets/upgrade/icons/gift.png')` and existing team textures. Generate manifest of all outfit/action keys. Fail missing mandatory alive-state art in dev; optional action fallback to same outfit idle. Preload next round background before transition. See ASSETS guide.
2. `BattleScene.create`: instantiate RoundController, create four red/blue units, tree, HUD, reusable selection graphics, pooled projectiles/FX; bind input once. Set phase countdown. Use scripted unit/round IDs and seeded spawn director. Keep all logical coordinates in one system.
3. `update(time,delta)`: advance fixed step while playing; resolve commands -> movement -> target reservation & cooldown -> windup/throw -> projectile movement/collision -> tree/KO updates -> spawn -> phase result. Apply visual events to sprite layer, no game physics in cosmetic tweens. Resolve damage before terminal outcome check. While paused, only UI transitions run.
4. `onUnitHit`: use `hitUnit`; emit accessory-specific FX and sync outfit texture. On KO release reserved slot, cancel pending attack/selection, increment blue kill count once and schedule red respawn in sim clock. Keep generation token. Ignore duplicate collision IDs.
5. `onTreeHit`: use `hitTree`; update hearts only if result changes; change tree texture by remaining HP/visual stage. At 0 end round and ignore subsequent events. `outcome` decides normal clear; add boss overtime policy.
6. `onRoundEnd`: once, freeze all gameplay and save unique round result; show overlay immediately; leaderboard fetch async with abort/timeouts; on Next start next round only once. Clean up previous scene after next visuals ready. Preserve current campaign crystals in server checkpoint. If a fatal network failure, clearly label results local/unranked and retry rather than fabricate saved score.
7. Add runners/guardians only after baseline tests; integrate rewards as modifiers, then special events. Use feature flags like `polishFx`, `directorV2`, `classesV1`, `giftsV1`, `dailyV1` to roll back changes independently. Start with P0 and disable unfinished P1 features.

## 12. Daily challenges, leaderboard and persistence (Devvit Web)

A daily mode is a short, separate 45–75s challenge designed for repeat visits. Use a versioned fixed seed (`UTC yyyy-mm-dd:rules-v1`) and a deterministic event schedule. Everyone gets same rules/spawns, no randomized unfair boosts; players can choose positions. Create daily challenge on demand or scheduled if needed; don't auto-post repetitive content excessively. Use official Devvit Redis server capability, no external DB needed. Persist Reddit identity from server-side trusted context, not a username/id sent by client. Never expose credentials in the browser.

Proposed endpoint contract (adapt Hono/Devvit template; examples are design, not runnable server code):
- `GET /api/init` → authenticated player display name, current campaign checkpoint, daily seed/version, settings.
- `POST /api/runs/start` → mode, server-issued run ID, immutable rules version, seed, initial state, expiry and server time. Derive user identity server-side; reject invalid modes.
- `POST /api/runs/finish` → run ID and bounded input log (position intents with tick, selected unit ID, reward choice); server replays deterministic simulation or verifies snapshots/events with authoritative simulation before accepting ranked score. Don't trust claimed client HP/kills/timer. Validate ownership, expiry, input lengths/order, allowed positions, timing and score bounds. Reject impossible or incomplete runs; rate limit. Store result idempotently using atomic operations; concurrent duplicate finishes cannot award two crystals. For unranked prototype allow local result clearly labeled unverified. Only use server-verified stats for competitive rank.
- `GET /api/leaderboard?mode=daily&date=YYYY-MM-DD` → server-derived date/rules version, up to 20 entries; return player rank and best where available. Use cached read, no per-frame requests. Use stable ordering/tie-breaker (e.g. score desc then user ID or earlier finish), document policy.
- `POST /api/campaign/checkpoint` → server validates progression and one accepted clear per round. Keep 10 crystals cap. Restore existing checkpoint and retry failed round. Separate daily/endless scores. Keep no unnecessary personal data, use retention and delete/reset policy.

Redis key design (namespace by app and rules version, optionally community):
```
ff:v1:campaign:<userId>          hash: crystal count, current round, best score
ff:v1:daily:<yyyy-mm-dd>:scores  sorted set: member=userId, ranking score
ff:v1:run:<runId>                value/hash: user, state, seed, expiry, completion
ff:v1:daily:<date>:best:<userId>  metadata: time/score/verified result
```
Use sorted set for leaderboard and conditional best-score update (transaction/atomic strategy using SDK-supported methods, checked against installed version). TTL runs (e.g. 24h) and old daily keys (e.g. 30–90d), choose public display of minimal stats. Authentication and server validation are essential; no client hardcoded admin IDs. If version changes mid-run keep same rules version or invalidate gracefully. `seededRandom` is a deterministic game PRNG, NOT a secure token generator. Generate run IDs via approved server crypto/random UUID. Keep whole ranked mode disabled until deterministic validation, retry and concurrency tests pass.

## 13. Real growth and referral / sharing strategy

Goal: attract real players who enjoy Christmas games, not artificial engagement. No mass direct messages, bots, fake accounts, paid votes, forced sharing, misleading referral numbers or incentives contingent on voting/subscribing. Reddit's app funding program has eligibility and qualification rules separate from game usage; this kit makes no payout promises. Track current program rules directly in Reddit Developer/Help resources.

### Launch loop
1. Make `r/flurryfort_dev` public with discovery enabled; pin welcome and playable game posts. Clear description, icon/banner, rules, link to game.
2. Publish a short launch clip showing actual gameplay and close victory, not concept art as a screenshot. Attach welcome art labeled promotional. Post a developer note with 3 interesting features and ask one specific question.
3. In r/Devvit, use Feedback Friday appropriate flair; in r/GamesOnReddit request gameplay feedback with correct flair. Follow current subreddit rules; ask moderators before posting promotional links. Use r/NewMods pinned intro thread, r/newreddits and r/promoteareddit where allowed. Do not repeatedly crosspost same content. Thank and respond to genuine feedback.
4. Share a link with people who ask or have opted in; community invites in Reddit mobile are intended for relevant users and should be used thoughtfully. No mass invite / email spam. No unsolicited messages to random people.
5. Add `Share result` button to victory/loss screens, always optional. Copy text with legitimate counts and your actual game post permalink. User chooses where to paste; do not auto-post comments or manipulate votes. Optional 'Can you beat my score?' prompt, not 'join/vote for reward.' Use approved Devvit web APIs only, and if using user action permissions, review current rules and secure explicit consent.
6. Daily challenge encourages return organically. Weekly post summarizes top verified scores, new features and player feedback; moderator-approved, no auto spam. Invite ideas; close feedback loop with release notes. A seasonal 'Christmas tree fully lit' achievement is cosmetic and earned by play, never by invitations.
7. If referral attribution useful, use a simple optional campaign/source code attached to allowed links or ask 'How did you hear about us?' after play. Do not collect emails/fingerprints or track Reddit users across communities without need. Measure referrals at aggregate level, no individual reward for bringing votes/joins. Verify Devvit policy for query parameters before adding external link or tracking. For MVP just share actual permalink with no tracking.

### Metrics and experiments
Define play-starts per unique user, first-round clear, campaign clear, median session time, D1/D7 return, daily attempts, share action, tree defeat reasons, crash rate, time-to-first-action. Use platform-provided engagement metrics where available; do not equate app metrics to qualified engagement payouts. Record aggregated minimal events (not raw private inputs except necessary ranked logs). A/B test one change at a time: tutorial copy, first-round duration or reward timing. No dark patterns; no forced streaks. Start with 10–20 real playtesters, then grow gradually through allowed sharing. Goals: most testers understand control within 5 seconds; no overlap at caps; no blank transition; most clear round 1; no leaderboard blocker; fewer accidental red boundary taps. Compare D1 only after enough organic cohort data; don't make up adoption targets.

## 14. Implementation schedule and release gates

| Phase | Deliverable | Gate |
|---|---|---|
| Day 1 | Selection, separation, roles/fixed loop, no overlapping tree slots | Four red units remain controllable; 14-blue stress passes |
| Day 2 | Damage/action reactions, polish FX, result & transitions | Each 4 HP stages works, no missing PNG, round transitions smooth |
| Day 3 | Gifts and round theme configuration, tree warnings | Reward applies once, no duplicate crystals, round 9 fair |
| Day 4 | Daily mode, verified score/checkpoint, leaderboard fallback | Server rejects forged/duplicate results, desktop/mobile tested |
| Day 5 | Playtest, fixes, publish | No high-severity issues, approved build, playable highlighted post |

Schedule is an estimate; prioritize P0 before a holiday review window. Do not ship unfinished server-verified ranking or missing action states just to hit a date. Test in a separate small test subreddit. In your actual project open Command Prompt, `npm install`, then existing template playtest command or `npx devvit playtest <your_test_subreddit>`. Run prescribed build/test script(s). Ensure existing root `README.md` describes app and operational instructions for review; this upgrade guide is supplementary, not a substitute for the app's final README. Once stable run `npx devvit publish` from your project or existing `npm run launch` (check scripts), check developer portal Review Status, install approved version using `npx devvit install r/flurryfort_dev` and create/update your playable custom post via its configured moderator menu. Default unlisted game is suitable for your own community. `--public` only if you truly want others installing it. Do not assume review is instantaneous; holiday pauses may apply. See official resources below.

## 15. Main resources and next steps

- `docs/ASSETS.md`: new PNG manifest, paths, adaptation, concept sprite limitations.
- `docs/QA_CHECKLIST.md`: end-to-end test plan with acceptance criteria.
- `docs/REFERENCES.md`: verified official documentation, reference resources and growth rules.
- `src/upgrade/game-rules.ts`: tested framework-independent rule examples.
- `tests/game-rules.test.ts`: eleven automated rule tests.
- `public/assets/upgrade/`: original generated new icons and blue enemy concept sprites. Existing complete backdrop/character animations deliberately remain in your game; this ZIP does not replace them or include audio.

**Start now:** Copy the rules and icons into your branch, implement P0 input/separation/damage and round-close flow, test with the 9th-round crowd scenario, then add new content one feature at a time. If you provide your actual project, these adapters can be mapped to the real scene files and tested in the app.
