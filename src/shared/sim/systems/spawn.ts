import { GAME_CONFIG } from '../config.ts';
import { createSnowman, teamStats } from '../entities.ts';
import { randomBetween } from '../rng.ts';
import { BLUE_SPAWN_ZONE, findFreeSpot } from '../territory.ts';
import type { BattleEvent, GameState, SnowmanStats } from '../types.ts';

const { spawn, match, difficulty } = GAME_CONFIG;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 at the start of the match, 1 at the end. */
export const matchProgress = (state: GameState): number =>
  Math.min(1, Math.max(0, state.elapsedTime / match.duration));

export const maxBluePopulation = (state: GameState): number =>
  Math.round(lerp(spawn.startMaxPopulation, spawn.endMaxPopulation, matchProgress(state)));

export const nextSpawnDelay = (state: GameState): number => {
  const t = matchProgress(state);
  return randomBetween(
    state,
    lerp(spawn.startInterval.min, spawn.endInterval.min, t),
    lerp(spawn.startInterval.max, spawn.endInterval.max, t)
  );
};

/** Stats for a reinforcement spawned now. Later reinforcements are tougher. */
export const reinforcementStats = (state: GameState): SnowmanStats => {
  const scale = lerp(1, difficulty.blueStatScaleAtEnd, matchProgress(state));
  const base = teamStats('blue');
  return {
    ...base,
    health: Math.round(base.health * scale),
    attackPower: Math.round(base.attackPower * scale),
  };
};

/** Randomly add blue snowmen to the blue team's original territory. */
export const updateSpawning = (state: GameState, dtMs: number, events: BattleEvent[]): void => {
  if (!GAME_CONFIG.blueTeam.randomSpawning) return;
  state.blueSpawnTimer -= dtMs;
  if (state.blueSpawnTimer > 0) return;
  state.blueSpawnTimer = nextSpawnDelay(state);

  // Defeated blue snowmen still count: they will respawn.
  if (state.blueSnowmen.length >= maxBluePopulation(state)) return;

  const spot = findFreeSpot(state, BLUE_SPAWN_ZONE, spawn.placementAttempts);
  if (!spot) return;

  const blue = createSnowman(state, 'blue', spot.x, spot.y, reinforcementStats(state));
  state.blueSnowmen.push(blue);
  events.push({ type: 'reinforcement', snowmanId: blue.id, x: blue.x, y: blue.y });
};
