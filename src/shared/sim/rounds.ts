/**
 * The ten rounds of the campaign. Winning a round earns one crystal for the
 * Christmas Tree; rounds are unlocked in order.
 *
 * The curve: rounds 1-3 teach (few, weaker attackers, short matches), rounds
 * 4-7 bring steady pressure, and rounds 8-10 are long, crowded fights against
 * tougher snowmen. Each round's painted scenery is chosen in the client theme.
 */
export type SpawnWindow = { min: number; max: number };

export type RoundRules = {
  /** 1 to ROUND_COUNT. */
  number: number;
  name: string;
  /** Keep the tree standing this long (ms) to win. */
  durationMs: number;
  /** Blue snowmen on the field at the start. */
  initialBlue: number;
  /** Reinforcement interval (ms) at the start and at the end of the round: random in [min, max]. */
  spawnStart: SpawnWindow;
  spawnEnd: SpawnWindow;
  /** Max blue snowmen on the field (alive or respawning) at the start and at the end. */
  populationStart: number;
  populationEnd: number;
  /** Blue health and attack power are multiplied by a value that grows between these over the round. */
  blueScaleStart: number;
  blueScaleEnd: number;
};

export const ROUNDS = [
  {
    number: 1,
    name: 'First Snow',
    durationMs: 45_000,
    initialBlue: 3,
    spawnStart: { min: 8000, max: 11_000 },
    spawnEnd: { min: 5500, max: 7500 },
    populationStart: 4,
    populationEnd: 6,
    blueScaleStart: 0.75,
    blueScaleEnd: 0.8,
  },
  {
    number: 2,
    name: 'Snowy Valley',
    durationMs: 55_000,
    initialBlue: 3,
    spawnStart: { min: 7500, max: 10_500 },
    spawnEnd: { min: 4500, max: 6500 },
    populationStart: 5,
    populationEnd: 8,
    blueScaleStart: 0.9,
    blueScaleEnd: 1,
  },
  {
    number: 3,
    name: 'Pine Forest',
    durationMs: 60_000,
    initialBlue: 4,
    spawnStart: { min: 7000, max: 10_000 },
    spawnEnd: { min: 3500, max: 5200 },
    populationStart: 6,
    populationEnd: 10,
    blueScaleStart: 0.95,
    blueScaleEnd: 1.03,
  },
  {
    number: 4,
    name: 'Frosty Pines',
    durationMs: 70_000,
    initialBlue: 4,
    spawnStart: { min: 6800, max: 10_000 },
    spawnEnd: { min: 3000, max: 4600 },
    populationStart: 6,
    populationEnd: 11,
    blueScaleStart: 0.95,
    blueScaleEnd: 1.04,
  },
  {
    number: 5,
    name: 'Blue Peaks',
    durationMs: 75_000,
    initialBlue: 4,
    spawnStart: { min: 6800, max: 10_000 },
    spawnEnd: { min: 2800, max: 4400 },
    populationStart: 6,
    populationEnd: 12,
    blueScaleStart: 1,
    blueScaleEnd: 1.05,
  },
  {
    number: 6,
    name: 'Golden Sunrise',
    durationMs: 80_000,
    initialBlue: 4,
    spawnStart: { min: 6600, max: 10_000 },
    spawnEnd: { min: 2600, max: 4200 },
    populationStart: 6,
    populationEnd: 12,
    blueScaleStart: 1,
    blueScaleEnd: 1.08,
  },
  {
    number: 7,
    name: 'Sunrise Peaks',
    durationMs: 85_000,
    initialBlue: 4,
    spawnStart: { min: 6600, max: 10_000 },
    spawnEnd: { min: 2500, max: 4100 },
    populationStart: 6,
    populationEnd: 13,
    blueScaleStart: 1,
    blueScaleEnd: 1.1,
  },
  {
    number: 8,
    name: 'Pink Sunset',
    durationMs: 92_000,
    initialBlue: 4,
    spawnStart: { min: 6000, max: 9500 },
    spawnEnd: { min: 2200, max: 3700 },
    populationStart: 7,
    populationEnd: 13,
    blueScaleStart: 1,
    blueScaleEnd: 1.12,
  },
  {
    number: 9,
    name: 'Misty Mountains',
    durationMs: 95_000,
    initialBlue: 4,
    spawnStart: { min: 6500, max: 10_000 },
    spawnEnd: { min: 2300, max: 4000 },
    populationStart: 6,
    populationEnd: 14,
    blueScaleStart: 1,
    blueScaleEnd: 1.15,
  },
  {
    number: 10,
    name: 'Christmas Eve',
    durationMs: 100_000,
    initialBlue: 5,
    spawnStart: { min: 6500, max: 10_500 },
    spawnEnd: { min: 2200, max: 4000 },
    populationStart: 6,
    populationEnd: 14,
    blueScaleStart: 1,
    blueScaleEnd: 1.2,
  },
] as const satisfies readonly RoundRules[];

export const ROUND_COUNT = ROUNDS.length;

const FIRST_ROUND: RoundRules = ROUNDS[0];

/** The rules of round `n` (1-based). Out-of-range numbers are clamped. */
export const roundRules = (n: number): RoundRules => {
  const i = Math.min(ROUND_COUNT, Math.max(1, Math.round(n) || 1)) - 1;
  return ROUNDS[i] ?? FIRST_ROUND;
};

/** The round a player with `crystals` crystals plays next. */
export const nextRound = (crystals: number): number => Math.min(ROUND_COUNT, Math.max(0, crystals) + 1);

/** Rounds up to the next uncleared one can be played. */
export const isUnlocked = (round: number, crystals: number): boolean => round >= 1 && round <= nextRound(crystals);
