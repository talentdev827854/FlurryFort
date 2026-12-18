import { GAME_CONFIG } from '../config.ts';
import { createSnowman, roleStats } from '../entities.ts';
import { random, randomBetween } from '../rng.ts';
import { BLUE_SPAWN_ZONE, BLUE_TERRITORY, clamp, distance, isSpotFree } from '../territory.ts';
import type { BattleEvent, GameState, Lane, Role, SnowmanStats, Vec2 } from '../types.ts';

const { spawn, field } = GAME_CONFIG;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 at the start of the match, 1 at the end. */
export const matchProgress = (state: GameState): number =>
  Math.min(1, Math.max(0, state.elapsedTime / state.round.durationMs));

/** Most blue snowmen allowed on the field right now (it grows over the round). */
export const blueCap = (state: GameState): number =>
  Math.round(lerp(state.round.capStart, state.round.capEnd, matchProgress(state)));

/** Blue snowmen standing, plus the one about to land. Knocked-out ones do not count. */
export const blueOnField = (state: GameState): number =>
  state.blueSnowmen.filter((s) => s.status === 'alive').length + (state.pendingSpawn ? 1 : 0);

export const nextSpawnDelay = (state: GameState): number => {
  if (state.effects.surge > 0) return spawn.surgeIntervalMs;
  const t = matchProgress(state);
  const { spawnStart, spawnEnd } = state.round;
  return randomBetween(state, lerp(spawnStart.min, spawnEnd.min, t), lerp(spawnStart.max, spawnEnd.max, t));
};

/** Stats for a blue snowman of this kind that arrives now. Later arrivals are tougher. */
export const reinforcementStats = (state: GameState, role: Role = 'soldier'): SnowmanStats => {
  const scale = lerp(state.round.blueScaleStart, state.round.blueScaleEnd, matchProgress(state));
  const base = roleStats(role);
  return {
    ...base,
    health: Math.round(base.health * scale),
    attackPower: Math.round(base.attackPower * scale),
  };
};

/** The middle of a lane, as a y position. */
export const laneY = (lane: Lane): number => field.height * (0.5 + lane * 0.3);

/** The lanes reinforcements use this round: all three, or only the edges when blue flanks. */
const lanesOf = (state: GameState): Lane[] => (state.round.flank ? [-1, 1] : [0, -1, 1]);

export const nextLane = (state: GameState): Lane => {
  const lanes = lanesOf(state);
  const lane = lanes[state.laneCursor % lanes.length] ?? 0;
  state.laneCursor += 1;
  return lane;
};

const pickRole = (state: GameState): Role => {
  const r = random(state);
  if (r < state.round.runners) return 'runner';
  if (r < state.round.runners + state.round.guardians) return 'guardian';
  return 'soldier';
};

/**
 * A free landing spot in the blue spawn zone, around the lane, as far as
 * possible from the blue snowmen already there (so they do not arrive in a clump).
 */
export const pickSpawnSpot = (state: GameState, lane: Lane, role: Role = 'soldier'): Vec2 | null => {
  // The slow giant lands near the middle, so it reaches the fight in time.
  const zone = role === 'giant' ? { ...BLUE_TERRITORY, minX: BLUE_TERRITORY.maxX - 110 } : BLUE_SPAWN_ZONE;
  const band = field.height * 0.13;
  const others: Vec2[] = state.blueSnowmen.filter((s) => s.status === 'alive');
  let best: Vec2 | null = null;
  let bestGap = -1;
  for (let i = 0; i < spawn.placementAttempts; i++) {
    const p = {
      x: randomBetween(state, zone.minX, zone.maxX),
      y: clamp(laneY(lane) + randomBetween(state, -band, band), zone.minY, zone.maxY),
    };
    if (!isSpotFree(state, p)) continue;
    const gap = Math.min(Infinity, ...others.map((o) => distance(o, p)));
    if (gap > bestGap) {
      bestGap = gap;
      best = p;
    }
  }
  return best;
};

/** Mark where a blue snowman will land; it arrives after the warning. Returns false if no spot is free. */
export const planArrival = (state: GameState, events: BattleEvent[], role: Role, boss = false): boolean => {
  if (state.pendingSpawn) land(state, events);
  const lane = nextLane(state);
  const spot = pickSpawnSpot(state, lane, role);
  if (!spot) return false;
  state.pendingSpawn = { ...spot, role, lane, boss, leftMs: spawn.warningMs };
  events.push({ type: 'spawnWarning', x: spot.x, y: spot.y, role, boss });
  return true;
};

const land = (state: GameState, events: BattleEvent[]): void => {
  const p = state.pendingSpawn;
  if (!p) return;
  state.pendingSpawn = null;
  const { role, lane, boss } = p;
  const blue = createSnowman(state, 'blue', p.x, p.y, reinforcementStats(state, role), { role, lane, boss });
  state.blueSnowmen.push(blue);
  events.push({ type: 'reinforcement', snowmanId: blue.id, x: blue.x, y: blue.y });
};

/**
 * The wave director: one blue reinforcement at a time, each announced by a
 * marker where it will land. Blue never goes over the round's cap, and arrivals
 * do not pile up while it is full. No arrivals in a calm or in the boss overtime.
 */
export const updateSpawning = (state: GameState, dtMs: number, events: BattleEvent[]): void => {
  if (!GAME_CONFIG.blueTeam.randomSpawning) return;
  if (state.pendingSpawn) {
    state.pendingSpawn.leftMs -= dtMs;
    if (state.pendingSpawn.leftMs <= 0) land(state, events);
  }
  if (state.overtime || state.effects.calm > 0) return;

  // The interval counts from one announcement to the next; only one arrival is announced at a time.
  state.blueSpawnTimer -= dtMs;
  if (state.blueSpawnTimer > 0 || state.pendingSpawn) return;
  if (blueOnField(state) >= blueCap(state) || !planArrival(state, events, pickRole(state))) {
    state.blueSpawnTimer = spawn.retryMs;
    return;
  }
  if (state.effects.surge > 0) state.effects.surge -= 1;
  state.blueSpawnTimer = nextSpawnDelay(state);
};
