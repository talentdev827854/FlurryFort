import { GAME_CONFIG } from '../config.ts';
import { findSnowman, TREE_ID } from '../entities.ts';
import { clampToRect, distance, FIELD_RECT, keepOffTree, movementRect } from '../territory.ts';
import type { GameState, Snowman, Vec2 } from '../types.ts';
import { speedFactor } from './events.ts';

const { snowmanRadius, ai, tree, moveClearance } = GAME_CONFIG;

/** Can the player pick up and move this snowman right now? */
export const canMove = (state: GameState, id: string): boolean => {
  const s = findSnowman(state, id);
  return (
    !!s &&
    s.team === 'red' &&
    s.status === 'alive' &&
    (state.gameStatus === 'playing' || state.gameStatus === 'waiting')
  );
};

/** The spot a teammate stands on, or walks to. */
const claimedSpot = (s: Snowman): Vec2 => s.goal ?? s;

/** A legal spot for a red snowman: inside the red territory and off the tree. */
const legal = (p: Vec2): Vec2 => keepOffTree(clampToRect(p, movementRect('red')));

/**
 * Where a red snowman sent toward `target` will stop: the target itself,
 * kept inside the red territory and off the tree, or the nearest free spot
 * if a teammate stands (or is heading) there.
 */
export const redDestination = (state: GameState, id: string, target: Vec2): Vec2 => {
  const others = state.redSnowmen.filter((s) => s.id !== id && s.status === 'alive').map(claimedSpot);
  const free = (p: Vec2) => others.every((o) => distance(p, o) >= moveClearance);
  const wanted = legal(target);
  if (free(wanted)) return wanted;
  // Rings of candidates around the wanted spot, nearest first.
  for (let r = 12; r <= 150; r += 12) {
    let best: Vec2 | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const p = legal({ x: wanted.x + Math.cos(a) * r, y: wanted.y + Math.sin(a) * r });
      const d = distance(p, wanted);
      if (free(p) && d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    if (best) return best;
  }
  return wanted;
};

/**
 * Send a red snowman walking to a spot in the red territory. Returns the spot
 * it will stop at (see redDestination), or null if it cannot be moved now.
 */
export const orderRed = (state: GameState, id: string, target: Vec2): Vec2 | null => {
  if (!canMove(state, id)) return null;
  const s = findSnowman(state, id);
  if (!s) return null;
  const p = redDestination(state, id, target);
  s.goal = p;
  return p;
};

/** Red snowmen sent somewhere walk there in a straight line, then stop. */
export const updateRedMovement = (state: GameState, dtMs: number): void => {
  const speed = speedFactor(state, 'red');
  for (const s of state.redSnowmen) {
    if (!s.goal) continue;
    if (s.status !== 'alive') {
      s.goal = null;
      continue;
    }
    const d = distance(s, s.goal);
    const step = (s.stats.movementSpeed * speed * dtMs) / 1000;
    if (d <= step) {
      s.x = s.goal.x;
      s.y = s.goal.y;
      s.goal = null;
      separateFromTeammates(s, state.redSnowmen);
      continue;
    }
    const dx = (s.goal.x - s.x) / d;
    const p = keepOffTree({ x: s.x + dx * step, y: s.y + ((s.goal.y - s.y) / d) * step });
    s.x = p.x;
    s.y = p.y;
    if (Math.abs(dx) > 0.2) s.facing = dx > 0 ? 1 : -1;
  }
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
  const speed = speedFactor(state, 'blue');

  for (const s of blues) {
    const walk = s.stats.movementSpeed * speed;
    let vx = 0;
    let vy = 0;

    if (s.goal) {
      const d = distance(s, s.goal);
      if (d > 3) {
        vx = ((s.goal.x - s.x) / d) * walk;
        vy = ((s.goal.y - s.y) / d) * walk;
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
      // The giant is drawn bigger, so others keep further away from it.
      const big = s.role === 'giant' || other.role === 'giant' ? 1.5 : 1;
      const range = (other.team === 'blue' ? ai.separationDistance : snowmanRadius * 2.2) * big;
      if (d >= range) continue;
      const push = ((range - d) / range) * walk * 1.6;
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
