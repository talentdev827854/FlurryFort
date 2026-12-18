import { GAME_CONFIG } from '../config.ts';
import { findFreeSpot, RED_RESPAWN_ZONE } from '../territory.ts';
import type { BattleEvent, GameState } from '../types.ts';

const { respawn, respawnSafetyMs } = GAME_CONFIG;

/** A knocked-out blue snowman leaves the field this long after it vanished in a puff (ms). */
const BLUE_GONE_MS = 400;

/**
 * Knocked-out snowmen lie in the snow for a moment, then vanish in a puff.
 * Red ones come back after the respawn delay at the back of the red territory,
 * briefly safe from snowballs. Blue ones leave for good: new blue snowmen only
 * arrive through the wave director (spawn.ts).
 */
export const updateRespawn = (state: GameState, dtMs: number, events: BattleEvent[]): void => {
  for (const s of state.redSnowmen) s.invulnerableLeft = Math.max(0, s.invulnerableLeft - dtMs);
  if (!respawn.enabled) return;

  for (const s of [...state.redSnowmen, ...state.blueSnowmen]) {
    if (s.status === 'alive') continue;
    s.respawnLeft -= dtMs;
    if (s.status === 'defeated' && s.respawnLeft <= respawn.delay - respawn.fallenMs) {
      s.status = 'respawning';
    }
  }
  state.blueSnowmen = state.blueSnowmen.filter(
    (s) => s.status !== 'respawning' || s.respawnLeft > respawn.delay - respawn.fallenMs - BLUE_GONE_MS
  );

  for (const s of state.redSnowmen) {
    if (s.status === 'alive' || s.respawnLeft > 0) continue;
    const spot = findFreeSpot(state, RED_RESPAWN_ZONE, 12);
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
    s.invulnerableLeft = respawnSafetyMs;
    s.targetId = null;
    s.goal = null;
    events.push({ type: 'respawned', snowmanId: s.id, team: s.team, x: s.x, y: s.y });
  }
};
