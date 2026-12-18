/**
 * The ten rounds of the campaign. Winning a round earns one crystal for the
 * Christmas Tree; rounds are unlocked in order.
 *
 * Each round has a theme with one new idea (runners, a gift, ice, a giant, a
 * blizzard, guardians, flanking lanes, pressure surges, the final boss), so the
 * campaign stays varied. Rounds 1-3 teach, 4-7 bring steady pressure, 8-10 are
 * tense. Each round's painted scenery is chosen in the client theme.
 */
import type { Role, RoundEvent } from './types.ts';

export type SpawnWindow = { min: number; max: number };

export type RoundRules = {
  /** 1 to ROUND_COUNT. */
  number: number;
  name: string;
  /** One line that tells the player what is new in this round. */
  tagline: string;
  /** Keep the tree standing this long (ms) to win. */
  durationMs: number;
  /** Blue snowmen on the field at the start. */
  initialBlue: number;
  /** Reinforcement interval (ms) at the start and at the end of the round: random in [min, max]. */
  spawnStart: SpawnWindow;
  spawnEnd: SpawnWindow;
  /** Most blue snowmen on the field at once, at the start and at the end of the round. */
  capStart: number;
  capEnd: number;
  /** Blue health and attack power are multiplied by a value that grows between these over the round. */
  blueScaleStart: number;
  blueScaleEnd: number;
  /** Share of reinforcements that are runners and guardians (the rest are soldiers). */
  runners: number;
  guardians: number;
  /** Everyone's walking speed is multiplied by this (ice makes it faster). */
  speedFactor: number;
  /** Reinforcements come only along the top and bottom edges. */
  flank: boolean;
  /** A boss arrives; the round is only won once it is defeated. */
  boss: boolean;
  /** Timed events, in order. */
  events: readonly RoundEvent[];
  /** A kind of blue snowman this round shows the player for the first time. */
  introduces: Role | null;
};

