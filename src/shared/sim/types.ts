import type { RoundRules } from './rounds.ts';

export type Team = 'red' | 'blue';

export type SnowmanStatus = 'alive' | 'defeated' | 'respawning';

export type GameStatus = 'waiting' | 'playing' | 'victory' | 'defeat' | 'paused';

/** How much clothing a snowman has lost: 0 none, 1 hat, 2 + scarf, 3 + mittens. */
export type OutfitStage = 0 | 1 | 2 | 3;

export type Vec2 = { x: number; y: number };

/**
 * Kinds of blue snowmen. Each one is good at one thing: runners are fast,
 * guardians are sturdy, the giant is a boss. Red snowmen are all soldiers.
 */
export type Role = 'soldier' | 'runner' | 'guardian' | 'giant';

/** Blue attackers approach in three lanes, so they do not all walk in one line. */
export type Lane = -1 | 0 | 1;

/** A reward chosen after clearing a round. It helps in the next round only. */
export type Reward = 'frost_power' | 'warm_winter' | 'crystal_shield';

/** What a mystery gift on the field does when a red snowman picks it up. */
export type GiftKind = 'speed' | 'slow' | 'shield';

export type Rect = { minX: number; maxX: number; minY: number; maxY: number };

export type SnowmanStats = {
  health: number;
  attackPower: number;
  /** Max distance (world units) at which a target can be attacked. */
  attackRange: number;
  /** Milliseconds between throws. */
  attackCooldown: number;
  /** World units per second. */
  projectileSpeed: number;
  /** World units per second (AI movement; red snowmen are dragged). */
  movementSpeed: number;
};

export type Snowman = {
  id: string;
  team: Team;
  x: number;
  y: number;
  health: number;
  maxHealth: number;
  hitCount: number;
  stats: SnowmanStats;
  status: SnowmanStatus;
  /** Ms until this snowman can throw again. */
  cooldownLeft: number;
  /** Ms until a defeated snowman respawns. */
  respawnLeft: number;
  /** Id of the enemy it is fighting, or TREE_ID while it attacks the Crystal Tree. */
  targetId: string | null;
  /** Where the AI wants this snowman to walk (blue only). */
  goal: Vec2 | null;
  /** Direction the snowman faces: 1 = right, -1 = left. */
  facing: 1 | -1;
  role: Role;
  /** Approach lane (blue only). */
  lane: Lane;
  /** Index of the spot it holds next to the tree, or null (blue only). */
  treeSlot: number | null;
  /** Ms of safety after a respawn: snowballs fly past. */
  invulnerableLeft: number;
  /** The round's boss: it must be defeated to win. */
  boss: boolean;
};

/** A blue snowman about to arrive: the spot is marked a moment before it lands. */
export type PendingSpawn = { x: number; y: number; role: Role; lane: Lane; boss: boolean; leftMs: number };

/** A mystery gift waiting on the red side. */
export type Gift = { x: number; y: number; kind: GiftKind; leftMs: number };

/** Something that happens at a set time in a round (see rounds.ts). */
export type RoundEventKind =
  | 'gift'
  | 'giant'
  | 'blizzardWarning'
  | 'blizzard'
  | 'calm'
  | 'surge'
  | 'boss';

export type RoundEvent = { atMs: number; kind: RoundEventKind };

export type Snowball = {
  id: string;
  team: Team;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  /** Thrown at the Crystal Tree. Other snowballs fly past it. */
  atTree: boolean;
  /** Remaining distance the snowball may travel before it melts. */
  travelLeft: number;
  /** Distance to the target when thrown (renderers use it to draw the throwing arc). */
  flightDistance: number;
  /** Distance flown so far. */
  traveled: number;
};

export type BattleEvent =
  | { type: 'throw'; snowmanId: string; team: Team; x: number; y: number }
  | { type: 'hit'; targetId: string; team: Team; x: number; y: number; damage: number }
  | { type: 'treeHit'; integrity: number; x: number; y: number }
  /** Red stopped an attack on the tree by blocking the snowball or knocking out the thrower. */
  | { type: 'save'; x: number; y: number }
  | { type: 'miss'; x: number; y: number }
  | { type: 'defeated'; snowmanId: string; team: Team; x: number; y: number }
  | { type: 'respawned'; snowmanId: string; team: Team; x: number; y: number }
  | { type: 'reinforcement'; snowmanId: string; x: number; y: number }
  /** A blue snowman will land here soon. */
  | { type: 'spawnWarning'; x: number; y: number; role: Role; boss: boolean }
  /** A timed round event started (blizzard, calm, surge...), or the boss overtime began. */
  | { type: 'roundEvent'; kind: RoundEventKind | 'blizzardEnd' | 'overtime' }
  | { type: 'giftSpawned'; x: number; y: number }
  | { type: 'giftCollected'; x: number; y: number; kind: GiftKind; snowmanId: string }
  | { type: 'giftExpired'; x: number; y: number }
  /** The tree's shield took a hit instead of the tree. */
  | { type: 'shieldBlock'; x: number; y: number; shieldsLeft: number }
  /** Warm Winter put a red snowman's clothes back on. */
  | { type: 'warmWinter'; snowmanId: string; x: number; y: number }
  | { type: 'end'; status: 'victory' | 'defeat' };

/** Timed effects, in ms left. */
export type Effects = {
  /** Gift: red snowmen walk faster. */
  redSpeed: number;
  /** Gift: blue snowmen walk slower. */
  blueSlow: number;
  /** Everyone walks slower in the snowstorm. */
  blizzard: number;
  /** No blue reinforcements for a short breather. */
  calm: number;
  /** Reinforcements left in a pressure surge. */
  surge: number;
};

export type GameState = {
  /** The round being played: its length and how hard blue pushes. */
  round: RoundRules;
  redSnowmen: Snowman[];
  blueSnowmen: Snowman[];
  snowballs: Snowball[];
  /** Ms of battle played so far. */
  elapsedTime: number;
  /** Ms until the next blue reinforcement attempt. */
  blueSpawnTimer: number;
  /** Ms until blue AI re-plans its targets. */
  aiPlanTimer: number;
  gameStatus: GameStatus;
  /** Blue snowmen knocked out by the red team. */
  knockouts: number;
  /** What is left of the Christmas Tree. */
  treeIntegrity: number;
  /** Ms until the tree can be hurt again. */
  treeShieldLeft: number;
  /** Red snowmen lost. */
  redLosses: number;
  nextId: number;
  /** Seeded random state (see rng.ts). */
  rngState: number;
  /** The next blue snowman to land, shown before it arrives. */
  pendingSpawn: PendingSpawn | null;
  /** Lane of the next reinforcement (cycles through the lanes). */
  laneCursor: number;
  /** Index of the next round event to run. */
  eventIndex: number;
  effects: Effects;
  gift: Gift | null;
  /** The reward chosen for this round, if any. */
  reward: Reward | null;
  /** Hits on the tree the Crystal Shield (or a gift) will absorb. */
  treeShields: number;
  /** Warm Winter: refills the first red snowman down to its last piece of clothing, once. */
  warmWinter: 'off' | 'armed' | 'used';
  /** The round's time is up but its boss still stands: beat it before overtime runs out. */
  overtime: boolean;
};
