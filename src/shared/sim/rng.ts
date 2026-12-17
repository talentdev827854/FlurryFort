import type { GameState } from './types.ts';

/** Deterministic random number in [0, 1) (mulberry32), stored in the game state. */
export const random = (state: GameState): number => {
  state.rngState = (state.rngState + 0x6d2b79f5) | 0;
  let t = state.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const randomBetween = (state: GameState, min: number, max: number): number =>
  min + (max - min) * random(state);
