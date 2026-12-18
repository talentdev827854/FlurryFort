# ❄️ FlurryFort

A Christmas snowball-fight game for Reddit, built with Phaser and Devvit.

Drag your red snowmen into position. They throw snowballs on their own. Blue snowmen march on your Christmas Tree and keep getting reinforcements. Keep the tree standing until the timer runs out to win a crystal for it. Clear all 10 rounds to light up the whole tree.

## Rules

- **Red (you):** 4 snowmen. Tap one to pick it up: the free spots it can go to light up (not on the tree, a teammate, or where a teammate is heading). Tap a spot and it walks there in a straight line; tap it again, or the blue side, to put it down. You can also drag a snowman to move it at once (two fingers can drag two). They can't cross the center line.
- **Rounds:** 10, played in order, each with its own painted scenery. Each round is longer and busier than the last: from 45 s against 3 weaker snowmen to 100 s against up to 14 tougher ones.
- **Crystals:** clearing a round for the first time hangs a crystal on the tree and unlocks the next round. Cleared rounds can be replayed from the menu.
- **Blue (computer):** starts with 3 to 5 snowmen and gets random reinforcements. Blue walks to the tree, fights red snowmen it meets, and throws at the tree once it is inside the dashed ring. A red snowman standing close draws its fire.
- **Combat:** fully automatic. Each snowman throws at the nearest enemy in range (ties go to the weakest). Snowballs fly straight, so a dragged snowman can dodge them, or block one thrown at the tree.
- **Health:** there are no health bars. The hat comes off at 75% health, the scarf at 50% and the mittens at 25%. At zero the snowman falls over.
- **Respawn:** knocked-out snowmen return fully dressed after 3 s on their own side.
- **Christmas Tree:** 5 hearts. Each hit takes one, then the tree is shielded for a moment.
- **Win:** the tree is still standing when the round's timer runs out.
- **Lose:** the tree loses its last heart and falls over. Try the round again; crystals already earned are kept.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Playtest on r/flurryfort_dev with live rebuilds |
| `npm run test:unit` | Run the game-logic tests |
| `npm run test:types` | Type-check |
| `npm run lint` | Lint |
| `npm run deploy` | Check and upload a new version |
| `npm run launch` | Deploy and submit for Reddit review |

## Code layout

```text
src/
├── shared/
│   ├── api.ts                 Client/server API types
│   └── sim/                   All game rules (no Phaser, unit tested)
│       ├── config.ts          ← snowman, tree and combat numbers
│       ├── rounds.ts          ← the 10 rounds: length, crowd size, toughness
│       ├── battle.ts          Create / step / pause a match, win/lose rules
│       ├── territory.ts       Field, territories, spawn zones
│       ├── entities.ts        Snowman factory
│       ├── systems/           ai, combat, projectiles, movement, spawn, respawn
│       └── battle.test.ts     Tests
├── client/
│   ├── game.ts                Phaser entry point
│   ├── splash.*               Feed preview card
│   ├── game/                  Scenes, battlefield, scenery, snowman and tree views, drag input
│   ├── ui/                    HUD, callouts, pause menu, results, buttons
│   └── audio/sfx.ts           Synthesized sound effects
└── server/
    ├── routes/api.ts          GET /api/init, POST /api/result
    └── core/playerService.ts  Redis: player records, crystals and leaderboard
flurryfort-christmas-final/    Original art (see its README.md)
tools/pack_assets.py           Turns the original art into public/assets/
public/assets/                 Art the game loads (generated, don't edit)
```

The battle runs entirely in the browser. The server stores each player's crystals and record, and a per-subreddit leaderboard of the brightest trees (most crystals). A crystal is only awarded for winning the next uncleared round. The server rejects impossible results, but it can't prove a score is genuine. The browser also keeps a copy of the crystals, so logged-out players keep their progress on that device.

## Art

Edit or replace images in `flurryfort-christmas-final/`, then run `python tools/pack_assets.py` (needs `pip install pillow`). It rewrites everything in `public/assets/`; if `npm run dev` is running, save any source file afterwards so it picks up the new art. Don't copy the originals there yourself: the script removes painted shadows and haze, matches body sizes, and packs each team into one sheet.

Walking and winding up a throw are drawn for every outfit stage (hat off, scarf off, mittens off) on one 4 × 2 sheet per team in `characters/{red,blue}/poses/`, so hurt snowmen keep the clothes they have left while they move and throw. The script recolors the pack's crystal tree into a green Christmas tree. Each round's background is listed, in round order, in `src/client/game/theme.ts`; where its crystal hangs is in `src/client/game/entities/TreeCrystals.ts`.

## Balancing

Snowman stats and tree strength are in [`src/shared/sim/config.ts`](src/shared/sim/config.ts). Each round's length, reinforcement rate, crowd size and blue toughness are in [`src/shared/sim/rounds.ts`](src/shared/sim/rounds.ts). Run `npm run test:unit` afterwards; a test checks that no round is easier than the one before.

Blue toughness has breakpoints: a red snowball does 25 damage, so blue snowmen scaled above 1.0 need 5 hits instead of 4. That makes a much bigger jump than the number suggests.
