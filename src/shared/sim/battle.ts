import { GAME_CONFIG } from './config.ts';
import { createSnowman } from './entities.ts';
import { updateBlueAI } from './systems/ai.ts';
import { updateCombat } from './systems/combat.ts';
import { updateBlueMovement, updateRedMovement } from './systems/movement.ts';
import { updateSnowballs } from './systems/projectiles.ts';
import { updateRespawn } from './systems/respawn.ts';
import { roundRules } from './rounds.ts';
import { nextSpawnDelay, reinforcementStats, updateSpawning } from './systems/spawn.ts';
import type { BattleEvent, GameState } from './types.ts';

export { canDrag, dragRed, orderRed, redMoveSpots, releaseRed } from './systems/movement.ts';

const { field, tree } = GAME_CONFIG;

/** Longest simulation step. Bigger frame gaps (e.g. a background tab) are split up. */
const MAX_STEP_MS = 34;

/** Fixed, non-overlapping starting rows, staggered in two columns per team. */
const startRows = [0.2, 0.4, 0.6, 0.8];

/** Create a match for round `round` (1-10). It starts in 'waiting' until startBattle() is called. */
export const createBattle = (seed: number = Date.now(), round = 1): GameState => {
  const rules = roundRules(round);
  const state: GameState = {
    round: rules,
    redSnowmen: [],
    blueSnowmen: [],
    snowballs: [],
    elapsedTime: 0,
    blueSpawnTimer: 0,
    aiPlanTimer: 0,
    gameStatus: 'waiting',
    knockouts: 0,
    treeIntegrity: tree.integrity,
    treeShieldLeft: 0,
    redLosses: 0,
    nextId: 0,
    rngState: seed | 0,
  };

  for (let i = 0; i < GAME_CONFIG.initialRedCount; i++) {
    const row = startRows[i % startRows.length] ?? 0.5;
    const x = field.width * (i % 2 === 0 ? 0.7 : 0.8);
    state.redSnowmen.push(createSnowman(state, 'red', x, field.height * row));
  }
  const blueStats = reinforcementStats(state);
  for (let i = 0; i < rules.initialBlue; i++) {
    const row = (i + 1) / (rules.initialBlue + 1);
    const x = field.width * (i % 2 === 0 ? 0.2 : 0.1);
    state.blueSnowmen.push(createSnowman(state, 'blue', x, field.height * row, { ...blueStats }));
  }

  state.blueSpawnTimer = nextSpawnDelay(state);
  return state;
};

export const startBattle = (state: GameState): void => {
  if (state.gameStatus === 'waiting' || state.gameStatus === 'paused') {
    state.gameStatus = 'playing';
  }
};

export const pauseBattle = (state: GameState): void => {
  if (state.gameStatus === 'playing') state.gameStatus = 'paused';
};

export const isOver = (state: GameState): boolean =>
  state.gameStatus === 'victory' || state.gameStatus === 'defeat';

export const timeLeft = (state: GameState): number =>
  Math.max(0, state.round.durationMs - state.elapsedTime);

const checkMatchEnd = (state: GameState, events: BattleEvent[]): void => {
  if (state.treeIntegrity <= 0) {
    state.gameStatus = 'defeat';
  } else if (state.elapsedTime >= state.round.durationMs) {
    state.gameStatus = 'victory';
    state.snowballs = [];
  } else {
    return;
  }
  events.push({ type: 'end', status: state.gameStatus });
};

const step = (state: GameState, dtMs: number, events: BattleEvent[]): void => {
  state.elapsedTime += dtMs;
  updateBlueAI(state, dtMs);
  updateBlueMovement(state, dtMs);
  updateRedMovement(state, dtMs);
  updateCombat(state, dtMs, events);
  updateSnowballs(state, dtMs, events);
  updateRespawn(state, dtMs, events);
  updateSpawning(state, dtMs, events);
  checkMatchEnd(state, events);
};

/** Before the match starts, red snowmen the player sent somewhere still walk there. */
export const stepSetup = (state: GameState, dtMs: number): void => {
  if (state.gameStatus === 'waiting') updateRedMovement(state, Math.min(dtMs, 100));
};

/**
 * Advance the battle by `dtMs` milliseconds. Returns what happened, so the
 * renderer can play effects and sounds. Does nothing unless the match is playing.
 */
export const stepBattle = (state: GameState, dtMs: number): BattleEvent[] => {
  const events: BattleEvent[] = [];
  let left = Math.min(dtMs, 1000);
  while (left > 0 && state.gameStatus === 'playing') {
    const dt = Math.min(left, MAX_STEP_MS);
    step(state, dt, events);
    left -= dt;
  }
  return events;
};
