import { GAME_CONFIG } from './config.ts';
import { randomBetween } from './rng.ts';
import type { GameState, Rect, Snowman, Team, Vec2 } from './types.ts';

const { field, snowmanRadius, tree } = GAME_CONFIG;
const centerX = field.width / 2;

/** The whole playable field, minus padding from the outer boundary. */
export const FIELD_RECT: Rect = {
  minX: field.edgePadding,
  maxX: field.width - field.edgePadding,
  minY: field.edgePadding + 10,
  maxY: field.height - field.edgePadding,
};

/** Where red snowmen are allowed to stand: right of the center divider. */
export const RED_TERRITORY: Rect = {
  minX: centerX + field.dividerHalfWidth + snowmanRadius,
  maxX: FIELD_RECT.maxX,
  minY: FIELD_RECT.minY,
  maxY: FIELD_RECT.maxY,
};

/** Blue's original territory: left of the center divider. */
export const BLUE_TERRITORY: Rect = {
  minX: FIELD_RECT.minX,
  maxX: centerX - field.dividerHalfWidth - snowmanRadius,
  minY: FIELD_RECT.minY,
  maxY: FIELD_RECT.maxY,
};

/** Back part of the blue territory where reinforcements appear. */
export const BLUE_SPAWN_ZONE: Rect = {
  ...BLUE_TERRITORY,
  maxX: BLUE_TERRITORY.minX + (BLUE_TERRITORY.maxX - BLUE_TERRITORY.minX) * GAME_CONFIG.spawn.zoneDepth,
};

/** Back part of the red territory where defeated red snowmen return. */
export const RED_RESPAWN_ZONE: Rect = {
  ...RED_TERRITORY,
  minX: RED_TERRITORY.maxX - (RED_TERRITORY.maxX - RED_TERRITORY.minX) * 0.45,
};

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const clampToRect = (p: Vec2, rect: Rect): Vec2 => ({
  x: clamp(p.x, rect.minX, rect.maxX),
  y: clamp(p.y, rect.minY, rect.maxY),
});

export const isInsideRect = (p: Vec2, rect: Rect): boolean =>
  p.x >= rect.minX && p.x <= rect.maxX && p.y >= rect.minY && p.y <= rect.maxY;

/** The area a team's snowmen may move in. */
export const movementRect = (team: Team): Rect =>
  team === 'red' && !GAME_CONFIG.redTeam.canCrossCenter ? RED_TERRITORY : FIELD_RECT;

export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

export const allSnowmen = (state: GameState): Snowman[] => [
  ...state.redSnowmen,
  ...state.blueSnowmen,
];

/** Move a position that overlaps the Crystal Tree to the tree's edge. */
export const keepOffTree = (p: Vec2): Vec2 => {
  const gap = tree.radius + snowmanRadius;
  const d = distance(p, tree);
  if (d >= gap) return p;
  if (d < 0.01) return { x: tree.x - gap, y: tree.y };
  return { x: tree.x + ((p.x - tree.x) / d) * gap, y: tree.y + ((p.y - tree.y) / d) * gap };
};

/** True if a snowman standing at p would not overlap the tree or any living snowman (except `ignoreId`). */
export const isSpotFree = (
  state: GameState,
  p: Vec2,
  ignoreId: string | null = null
): boolean => {
  const minGap = snowmanRadius * 2 + 4;
  if (distance(p, tree) < tree.radius + snowmanRadius) return false;
  return allSnowmen(state).every(
    (s) => s.id === ignoreId || s.status !== 'alive' || distance(s, p) >= minGap
  );
};

/** A random non-overlapping position inside `rect`, or null if none was found. */
export const findFreeSpot = (state: GameState, rect: Rect, attempts: number): Vec2 | null => {
  for (let i = 0; i < attempts; i++) {
    const p = {
      x: randomBetween(state, rect.minX, rect.maxX),
      y: randomBetween(state, rect.minY, rect.maxY),
    };
    if (isSpotFree(state, p)) return p;
  }
  return null;
};
