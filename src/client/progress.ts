import type * as Phaser from 'phaser';
import { ROUND_COUNT } from '../shared/sim/rounds';

/**
 * Crystals on the player's Christmas Tree: one per round cleared. The server
 * keeps them for logged-in players; this browser keeps a copy, so the tree is
 * right before the server answers and still works for logged-out players.
 */
const STORAGE_KEY = 'flurryfort:crystals';
const REGISTRY_KEY = 'crystals';

const clamp = (n: number): number => Math.min(ROUND_COUNT, Math.max(0, Math.floor(n)));

const readStored = (): number => {
  try {
    return clamp(Number(window.localStorage.getItem(STORAGE_KEY)) || 0);
  } catch {
    return 0;
  }
};

export const getCrystals = (registry: Phaser.Data.DataManager): number => {
  const value: unknown = registry.get(REGISTRY_KEY);
  return typeof value === 'number' ? value : readStored();
};

export const setCrystals = (registry: Phaser.Data.DataManager, crystals: number): void => {
  const n = clamp(crystals);
  registry.set(REGISTRY_KEY, n);
  try {
    window.localStorage.setItem(STORAGE_KEY, String(n));
  } catch {
    // Storage can be blocked in an embedded frame; the registry still holds it.
  }
};

/** The round the menu offers: the next one to clear, or the one last played. */
const ROUND_KEY = 'round';

export const getSelectedRound = (registry: Phaser.Data.DataManager): number | null => {
  const value: unknown = registry.get(ROUND_KEY);
  return typeof value === 'number' ? value : null;
};

export const setSelectedRound = (registry: Phaser.Data.DataManager, round: number): void => {
  registry.set(ROUND_KEY, round);
};
