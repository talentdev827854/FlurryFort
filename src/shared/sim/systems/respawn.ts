import { GAME_CONFIG } from '../config.ts';
import { BLUE_SPAWN_ZONE, findFreeSpot, RED_RESPAWN_ZONE } from '../territory.ts';
import type { BattleEvent, GameState } from '../types.ts';

const { respawn } = GAME_CONFIG;

/**
 * Bring knocked-out snowmen back after the respawn delay. Red returns to the
 * back of the red territory, blue to the back of the blue territory.
 */
export const updateRespawn = (state: GameState, dtMs: number, events: BattleEvent[]): void => {
  if (!respawn.enabled) return;
  for (const s of [...state.redSnowmen, ...state.blueSnowmen]) {
    if (s.status === 'alive') continue;
    s.respawnLeft -= dtMs;
    if (s.status === 'defeated' && s.respawnLeft <= respawn.delay - respawn.fallenMs) {
      s.status = 'respawning';
    }
    if (s.respawnLeft > 0) continue;

    const zone = s.team === 'red' ? RED_RESPAWN_ZONE : BLUE_SPAWN_ZONE;
    const spot = findFreeSpot(state, zone, 12);
    if (!spot) {
      // Crowded: try again shortly.
      s.respawnLeft = 200;
      continue;
    }
    s.x = spot.x;
    s.y = spot.y;
    s.health = s.maxHealth;
    s.hitCount = 0;
    s.status = 'alive';
    s.cooldownLeft = s.stats.attackCooldown * 0.5;
    s.targetId = null;
    s.goal = null;
    events.push({ type: 'respawned', snowmanId: s.id, team: s.team, x: s.x, y: s.y });
  }
};
