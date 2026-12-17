import { GAME_CONFIG } from '../config.ts';
import { findSnowman, TREE_ID } from '../entities.ts';
import { clampToRect, distance, FIELD_RECT, keepOffTree, movementRect } from '../territory.ts';
import type { GameState, Snowman, Vec2 } from '../types.ts';

const { snowmanRadius, ai, tree } = GAME_CONFIG;

/** Can the player pick up this snowman right now? */
export const canDrag = (state: GameState, id: string): boolean => {
  const s = findSnowman(state, id);
  return (
    !!s &&
    s.team === 'red' &&
    s.status === 'alive' &&
    (state.gameStatus === 'playing' || state.gameStatus === 'waiting')
  );
};

/**
 * Move a red snowman to follow the player's pointer. The position is clamped
 * to the red territory, so it can never cross the center line.
 * Returns the position actually used.
 */
export const dragRed = (state: GameState, id: string, target: Vec2): Vec2 | null => {
  if (!canDrag(state, id)) return null;
  const s = findSnowman(state, id);
  if (!s) return null;
  const p = keepOffTree(clampToRect(target, movementRect('red')));
  s.x = p.x;
  s.y = p.y;
  s.dragging = true;
  return p;
};

/** Finish a drag: nudge the snowman out of any teammate it was dropped on. */
export const releaseRed = (state: GameState, id: string): void => {
  const s = findSnowman(state, id);
  if (!s || s.team !== 'red') return;
  s.dragging = false;
  if (s.status !== 'alive') return;
  separateFromTeammates(s, state.redSnowmen);
};

const separateFromTeammates = (s: Snowman, team: Snowman[]): void => {
  const minGap = snowmanRadius * 2 + 2;
  const rect = movementRect(s.team);
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (const other of team) {
      if (other === s || other.status !== 'alive') continue;
      const d = distance(s, other);
      if (d >= minGap) continue;
      // Push straight away from the teammate (or sideways if exactly on top).
      const nx = d > 0.01 ? (s.x - other.x) / d : 0;
      const ny = d > 0.01 ? (s.y - other.y) / d : 1;
      const p = keepOffTree(clampToRect({ x: other.x + nx * minGap, y: other.y + ny * minGap }, rect));
      s.x = p.x;
      s.y = p.y;
      moved = true;
    }
    if (!moved) return;
  }
};

/** Walk blue snowmen toward their AI goals, keeping them apart from each other. */
export const updateBlueMovement = (state: GameState, dtMs: number): void => {
  const dt = dtMs / 1000;
  const blues = state.blueSnowmen.filter((s) => s.status === 'alive');
  const reds = state.redSnowmen.filter((s) => s.status === 'alive');

  for (const s of blues) {
    let vx = 0;
    let vy = 0;

    if (s.goal) {
      const d = distance(s, s.goal);
      if (d > 3) {
        vx = ((s.goal.x - s.x) / d) * s.stats.movementSpeed;
        vy = ((s.goal.y - s.y) / d) * s.stats.movementSpeed;
        // Slow down on arrival instead of jittering around the goal.
        if (d < 20) {
          vx *= d / 20;
          vy *= d / 20;
        }
      }
    }

    // Separation: blue snowmen avoid standing on top of each other or on reds.
    for (const other of [...blues, ...reds]) {
      if (other === s) continue;
      const d = distance(s, other);
      const range = other.team === 'blue' ? ai.separationDistance : snowmanRadius * 2.2;
      if (d >= range) continue;
      const push = ((range - d) / range) * s.stats.movementSpeed * 1.6;
      const nx = d > 0.01 ? (s.x - other.x) / d : s.id < other.id ? -1 : 1;
      const ny = d > 0.01 ? (s.y - other.y) / d : 0;
      vx += nx * push;
      vy += ny * push;
    }

    const p = keepOffTree(clampToRect({ x: s.x + vx * dt, y: s.y + vy * dt }, FIELD_RECT));
    s.x = p.x;
    s.y = p.y;

    const target = s.targetId ? findSnowman(state, s.targetId) : undefined;
    if (s.targetId === TREE_ID) {
      s.facing = tree.x >= s.x ? 1 : -1;
    } else if (target && target.status === 'alive') {
      s.facing = target.x >= s.x ? 1 : -1;
    } else if (Math.abs(vx) > 1) {
      s.facing = vx > 0 ? 1 : -1;
    }
  }
};
