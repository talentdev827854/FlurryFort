import { GAME_CONFIG } from '../config.ts';
import { TREE_ID } from '../entities.ts';
import { clampToRect, distance, FIELD_RECT } from '../territory.ts';
import type { GameState, Snowman, Vec2 } from '../types.ts';
import { laneY } from './spawn.ts';

const { ai, tree } = GAME_CONFIG;

/** Blue snowmen left of this line first walk up their lane to it, then on to the tree. */
const WAYPOINT_X = tree.x - 290;
const approaching = (b: Snowman): boolean => b.x < WAYPOINT_X - 12;

/** The spot next to the tree that attack slot `i` stands on. */
export const treeSlotSpot = (i: number): Vec2 => {
  const angle = tree.slotAngles[i] ?? Math.PI;
  const r = tree.attackRange * 0.85;
  return clampToRect({ x: tree.x + Math.cos(angle) * r, y: tree.y + Math.sin(angle) * r }, FIELD_RECT);
};

/** Where the `k`-th blue snowman waiting in a lane stands, out of the tree's reach. */
const queueSpot = (lane: number, k: number): Vec2 => {
  const angle = Math.PI + lane * 0.75 + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 0.32;
  const r = tree.attackRange + tree.queueDistance + Math.ceil(k / 2) * 18;
  return clampToRect({ x: tree.x + Math.cos(angle) * r, y: tree.y + Math.sin(angle) * r }, FIELD_RECT);
};

/**
 * Blue snowmen with nobody to fight share the tree: at most `maxAttackers` of
 * them hold an attack spot each (keeping it until they leave), the rest wait
 * in their lane. Far-away ones walk up their lane first, so they spread out.
 */
const planTreeAttack = (idle: Snowman[]): void => {
  const taken = new Set<number>();
  for (const b of idle) {
    if (b.treeSlot !== null && !taken.has(b.treeSlot)) taken.add(b.treeSlot);
    else b.treeSlot = null;
  }
  const near = idle
    .filter((b) => b.treeSlot === null && !approaching(b))
    .sort((a, b) => distance(a, tree) - distance(b, tree) || a.id.localeCompare(b.id));
  for (const b of near) {
    if (taken.size >= tree.maxAttackers) break;
    let best = -1;
    let bestDist = Infinity;
    for (let i = 0; i < tree.maxAttackers; i++) {
      if (taken.has(i)) continue;
      const d = distance(b, treeSlotSpot(i));
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    if (best < 0) break;
    b.treeSlot = best;
    taken.add(best);
  }

  const waiting = new Map<number, number>();
  for (const b of idle) {
    const toTree = distance(b, tree);
    if (b.treeSlot !== null) {
      b.goal = treeSlotSpot(b.treeSlot);
      b.targetId = toTree <= tree.attackRange ? TREE_ID : null;
    } else if (approaching(b)) {
      b.goal = clampToRect({ x: WAYPOINT_X, y: laneY(b.lane) }, FIELD_RECT);
      b.targetId = null;
    } else {
      const k = waiting.get(b.lane) ?? 0;
      waiting.set(b.lane, k + 1);
      b.goal = queueSpot(b.lane, k);
      b.targetId = null;
    }
  }
};

/**
 * Cost of a blue snowman fighting a red one. Lower is better: near, weak
 * targets that few other blue snowmen are already fighting.
 */
export const targetCost = (blue: Snowman, red: Snowman, chasers: number): number =>
  distance(blue, red) + (red.health / red.maxHealth) * 60 + chasers * ai.crowdPenalty;

/**
 * Blue AI, re-planned a few times per second:
 *  - With no red snowman nearby, blue advances up its lane toward the
 *    Crystal Tree. At most three attack it at once, each from its own spot;
 *    the others wait their turn out of reach.
 *  - Once at the tree, only a red snowman standing close by distracts it.
 *  - When red snowmen come within its engage range, blue stops, picks the
 *    best target, and holds a spot around it (spread out from other blue
 *    snowmen fighting the same target).
 *  - Once the target is gone or out of reach, blue resumes advancing.
 */
export const planBlueAI = (state: GameState): void => {
  const reds = state.redSnowmen.filter((s) => s.status === 'alive');
  const blues = state.blueSnowmen.filter((s) => s.status === 'alive');

  // 1. Assign targets greedily, in a stable order (ids), counting chasers.
  const chasers = new Map<string, Snowman[]>();
  const idle: Snowman[] = [];
  const ordered = [...blues].sort((a, b) => a.id.localeCompare(b.id));
  for (const b of ordered) {
    const toTree = distance(b, tree);
    const atTree = b.treeSlot !== null && toTree <= tree.attackRange;
    const engageRange = atTree ? tree.distractRange : b.stats.attackRange * ai.engageRangeFactor;
    let best: Snowman | undefined;
    let bestCost = Infinity;
    for (const r of reds) {
      if (distance(b, r) > engageRange) continue;
      const cost = targetCost(b, r, chasers.get(r.id)?.length ?? 0);
      if (cost < bestCost) {
        bestCost = cost;
        best = r;
      }
    }

    if (!best) {
      idle.push(b);
      continue;
    }
    b.targetId = best.id;
    b.treeSlot = null;
    const list = chasers.get(best.id) ?? [];
    list.push(b);
    chasers.set(best.id, list);
  }

  // 2. The rest go for the tree, a few at a time.
  planTreeAttack(idle);

  // 3. Give each blue snowman fighting a target its own spot on an arc around it.
  for (const r of reds) {
    const group = chasers.get(r.id);
    if (!group) continue;
    const cx = group.reduce((sum, b) => sum + b.x, 0) / group.length;
    const cy = group.reduce((sum, b) => sum + b.y, 0) / group.length;
    const baseAngle = Math.atan2(cy - r.y, cx - r.x);
    const angleOf = (b: Snowman) => Math.atan2(b.y - r.y, b.x - r.x);
    group.sort((a, b) => angleOf(a) - angleOf(b));
    group.forEach((b, i) => {
      const angle = baseAngle + (i - (group.length - 1) / 2) * ai.surroundSpread;
      const radius = b.stats.attackRange * ai.preferredRangeFactor;
      b.goal = clampToRect(
        { x: r.x + Math.cos(angle) * radius, y: r.y + Math.sin(angle) * radius },
        FIELD_RECT
      );
    });
  }
};

export const updateBlueAI = (state: GameState, dtMs: number): void => {
  state.aiPlanTimer -= dtMs;
  if (state.aiPlanTimer > 0) return;
  state.aiPlanTimer = ai.planInterval;
  planBlueAI(state);
};
