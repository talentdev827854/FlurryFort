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
  initialBlueCount: 4,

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
      movementSpeed: 0,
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

  /** The Crystal Tree on the red side. Blue wins by taking all of its integrity. */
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

  spawn: {
    /** Reinforcement interval (ms) at the start of the match: random in [min, max]. */
    startInterval: { min: 6500, max: 10500 },
    /** Reinforcement interval at the end of the match. */
    endInterval: { min: 2200, max: 4000 },
    /** Max blue snowmen on the field (alive or respawning) at start / end. */
    startMaxPopulation: 6,
    endMaxPopulation: 14,
    /** Blue spawn zone as a fraction of the blue half (0 = left edge, 1 = center line). */
    zoneDepth: 0.55,
    /** Attempts to find a non-overlapping spot before skipping this spawn. */
    placementAttempts: 12,
  },

  difficulty: {
    /**
     * Newly spawned blue snowmen get health and attack power multiplied by a
     * value that grows from 1 to this over the match. Existing snowmen never change.
     */
    blueStatScaleAtEnd: 1.2,
  },

  match: {
    /** Keep the Crystal Tree standing this long (ms) to win. */
    duration: 100_000,
  },
} as const;

export type GameConfig = typeof GAME_CONFIG;
