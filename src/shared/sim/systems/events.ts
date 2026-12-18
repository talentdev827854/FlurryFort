import { GAME_CONFIG } from '../config.ts';
import { random } from '../rng.ts';
import { distance, findFreeSpot, RED_TERRITORY } from '../territory.ts';
import type { BattleEvent, GameState, RoundEventKind } from '../types.ts';
import { planArrival } from './spawn.ts';

const { events: eventConfig, gift: giftConfig, spawn, snowmanRadius, tree } = GAME_CONFIG;

/** Where a gift may land: the red side, away from the tree. */
const GIFT_ZONE = { ...RED_TERRITORY, maxX: tree.x - tree.radius - 70 };

/** Start one round event. Returns false if it has to wait (e.g. no free spot yet). */
const runEvent = (state: GameState, kind: RoundEventKind, events: BattleEvent[]): boolean => {
  switch (kind) {
    case 'gift': {
      const spot = findFreeSpot(state, GIFT_ZONE, 20);
      if (!spot) return false;
      const giftKind = giftConfig.kinds[Math.floor(random(state) * giftConfig.kinds.length)] ?? 'shield';
      state.gift = { ...spot, kind: giftKind, leftMs: giftConfig.lifetimeMs };
      events.push({ type: 'giftSpawned', x: spot.x, y: spot.y });
      break;
    }
    case 'giant':
      if (!planArrival(state, events, 'giant')) return false;
      break;
    case 'boss':
      if (!planArrival(state, events, 'giant', true)) return false;
      break;
    case 'blizzard':
      state.effects.blizzard = eventConfig.blizzardMs;
      break;
    case 'calm':
      state.effects.calm = spawn.calmMs;
      break;
    case 'surge':
      state.effects.calm = 0;
      state.effects.surge = spawn.surgeSize;
      state.blueSpawnTimer = 0;
      break;
    case 'blizzardWarning':
      break;
  }
  events.push({ type: 'roundEvent', kind });
  return true;
};

/** A red snowman standing on the gift picks it up. */
const updateGift = (state: GameState, dtMs: number, events: BattleEvent[]): void => {
  const gift = state.gift;
  if (!gift) return;
  const finder = state.redSnowmen.find(
    (s) => s.status === 'alive' && distance(s, gift) <= giftConfig.radius + snowmanRadius * 0.5
  );
  if (finder) {
    state.gift = null;
    if (gift.kind === 'speed') state.effects.redSpeed = giftConfig.effectMs;
    else if (gift.kind === 'slow') state.effects.blueSlow = giftConfig.effectMs;
    else state.treeShields += 1;
    events.push({ type: 'giftCollected', x: gift.x, y: gift.y, kind: gift.kind, snowmanId: finder.id });
    return;
  }
  gift.leftMs -= dtMs;
  if (gift.leftMs <= 0) {
    state.gift = null;
    events.push({ type: 'giftExpired', x: gift.x, y: gift.y });
  }
};

/** Count down timed effects, start the round's scheduled events, and handle the gift. */
export const updateRoundEvents = (state: GameState, dtMs: number, events: BattleEvent[]): void => {
  const fx = state.effects;
  fx.redSpeed = Math.max(0, fx.redSpeed - dtMs);
  fx.blueSlow = Math.max(0, fx.blueSlow - dtMs);
  fx.calm = Math.max(0, fx.calm - dtMs);
  if (fx.blizzard > 0) {
    fx.blizzard = Math.max(0, fx.blizzard - dtMs);
    if (fx.blizzard === 0) events.push({ type: 'roundEvent', kind: 'blizzardEnd' });
  }

  const list = state.round.events;
  while (state.eventIndex < list.length) {
    const next = list[state.eventIndex];
    if (!next || next.atMs > state.elapsedTime) break;
    if (!runEvent(state, next.kind, events)) break;
    state.eventIndex += 1;
  }
  updateGift(state, dtMs, events);
};

/** Walking speed multiplier for a team right now (ice, blizzard and gifts). */
export const speedFactor = (state: GameState, team: 'red' | 'blue'): number => {
  const fx = state.effects;
  let k = state.round.speedFactor;
  if (fx.blizzard > 0) k *= eventConfig.blizzardSpeed;
  if (team === 'red' && fx.redSpeed > 0) k *= giftConfig.redSpeed;
  if (team === 'blue' && fx.blueSlow > 0) k *= giftConfig.blueSlow;
  return k;
};
