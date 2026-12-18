import { GAME_CONFIG } from './config.ts';
import type { GameState, Lane, OutfitStage, Role, Snowman, SnowmanStats, Team } from './types.ts';

export const teamStats = (team: Team): SnowmanStats =>
  team === 'red' ? { ...GAME_CONFIG.redTeam.stats } : { ...GAME_CONFIG.blueTeam.stats };

/** Blue stats for a kind of snowman, before the round's toughness scale. */
export const roleStats = (role: Role): SnowmanStats => {
  const base = GAME_CONFIG.blueTeam.stats;
  const k = GAME_CONFIG.roles[role];
  return {
    ...base,
    health: Math.round(base.health * k.health),
    attackPower: Math.round(base.attackPower * k.attackPower),
    attackRange: Math.round(base.attackRange * k.range),
    attackCooldown: Math.round(base.attackCooldown * k.cooldown),
    movementSpeed: Math.round(base.movementSpeed * k.speed),
  };
};

export type SnowmanOptions = { role?: Role; lane?: Lane; boss?: boolean };

export const nextId = (state: GameState, prefix: string): string => {
  state.nextId += 1;
  return `${prefix}${state.nextId}`;
};

export const createSnowman = (
  state: GameState,
  team: Team,
  x: number,
  y: number,
  stats: SnowmanStats = teamStats(team),
  options: SnowmanOptions = {}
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
  facing: team === 'red' ? -1 : 1,
  role: options.role ?? 'soldier',
  lane: options.lane ?? 0,
  treeSlot: null,
  invulnerableLeft: 0,
  boss: options.boss ?? false,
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
