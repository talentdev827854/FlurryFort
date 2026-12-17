import { GAME_CONFIG } from './config.ts';
import type { GameState, OutfitStage, Snowman, SnowmanStats, Team } from './types.ts';

export const teamStats = (team: Team): SnowmanStats =>
  team === 'red' ? { ...GAME_CONFIG.redTeam.stats } : { ...GAME_CONFIG.blueTeam.stats };

export const nextId = (state: GameState, prefix: string): string => {
  state.nextId += 1;
  return `${prefix}${state.nextId}`;
};

export const createSnowman = (
  state: GameState,
  team: Team,
  x: number,
  y: number,
  stats: SnowmanStats = teamStats(team)
): Snowman => ({
  id: nextId(state, team === 'red' ? 'r' : 'b'),
  team,
  x,
  y,
  health: stats.health,
  maxHealth: stats.health,
  hitCount: 0,
  stats,
  status: 'alive',
  // Stagger the first throw so a team does not fire in perfect unison.
  cooldownLeft: stats.attackCooldown * 0.5,
  respawnLeft: 0,
  targetId: null,
  goal: null,
  dragging: false,
  facing: team === 'red' ? -1 : 1,
});

/** Stands in for a snowman id in `targetId` while a blue snowman attacks the Crystal Tree. */
export const TREE_ID = 'tree';

/** Clothing shows health: snowmen have no health bars. */
export const outfitStage = (s: Snowman): OutfitStage => {
  const pct = s.health / s.maxHealth;
  if (pct > 0.75) return 0;
  if (pct > 0.5) return 1;
  if (pct > 0.25) return 2;
  return 3;
};

export const enemiesOf = (state: GameState, team: Team): Snowman[] =>
  team === 'red' ? state.blueSnowmen : state.redSnowmen;

export const findSnowman = (state: GameState, id: string): Snowman | undefined =>
  state.redSnowmen.find((s) => s.id === id) ?? state.blueSnowmen.find((s) => s.id === id);
