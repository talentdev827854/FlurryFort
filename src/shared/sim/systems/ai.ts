import { GAME_CONFIG } from '../config.ts';
import { TREE_ID } from '../entities.ts';
import { clampToRect, distance, FIELD_RECT } from '../territory.ts';
import type { GameState, Snowman } from '../types.ts';

const { ai, tree } = GAME_CONFIG;

/**
 * Cost of a blue snowman fighting a red one. Lower is better: near, weak
 * targets that few other blue snowmen are already fighting.
 */
export const targetCost = (blue: Snowman, red: Snowman, chasers: number): number =>
  distance(blue, red) + (red.health / red.maxHealth) * 60 + chasers * ai.crowdPenalty;

/**
 * Blue AI, re-planned a few times per second:
 *  - With no red snowman nearby, blue advances toward the Crystal Tree and
 *    attacks it from a short distance.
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
  const ordered = [...blues].sort((a, b) => a.id.localeCompare(b.id));
  for (const b of ordered) {
    const toTree = distance(b, tree);
    const atTree = toTree <= tree.attackRange;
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
      // Nobody to fight: walk up to the tree, then hold a spot on that side of it.
      b.targetId = atTree ? TREE_ID : null;
      const k = (tree.attackRange * 0.85) / Math.max(toTree, 1);
      b.goal = clampToRect({ x: tree.x + (b.x - tree.x) * k, y: tree.y + (b.y - tree.y) * k }, FIELD_RECT);
      continue;
    }
    b.targetId = best.id;
    const list = chasers.get(best.id) ?? [];
    list.push(b);
    chasers.set(best.id, list);
  }

  // 2. Give each blue snowman fighting a target its own spot on an arc around it.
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
