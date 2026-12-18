import type { GiftKind, Role, SnowmanStats } from './types.ts';

/** How each kind of blue snowman differs from a soldier (multipliers of the blue stats). */
type RoleTuning = { health: number; attackPower: number; range: number; cooldown: number; speed: number };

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
      /** Walking speed when the player sends a snowman somewhere. */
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

  /** Blue snowman kinds. Strengths are speed, range and toughness; every hit still takes one piece of clothing's worth. */
  roles: {
    soldier: { health: 1, attackPower: 1, range: 1, cooldown: 1, speed: 1 },
    /** Fast, short range, throws often. */
    runner: { health: 1, attackPower: 1, range: 0.75, cooldown: 0.85, speed: 1.75 },
    /** Slow and sturdy behind an ice shield. */
    guardian: { health: 1.5, attackPower: 1, range: 0.85, cooldown: 1.2, speed: 0.75 },
    /** The boss: big, slow, throws hard from far away. */
    giant: { health: 2.4, attackPower: 1.5, range: 1.15, cooldown: 1.5, speed: 0.75 },
  } satisfies Record<Role, RoleTuning>,

  /** A red snowman is not sent closer than this to where a teammate stands or is heading. */
  moveClearance: 46,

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
    /** At most this many blue snowmen attack the tree at once, each from its own spot. */
    maxAttackers: 3,
    /** Directions (radians, 0 = right) of the attack spots around the tree. The tree stands near the right edge. */
    slotAngles: [Math.PI - 0.8, Math.PI, Math.PI + 0.8],
    /** Blue snowmen waiting for a free spot stand this much further out. */
    queueDistance: 75,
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
    /** The landing spot is marked this long before a blue snowman arrives (ms). */
    warningMs: 900,
    /** When blue is at its cap, try again after this long instead of piling up arrivals (ms). */
    retryMs: 600,
    /** Gap between arrivals during a pressure surge (ms). */
    surgeIntervalMs: 1100,
    /** Arrivals in one surge. */
    surgeSize: 3,
    /** No arrivals for this long in a calm (ms). */
    calmMs: 6000,
  },

  /** After a respawn, snowballs fly past a red snowman for this long (ms). */
  respawnSafetyMs: 600,
  /** At most this many snowballs in the air; more throws wait. */
  maxSnowballs: 48,

  /** Round events (see rounds.ts). */
  events: {
    /** How long a blizzard lasts (ms), and how much it slows everyone. */
    blizzardMs: 5000,
    blizzardSpeed: 0.8,
    /** Round 10: with the time up and the boss still standing, red has this long to beat it (ms). */
    overtimeMs: 15_000,
  },

  /** A mystery gift on the red side, picked up when a red snowman walks onto it. */
  gift: {
    radius: 34,
    /** It melts away if nobody picks it up (ms). */
    lifetimeMs: 12_000,
    kinds: ['speed', 'slow', 'shield'] satisfies GiftKind[],
    effectMs: 4000,
    /** Red walking speed multiplier while the speed gift lasts. */
    redSpeed: 1.6,
    /** Blue walking speed multiplier while the slow gift lasts. */
    blueSlow: 0.5,
  },

  rewards: {
    /** Frost Power: red throws this many times as often. */
    frostPower: 1.15,
  },

} as const;

export type GameConfig = typeof GAME_CONFIG;
