import { GAME_CONFIG } from '../config.ts';
import { enemiesOf, nextId, outfitStage, TREE_ID } from '../entities.ts';
import { distance } from '../territory.ts';
import type { BattleEvent, GameState, Snowman, Vec2 } from '../types.ts';

const { combat, respawn, tree } = GAME_CONFIG;

/**
 * The enemy this snowman should throw at, or null if none is in range.
 * Nearest enemy wins; enemies about equally near are ranked by lowest health.
 */
export const selectTarget = (state: GameState, s: Snowman): Snowman | null => {
  const inRange = enemiesOf(state, s.team)
    .filter((e) => e.status === 'alive')
    .map((e) => ({ e, d: distance(s, e) }))
    .filter(({ d }) => d <= s.stats.attackRange);
  if (inRange.length === 0) return null;

  const nearest = Math.min(...inRange.map(({ d }) => d));
  const nearEnough = inRange.filter(({ d }) => d <= nearest * (1 + combat.equalDistanceTolerance));
  nearEnough.sort((a, b) => a.e.health - b.e.health || a.d - b.d);
  return nearEnough[0]?.e ?? null;
};

/** Throw a snowball from the snowman's edge, so the ball does not start inside it. */
const throwAt = (state: GameState, s: Snowman, target: Vec2, atTree: boolean, events: BattleEvent[]): void => {
  // Too many snowballs in the air: wait a moment.
  if (state.snowballs.length >= GAME_CONFIG.maxSnowballs) return;
  const d = Math.max(distance(s, target), 0.001);
  const dirX = (target.x - s.x) / d;
  const dirY = (target.y - s.y) / d;
  const startOffset = GAME_CONFIG.snowmanRadius * 0.9;
  state.snowballs.push({
    id: nextId(state, 's'),
    team: s.team,
    ownerId: s.id,
    x: s.x + dirX * startOffset,
    y: s.y + dirY * startOffset,
    vx: dirX * s.stats.projectileSpeed,
    vy: dirY * s.stats.projectileSpeed,
    damage: s.stats.attackPower,
    atTree,
    travelLeft: s.stats.attackRange * combat.projectileTravelFactor,
    flightDistance: Math.max(1, d - startOffset - (atTree ? tree.radius : 0)),
    traveled: 0,
  });
  s.cooldownLeft = atTree ? tree.attackCooldown : s.stats.attackCooldown;
  s.facing = target.x >= s.x ? 1 : -1;
  events.push({ type: 'throw', snowmanId: s.id, team: s.team, x: s.x, y: s.y });
};

/** Count down cooldowns and throw snowballs at targets in range. */
export const updateCombat = (state: GameState, dtMs: number, events: BattleEvent[]): void => {
  for (const s of [...state.redSnowmen, ...state.blueSnowmen]) {
    if (s.status !== 'alive') continue;
    s.cooldownLeft = Math.max(0, s.cooldownLeft - dtMs);
    if (s.cooldownLeft > 0) continue;

    if (s.targetId === TREE_ID) {
      throwAt(state, s, tree, true, events);
      continue;
    }
    const target = selectTarget(state, s);
    if (!target) continue;
    throwAt(state, s, target, false, events);
    if (s.team === 'red') s.targetId = target.id;
  }
};

/** Apply a hit. Knocks the snowman out when its health reaches zero. */
export const applyDamage = (
  state: GameState,
  target: Snowman,
  damage: number,
  events: BattleEvent[]
): void => {
  if (target.status !== 'alive') return;
  target.hitCount += 1;
  target.cooldownLeft = Math.max(target.cooldownLeft, combat.hitRecoveryMs);
  target.health = Math.max(0, target.health - damage);
  events.push({ type: 'hit', targetId: target.id, team: target.team, x: target.x, y: target.y, damage });
  if (target.health > 0) {
    // Warm Winter: the first red snowman down to its last piece of clothing gets dressed again, once.
    if (target.team === 'red' && state.warmWinter === 'armed' && outfitStage(target) === 3) {
      state.warmWinter = 'used';
      target.health = target.maxHealth;
      target.hitCount = 0;
      events.push({ type: 'warmWinter', snowmanId: target.id, x: target.x, y: target.y });
    }
    return;
  }

  if (target.targetId === TREE_ID) events.push({ type: 'save', x: target.x, y: target.y });
  target.status = 'defeated';
  target.targetId = null;
  target.treeSlot = null;
  target.goal = null;
  target.respawnLeft = respawn.delay;
  if (target.team === 'blue') state.knockouts += 1;
  else state.redLosses += 1;
  events.push({ type: 'defeated', snowmanId: target.id, team: target.team, x: target.x, y: target.y });
};
