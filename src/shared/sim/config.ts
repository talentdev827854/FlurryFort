import type { SnowmanStats } from './types.ts';

/**
 * Every tunable gameplay number lives here, so balance can be changed
 * without touching the game systems.
 *
 * World coordinates: the battlefield is FIELD.width x FIELD.height units.
 * x = 0 is the left (blue) edge, x = width is the right (red) edge.
 */
export const GAME_CONFIG = {
  initialRedCount: 4,

  field: {
    width: 960,
    height: 540,
    /** Keeps snowmen this far away from the outer boundary. */
    edgePadding: 26,
    /** Half-thickness of the center divider that red snowmen may not enter. */
    dividerHalfWidth: 6,
  },

  /** Collision radius of a snowman (world units). */
  snowmanRadius: 20,
  /** Collision radius of a snowball. */
  snowballRadius: 6,

  redTeam: {
    color: 0xe03131,
    canCrossCenter: false,
    stats: {
      health: 100,
      attackPower: 25,
      attackRange: 240,
      attackCooldown: 1100,
      projectileSpeed: 440,
      /** Walking speed when the player sends a snowman somewhere (dragging moves it at once). */
      movementSpeed: 150,
    } satisfies SnowmanStats,
  },

  blueTeam: {
    color: 0x1c7ed6,
    canCrossCenter: true,
    randomSpawning: true,
    stats: {
      health: 100,
      attackPower: 18,
      attackRange: 200,
      attackCooldown: 1400,
      projectileSpeed: 380,
      movementSpeed: 42,
    } satisfies SnowmanStats,
  },

  /** Spots a picked-up red snowman can be sent to: a grid over the red territory. */
  moveSpots: {
    columns: 7,
    rows: 7,
    /** A spot this close to a teammate (or where one is heading) is taken. */
    clearance: 46,
  },

  combat: {
    automatic: true,
    friendlyFire: false,
    /** Each impact postpones the next throw for at least this many ms. */
    hitRecoveryMs: 850,
    /** Targets whose distance differs by less than this fraction count as "equally near". */
    equalDistanceTolerance: 0.1,
    /** Snowballs fly this multiple of the thrower's range before melting. */
    projectileTravelFactor: 1.35,
  },

  respawn: {
    enabled: true,
    delay: 3000,
    /** How long a knocked-out snowman lies on the snow before it vanishes in a puff (ms). */
    fallenMs: 750,
  },

  /** The Christmas Tree on the red side. Blue wins by taking all of its integrity. */
  tree: {
    x: 868,
    y: 300,
    /** Snowmen cannot stand inside this circle. Snowballs thrown at the tree hit it here. */
    radius: 38,
    integrity: 5,
    /** Blue snowmen within this distance throw at the tree. */
    attackRange: 135,
    /** Ms between one blue snowman's throws at the tree. */
    attackCooldown: 3200,
    /** After a hit the tree cannot be hurt for this long, so a crowd cannot shatter it at once. */
    shieldMs: 1800,
    /** A red snowman this close to a blue one draws its fire away from the tree. */
    distractRange: 95,
  },

  ai: {
    /** How often blue re-plans targets (ms). Movement still updates every frame. */
    planInterval: 180,
    /** Blue stops advancing to fight red snowmen within this multiple of its attack range. */
    engageRangeFactor: 0.9,
    /** Blue tries to stand at this fraction of its attack range from its target. */
    preferredRangeFactor: 0.8,
    /** Angle (radians) between blue snowmen that surround the same target. */
    surroundSpread: 0.55,
    /** Blue snowmen push apart when closer than this. */
    separationDistance: 46,
    /** Extra planning cost per other blue already chasing the same target. */
    crowdPenalty: 90,
  },

  /** How often and how many blue snowmen arrive is set per round, in rounds.ts. */
  spawn: {
    /** Blue spawn zone as a fraction of the blue half (0 = left edge, 1 = center line). */
    zoneDepth: 0.55,
    /** Attempts to find a non-overlapping spot before skipping this spawn. */
    placementAttempts: 12,
  },

} as const;

export type GameConfig = typeof GAME_CONFIG;