export const ROUNDS = [
  {
    number: 1,
    name: 'First Snow',
    tagline: 'Training day: your snowmen throw by themselves.',
    durationMs: 30_000,
    initialBlue: 4,
    spawnStart: { min: 1800, max: 2400 },
    spawnEnd: { min: 1300, max: 1800 },
    capStart: 5,
    capEnd: 6,
    blueScaleStart: 0.8,
    blueScaleEnd: 0.85,
    runners: 0,
    guardians: 0,
    speedFactor: 1,
    flank: false,
    boss: false,
    events: [],
    introduces: null,
  },
  {
    number: 2,
    name: 'Frost Attack',
    tagline: 'Watch out for speedy runners!',
    durationMs: 35_000,
    initialBlue: 4,
    spawnStart: { min: 1600, max: 2100 },
    spawnEnd: { min: 1200, max: 1600 },
    capStart: 5,
    capEnd: 7,
    blueScaleStart: 0.9,
    blueScaleEnd: 0.95,
    runners: 0.2,
    guardians: 0,
    speedFactor: 1,
    flank: false,
    boss: false,
    events: [],
    introduces: 'runner',
  },
  {
    number: 3,
    name: 'Christmas Gifts',
    tagline: 'A mystery gift lands on your side: walk a snowman onto it!',
    durationMs: 40_000,
    initialBlue: 4,
    spawnStart: { min: 1500, max: 2000 },
    spawnEnd: { min: 1100, max: 1500 },
    capStart: 6,
    capEnd: 8,
    blueScaleStart: 0.95,
    blueScaleEnd: 1.05,
    runners: 0.2,
    guardians: 0,
    speedFactor: 1,
    flank: false,
    boss: false,
    events: [{ atMs: 12_000, kind: 'gift' }],
    introduces: null,
  },
  {
    number: 4,
    name: 'Frozen Lake',
    tagline: 'Slippery ice: everyone moves faster.',
    durationMs: 45_000,
    initialBlue: 4,
    spawnStart: { min: 1400, max: 1900 },
    spawnEnd: { min: 1000, max: 1400 },
    capStart: 6,
    capEnd: 9,
    blueScaleStart: 1,
    blueScaleEnd: 1.1,
    runners: 0.2,
    guardians: 0,
    speedFactor: 1.15,
    flank: false,
    boss: false,
    events: [],
    introduces: null,
  },
  {
    number: 5,
    name: 'Snow Giant',
    tagline: 'A Snow Giant stomps in halfway through!',
    durationMs: 50_000,
    initialBlue: 4,
    spawnStart: { min: 1350, max: 1850 },
    spawnEnd: { min: 950, max: 1300 },
    capStart: 6,
    capEnd: 9,
    blueScaleStart: 1.05,
    blueScaleEnd: 1.15,
    runners: 0.2,
    guardians: 0,
    speedFactor: 1,
    flank: false,
    boss: false,
    events: [{ atMs: 20_000, kind: 'giant' }],
    introduces: 'giant',
  },
  {
    number: 6,
    name: 'Blizzard',
    tagline: 'A blizzard will slow everyone down.',
    durationMs: 55_000,
    initialBlue: 4,
    spawnStart: { min: 1300, max: 1750 },
    spawnEnd: { min: 900, max: 1200 },
    capStart: 7,
    capEnd: 10,
    blueScaleStart: 1.1,
    blueScaleEnd: 1.2,
    runners: 0.2,
    guardians: 0,
    speedFactor: 1,
    flank: false,
    boss: false,
    events: [{ atMs: 21_000, kind: 'blizzardWarning' }, { atMs: 23_000, kind: 'blizzard' }],
    introduces: null,
  },
  {
    number: 7,
    name: 'Crystal Guardians',
    tagline: 'Sturdy guardians join the attack.',
    durationMs: 60_000,
    initialBlue: 4,
    spawnStart: { min: 1250, max: 1700 },
    spawnEnd: { min: 850, max: 1150 },
    capStart: 7,
    capEnd: 11,
    blueScaleStart: 1.15,
    blueScaleEnd: 1.25,
    runners: 0.15,
    guardians: 0.3,
    speedFactor: 1,
    flank: false,
    boss: false,
    events: [],
    introduces: 'guardian',
  },
  {
    number: 8,
    name: 'Midnight Battle',
    tagline: 'They come along the top and bottom edges!',
    durationMs: 65_000,
    initialBlue: 4,
    spawnStart: { min: 1200, max: 1600 },
    spawnEnd: { min: 800, max: 1100 },
    capStart: 8,
    capEnd: 12,
    blueScaleStart: 1.2,
    blueScaleEnd: 1.3,
    runners: 0.25,
    guardians: 0.2,
    speedFactor: 1,
    flank: true,
    boss: false,
    events: [],
    introduces: null,
  },
  {
    number: 9,
    name: 'Last Stand',
    tagline: 'Two big pushes are coming. Hold on!',
    durationMs: 70_000,
    initialBlue: 4,
    spawnStart: { min: 1150, max: 1550 },
    spawnEnd: { min: 780, max: 1050 },
    capStart: 8,
    capEnd: 13,
    blueScaleStart: 1.22,
    blueScaleEnd: 1.3,
    runners: 0.25,
    guardians: 0.25,
    speedFactor: 1,
    flank: false,
    boss: false,
    events: [{ atMs: 22_000, kind: 'calm' }, { atMs: 28_000, kind: 'surge' }, { atMs: 45_000, kind: 'calm' }, { atMs: 51_000, kind: 'surge' }],
    introduces: null,
  },
  {
    number: 10,
    name: 'Christmas Miracle',
    tagline: 'Defeat the giant boss to light the tree!',
    durationMs: 90_000,
    initialBlue: 4,
    spawnStart: { min: 1100, max: 1500 },
    spawnEnd: { min: 750, max: 1000 },
    capStart: 8,
    capEnd: 13,
    blueScaleStart: 1.1,
    blueScaleEnd: 1.3,
    runners: 0.25,
    guardians: 0.25,
    speedFactor: 1,
    flank: false,
    boss: true,
    events: [{ atMs: 45_000, kind: 'boss' }],
    introduces: null,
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
