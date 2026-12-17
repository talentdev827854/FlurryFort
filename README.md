# ❄️ FlurryFort

A Christmas snowball-fight game for Reddit, built with Phaser and Devvit.

Drag your red snowmen into position. They throw snowballs on their own. Blue snowmen march on your Crystal Christmas Tree and keep getting reinforcements. Keep the tree standing until the timer runs out.

## Rules

- **Red (you):** 4 snowmen, dragged by mouse or touch (two fingers can drag two snowmen). They can't cross the center line.
- **Blue (computer):** starts with 4 and gets random reinforcements, up to 14 on the field. Blue walks to the tree, fights red snowmen it meets, and throws at the tree once it is inside the dashed ring. A red snowman standing close draws its fire.
- **Combat:** fully automatic. Each snowman throws at the nearest enemy in range (ties go to the weakest). Snowballs fly straight, so a dragged snowman can dodge them, or block one thrown at the tree.
- **Health:** there are no health bars. The hat comes off at 75% health, the scarf at 50% and the mittens at 25%. At zero the snowman falls over.
- **Respawn:** knocked-out snowmen return fully dressed after 3 s on their own side.
- **Crystal Tree:** 5 crystals. Each hit takes one, then the tree is shielded for a moment.
- **Win:** the tree is still standing after 100 seconds.
- **Lose:** the tree loses its last crystal.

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
│       ├── config.ts          ← every balance number lives here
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
    └── core/playerService.ts  Redis: player records and leaderboard
flurryfort-christmas-final/    Original art (see its README.md)
tools/pack_assets.py           Turns the original art into public/assets/
public/assets/                 Art the game loads (generated, don't edit)
```

The battle runs entirely in the browser. The server stores each player's record and a per-subreddit leaderboard (most knockouts in one battle). The server rejects impossible results, but it can't prove a score is genuine.

## Art

Edit or replace images in `flurryfort-christmas-final/`, then run `python tools/pack_assets.py` (needs `pip install pillow`). It rewrites everything in `public/assets/`; if `npm run dev` is running, save any source file afterwards so it picks up the new art. Don't copy the originals there yourself: the script removes painted shadows and haze, matches body sizes, and packs each team into one sheet.

The walk and throw pictures are drawn fully dressed, so only undamaged snowmen use them. Each battle uses the next of the ten backgrounds, listed in `src/client/game/theme.ts`.

## Balancing

Change values in [`src/shared/sim/config.ts`](src/shared/sim/config.ts): stats per team, reinforcement rate and cap, tree strength, match length. Run `npm run test:unit` afterwards.
