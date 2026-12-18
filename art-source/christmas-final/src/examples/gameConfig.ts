export const GAME = {
  width: 960,
  height: 540,
  initialRedCount: 4,
  initialBlueCount: 4,
  redRespawnMs: 3000,
  blueSpawnMinMs: 6500,
  blueSpawnMaxMs: 10500,
  maxBlueUnits: 14,
  matchSeconds: 100,
  redAttackRange: 150,
  blueAttackRange: 145,
  snowballDamage: 25,
  snowballSpeed: 520,
  treeMaxHp: 5,
  treeAttackRange: 78,
  aiThinkMs: 180,
} as const;

export type Team = "red" | "blue";
export type OutfitStage = 0 | 1 | 2 | 3;
