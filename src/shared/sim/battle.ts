import { GAME_CONFIG } from './config.ts';
import { createSnowman } from './entities.ts';
import { updateBlueAI } from './systems/ai.ts';
import { updateCombat } from './systems/combat.ts';
import { updateRoundEvents } from './systems/events.ts';
import { updateBlueMovement, updateRedMovement } from './systems/movement.ts';
import { updateSnowballs } from './systems/projectiles.ts';
import { updateRespawn } from './systems/respawn.ts';
import { roundRules } from './rounds.ts';
import { nextLane, nextSpawnDelay, reinforcementStats, updateSpawning } from './systems/spawn.ts';
import type { BattleEvent, GameState, Reward } from './types.ts';

export { canMove, orderRed, redDestination } from './systems/movement.ts';

const { field, tree, events: eventConfig, rewards } = GAME_CONFIG;

/** Longest simulation step. Bigger frame gaps (e.g. a background tab) are split up. */
const MAX_STEP_MS = 34;

/** Fixed, non-overlapping starting rows, staggered in two columns per team. */
const startRows = [0.2, 0.4, 0.6, 0.8];

/**
 * Create a match for round `round` (1-10), with the reward chosen after the
 * previous round, if any. It starts in 'waiting' until startBattle() is called.
 */
export const createBattle = (seed: number = Date.now(), round = 1, reward: Reward | null = null): GameState => {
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
    pendingSpawn: null,
    laneCursor: 0,
    eventIndex: 0,
    effects: { redSpeed: 0, blueSlow: 0, blizzard: 0, calm: 0, surge: 0 },
    gift: null,
    reward,
    treeShields: reward === 'crystal_shield' ? 1 : 0,
    warmWinter: reward === 'warm_winter' ? 'armed' : 'off',
    overtime: false,
  };

  for (let i = 0; i < GAME_CONFIG.initialRedCount; i++) {
    const row = startRows[i % startRows.length] ?? 0.5;
    const x = field.width * (i % 2 === 0 ? 0.7 : 0.8);
    const red = createSnowman(state, 'red', x, field.height * row);
    // Frost Power: red throws more often this round.
    if (reward === 'frost_power') red.stats.attackCooldown = Math.round(red.stats.attackCooldown / rewards.frostPower);
    state.redSnowmen.push(red);
  }
  const blueStats = reinforcementStats(state);
  for (let i = 0; i < rules.initialBlue; i++) {
    const row = (i + 1) / (rules.initialBlue + 1);
    const x = field.width * (i % 2 === 0 ? 0.2 : 0.1);
    const lane = nextLane(state);
    state.blueSnowmen.push(createSnowman(state, 'blue', x, field.height * row, { ...blueStats }, { lane }));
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

/** Ms left to defeat the boss once the round's time is up (0 when not in overtime). */
export const overtimeLeft = (state: GameState): number =>
  state.overtime ? Math.max(0, state.round.durationMs + eventConfig.overtimeMs - state.elapsedTime) : 0;

const bossId = (state: GameState): string | undefined => state.blueSnowmen.find((s) => s.boss)?.id;

/** Is the round's boss still to be beaten (standing, about to land, or not arrived yet)? */
export const bossStanding = (state: GameState): boolean =>
  state.round.boss &&
  (state.blueSnowmen.some((s) => s.boss && s.status === 'alive') ||
    state.pendingSpawn?.boss === true ||
    state.round.events.slice(state.eventIndex).some((e) => e.kind === 'boss'));

/**
 * A shattered tree always loses, even on the last moment. When the time is up
 * the tree wins, unless the round's boss still stands: then red gets a short
 * overtime to beat it.
 */
const checkMatchEnd = (state: GameState, events: BattleEvent[]): void => {
  if (state.treeIntegrity <= 0) {
    state.gameStatus = 'defeat';
  } else if (state.elapsedTime >= state.round.durationMs) {
    if (bossStanding(state)) {
      if (!state.overtime) {
        // Boss-only fight: the other blue snowmen melt away and no more arrive.
        state.overtime = true;
        for (const s of state.blueSnowmen) {
          if (s.boss || s.status !== 'alive') continue;
          s.status = 'respawning';
          s.targetId = null;
          s.treeSlot = null;
          s.goal = null;
          s.respawnLeft = GAME_CONFIG.respawn.delay - GAME_CONFIG.respawn.fallenMs;
        }
        state.snowballs = state.snowballs.filter((b) => b.team === 'red' || b.ownerId === bossId(state));
        events.push({ type: 'roundEvent', kind: 'overtime' });
      }
      if (overtimeLeft(state) > 0) return;
      state.gameStatus = 'defeat';
    } else {
      state.gameStatus = 'victory';
      state.snowballs = [];
    }
  } else {
    return;
  }
  state.pendingSpawn = null;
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
  updateRoundEvents(state, dtMs, events);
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
