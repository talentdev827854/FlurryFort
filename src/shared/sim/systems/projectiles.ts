import { GAME_CONFIG } from '../config.ts';
import { distance } from '../territory.ts';
import type { BattleEvent, GameState } from '../types.ts';
import { applyDamage } from './combat.ts';

const { snowmanRadius, snowballRadius, field, combat, tree } = GAME_CONFIG;
const hitDistance = snowmanRadius + snowballRadius;

/**
 * Take one integrity point, unless the tree is still recovering from the last
 * hit. A Crystal Shield takes the hit instead.
 */
const hitTree = (state: GameState, x: number, y: number, events: BattleEvent[]): void => {
  if (state.treeShieldLeft > 0 || state.treeIntegrity <= 0) {
    events.push({ type: 'miss', x, y });
    return;
  }
  if (state.treeShields > 0) {
    state.treeShields -= 1;
    state.treeShieldLeft = tree.shieldMs;
    events.push({ type: 'shieldBlock', x, y, shieldsLeft: state.treeShields });
    return;
  }
  state.treeIntegrity -= 1;
  state.treeShieldLeft = tree.shieldMs;
  events.push({ type: 'treeHit', integrity: state.treeIntegrity, x, y });
};

/**
 * Fly snowballs in a straight line. A snowball hits the first snowman of the
 * other team it touches, so a red snowman dragged out of the way dodges it, and
 * one dragged into the way of a snowball thrown at the tree blocks it.
 */
export const updateSnowballs = (state: GameState, dtMs: number, events: BattleEvent[]): void => {
  const dt = dtMs / 1000;
  state.treeShieldLeft = Math.max(0, state.treeShieldLeft - dtMs);
  const remaining = [];

  for (const ball of state.snowballs) {
    const stepX = ball.vx * dt;
    const stepY = ball.vy * dt;
    const stepLen = Math.hypot(stepX, stepY);
    // Sub-steps keep fast balls from skipping over a snowman.
    const subSteps = Math.max(1, Math.ceil(stepLen / snowballRadius));
    let hit = false;

    for (let i = 0; i < subSteps && !hit; i++) {
      ball.x += stepX / subSteps;
      ball.y += stepY / subSteps;
      ball.traveled += stepLen / subSteps;
      const victims = [...state.redSnowmen, ...state.blueSnowmen].filter(
        (s) =>
          s.status === 'alive' &&
          s.invulnerableLeft <= 0 &&
          s.id !== ball.ownerId &&
          (combat.friendlyFire || s.team !== ball.team)
      );
      const victim = victims.find((s) => distance(s, ball) <= hitDistance);
      if (victim) {
        if (ball.atTree) events.push({ type: 'save', x: ball.x, y: ball.y });
        applyDamage(state, victim, ball.damage, events);
        hit = true;
      } else if (ball.atTree && distance(ball, tree) <= tree.radius) {
        hitTree(state, ball.x, ball.y, events);
        hit = true;
      }
    }
    if (hit) continue;

    ball.travelLeft -= stepLen;
    const outside = ball.x < 0 || ball.x > field.width || ball.y < 0 || ball.y > field.height;
    if (ball.travelLeft <= 0 || outside) {
      events.push({ type: 'miss', x: ball.x, y: ball.y });
      continue;
    }
    remaining.push(ball);
  }

  state.snowballs = remaining;
};
