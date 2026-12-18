import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, orderRed, redDestination, startBattle, stepBattle, stepSetup } from './battle.ts';
import { GAME_CONFIG } from './config.ts';
import { createSnowman, outfitStage, TREE_ID } from './entities.ts';
import { isUnlocked, nextRound, ROUND_COUNT, ROUNDS, roundRules } from './rounds.ts';
import { applyDamage, selectTarget, updateCombat } from './systems/combat.ts';
import { planBlueAI } from './systems/ai.ts';
import { updateBlueMovement } from './systems/movement.ts';
import { updateSnowballs } from './systems/projectiles.ts';
import { BLUE_SPAWN_ZONE, distance, FIELD_RECT, isInsideRect, RED_TERRITORY } from './territory.ts';
import type { BattleEvent, GameState, Snowman, Vec2 } from './types.ts';

const { tree } = GAME_CONFIG;
const centerX = GAME_CONFIG.field.width / 2;

const first = <T>(list: T[]): T => {
  const item = list[0];
  assert.ok(item);
  return item;
};

/** A battle with only the snowmen a test places itself. */
const emptyBattle = (): GameState => {
  const state = createBattle(1);
  state.redSnowmen = [];
  state.blueSnowmen = [];
  state.blueSpawnTimer = Infinity;
  startBattle(state);
  return state;
};

const place = (state: GameState, team: 'red' | 'blue', x: number, y: number): Snowman => {
  const s = createSnowman(state, team, x, y);
  (team === 'red' ? state.redSnowmen : state.blueSnowmen).push(s);
  return s;
};

test('game initialization: four red snowmen and the blue snowmen of the round, in their own halves', () => {
  const state = createBattle(42, 4);
  assert.equal(state.round.number, 4);
  assert.equal(state.redSnowmen.length, 4);
  assert.equal(state.blueSnowmen.length, roundRules(4).initialBlue);
  assert.ok(state.redSnowmen.every((s) => s.x > centerX && s.status === 'alive'));
  assert.ok(state.blueSnowmen.every((s) => s.x < centerX && s.status === 'alive'));
  assert.equal(state.gameStatus, 'waiting');
});

/** Send a red snowman somewhere and let it walk until it stops. */
const walkTo = (state: GameState, id: string, target: Vec2): Vec2 | null => {
  const goal = orderRed(state, id, target);
  for (let i = 0; i < 400 && state.redSnowmen.some((s) => s.goal); i++) stepSetup(state, 16);
  return goal;
};

test('red movement: a red snowman sent to a spot walks there', () => {
  const state = createBattle(1);
  const red = first(state.redSnowmen);
  const p = walkTo(state, red.id, { x: 800, y: 300 });
  assert.deepEqual(p, { x: 800, y: 300 });
  assert.equal(red.x, 800);
  assert.equal(red.y, 300);
});

test('red boundary: red snowmen can never cross the center line or leave the field', () => {
  const state = createBattle(1);
  const red = first(state.redSnowmen);
  walkTo(state, red.id, { x: 10, y: -500 });
  assert.ok(red.x >= RED_TERRITORY.minX && red.x > centerX);
  assert.ok(red.y >= FIELD_RECT.minY);
  walkTo(state, red.id, { x: 5000, y: 5000 });
  assert.ok(red.x <= FIELD_RECT.maxX && red.y <= FIELD_RECT.maxY);
});

test('red selection: blue and defeated snowmen cannot be moved', () => {
  const state = createBattle(1);
  const blue = first(state.blueSnowmen);
  assert.equal(orderRed(state, blue.id, { x: 700, y: 200 }), null);
  assert.equal(blue.goal, null);

  const red = first(state.redSnowmen);
  red.status = 'defeated';
  assert.equal(orderRed(state, red.id, { x: 700, y: 200 }), null);
});

test('a red snowman sent onto a teammate stops beside it', () => {
  const state = createBattle(1);
  const [a, b] = state.redSnowmen;
  assert.ok(a && b);
  walkTo(state, a.id, { x: b.x, y: b.y });
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= GAME_CONFIG.snowmanRadius * 2);
  assert.ok(isInsideRect(a, RED_TERRITORY));
});

test('automatic targeting: nearest enemy in range, ties go to the weakest', () => {
  const state = emptyBattle();
  const red = place(state, 'red', 600, 270);
  const far = place(state, 'blue', 420, 270);
  const near = place(state, 'blue', 500, 270);
  assert.equal(selectTarget(state, red)?.id, near.id);

  // Two enemies about equally near: the one with less health is chosen.
  const twin = place(state, 'blue', 600, 172);
  near.y = 370;
  twin.health = 10;
  assert.equal(selectTarget(state, red)?.id, twin.id);

  // Nothing in range means no target, and allies are never targets.
  far.x = 30;
  near.status = 'defeated';
  twin.status = 'defeated';
  assert.equal(selectTarget(state, red), null);
  place(state, 'red', 620, 270);
  assert.equal(selectTarget(state, red), null);
});

test('automatic attack and collision: snowballs fly and hits reduce health', () => {
  const state = emptyBattle();
  const red = place(state, 'red', 600, 270);
  const blue = place(state, 'blue', 450, 270);
  blue.stats.movementSpeed = 0;
  blue.stats.attackRange = 0; // blue cannot fire back in this test

  let threw = false;
  for (let i = 0; i < 120 && blue.health === blue.maxHealth; i++) {
    const events = stepBattle(state, 16);
    threw ||= events.some((e) => e.type === 'throw' && e.snowmanId === red.id);
  }
  assert.ok(threw, 'red should throw without player input');
  assert.equal(blue.hitCount, 1);
  assert.equal(blue.health, blue.maxHealth - red.stats.attackPower);
});

test('repeated hits prevent throws until recovery without shortening a normal cooldown', () => {
  const state = emptyBattle();
  const red = place(state, 'red', 600, 270);
  const blue = place(state, 'blue', 450, 270);
  const recovery = GAME_CONFIG.combat.hitRecoveryMs;
  for (const unit of [red, blue]) {
    unit.cooldownLeft = 0;
    for (let i = 0; i < 3; i++) {
      applyDamage(state, unit, 1, []);
      updateCombat(state, recovery - 1, []);
      assert.ok(!state.snowballs.some((ball) => ball.ownerId === unit.id));
    }
    updateCombat(state, 1, []);
    assert.ok(state.snowballs.some((ball) => ball.ownerId === unit.id));
    applyDamage(state, unit, 1, []);
    assert.equal(unit.cooldownLeft, unit.stats.attackCooldown);
    state.snowballs = [];
  }
});

test('both teams count successive hits and ignore hits after defeat', () => {
  const state = emptyBattle();
  for (const unit of [place(state, 'red', 600, 270), place(state, 'blue', 450, 270)]) {
    assert.equal(unit.hitCount, 0);
    for (let hit = 1; hit <= 3; hit++) {
      applyDamage(state, unit, 5, []);
      assert.equal(unit.hitCount, hit);
      assert.equal(unit.health, unit.maxHealth - 5 * hit);
    }
    applyDamage(state, unit, unit.health, []);
    applyDamage(state, unit, 5, []);
    assert.equal(unit.hitCount, 4);
    assert.equal(unit.health, 0);
  }
});

test('defeat: a knocked-out blue snowman stops fighting, then leaves the field for good', () => {
  const state = emptyBattle();
  const red = place(state, 'red', 600, 270);
  const blue = place(state, 'blue', 450, 270);
  blue.stats.movementSpeed = 0;
  blue.stats.attackRange = 0;
  blue.health = 1;

  let defeatedAt = -1;
  for (let i = 0; i < 200 && defeatedAt < 0; i++) {
    const events = stepBattle(state, 16);
    if (events.some((e) => e.type === 'defeated')) defeatedAt = state.elapsedTime;
  }
  assert.ok(defeatedAt >= 0);
  assert.notEqual(blue.status, 'alive');
  assert.equal(state.knockouts, 1);
  assert.equal(selectTarget(state, red), null, 'defeated snowmen are not targets');

  for (let t = 0; t < GAME_CONFIG.respawn.delay + 100; t += 16) stepBattle(state, 16);
  assert.equal(blue.status, 'respawning', 'it vanished in a puff');
  assert.ok(!state.blueSnowmen.includes(blue), 'and left the field');
});

test('a knocked-out red snowman comes back at full strength, briefly safe from snowballs', () => {
  const state = emptyBattle();
  const red = place(state, 'red', 600, 270);
  red.status = 'defeated';
  red.health = 0;
  red.respawnLeft = 50;
  stepBattle(state, 64);
  assert.equal(red.status, 'alive');
  assert.equal(red.health, red.maxHealth);
  assert.ok(red.invulnerableLeft > 0);
  // A snowball thrown at it right away flies past.
  state.snowballs.push({
    id: 'x', team: 'blue', ownerId: 'b', x: red.x - 30, y: red.y, vx: 400, vy: 0, damage: 18,
    atTree: false, travelLeft: 200, flightDistance: 30, traveled: 0,
  });
  stepBattle(state, 120);
  assert.equal(red.health, red.maxHealth);
  for (let t = 0; t < GAME_CONFIG.respawnSafetyMs; t += 16) stepBattle(state, 16);
  assert.equal(red.invulnerableLeft, 0);
});

test('red respawn never happens on the blue side', () => {
  const state = emptyBattle();
  const red = place(state, 'red', 600, 270);
  red.status = 'defeated';
  red.health = 0;
  red.respawnLeft = 100;
  stepBattle(state, 200);
  assert.equal(red.status, 'alive');
  assert.ok(red.x > centerX && isInsideRect(red, RED_TERRITORY));
});

test('blue movement: blue snowmen cross the center line to reach red', () => {
  const state = emptyBattle();
  const red = place(state, 'red', 900, 270);
  red.stats.attackRange = 0;
  const blue = place(state, 'blue', 100, 270);
  for (let i = 0; i < 1500; i++) stepBattle(state, 16);
  assert.ok(blue.x > centerX, `blue should invade, got x=${blue.x}`);
});

test('blue AI spreads out around a shared target', () => {
  const state = emptyBattle();
  place(state, 'red', 700, 270);
  // Close enough to engage the red snowman.
  const blues = [0, 1, 2].map((i) => place(state, 'blue', 545, 250 + i * 20));
  planBlueAI(state);
  const goals = blues.map((b) => b.goal);
  assert.ok(goals.every((g) => g !== null));
  for (let i = 0; i < goals.length; i++) {
    for (let j = i + 1; j < goals.length; j++) {
      const a = goals[i];
      const b = goals[j];
      assert.ok(a && b);
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 30, 'goals should not overlap');
    }
  }
  updateBlueMovement(state, 16);
  assert.ok(blues.every((b) => isInsideRect(b, FIELD_RECT)));
});

test('blue spawning: only blue reinforcements appear, inside the blue spawn zone, where they were announced', () => {
  const state = createBattle(7, ROUND_COUNT);
  startBattle(state);
  for (const r of state.redSnowmen) r.stats.attackRange = 0;
  for (const b of state.blueSnowmen) b.stats.attackRange = 0;
  const initialIds = new Set(state.blueSnowmen.map((s) => s.id));

  const spawned: { x: number; y: number }[] = [];
  const warned: { x: number; y: number; at: number }[] = [];
  for (let i = 0; i < 2500 && state.gameStatus === 'playing'; i++) {
    for (const e of stepBattle(state, 16)) {
      if (e.type === 'spawnWarning') warned.push({ x: e.x, y: e.y, at: state.elapsedTime });
      if (e.type === 'reinforcement') {
        spawned.push({ x: e.x, y: e.y });
        const warning = warned.find((w) => w.x === e.x && w.y === e.y);
        assert.ok(warning, 'every arrival is announced');
        assert.ok(state.elapsedTime - warning.at >= GAME_CONFIG.spawn.warningMs - 20);
      }
    }
    const standing = state.blueSnowmen.filter((s) => s.status === 'alive').length;
    assert.ok(standing <= state.round.capEnd, `cap kept: ${standing}`);
  }
  assert.ok(spawned.length >= 2, `expected reinforcements, got ${spawned.length}`);
  assert.equal(state.redSnowmen.length, 4, 'red never gets reinforcements');
  assert.ok(spawned.every((p) => isInsideRect(p, BLUE_SPAWN_ZONE)));
  assert.ok(state.blueSnowmen.filter((s) => !initialIds.has(s.id)).length === spawned.length);
});

test('clothing shows health: a full-strength hit removes one piece at a time', () => {
  const state = emptyBattle();
  const s = place(state, 'red', 600, 270);
  const stages = [100, 76, 75, 51, 50, 26, 25, 1].map((health) => outfitStage({ ...s, health }));
  assert.deepEqual(stages, [0, 0, 1, 1, 2, 2, 3, 3]);
});

test('blue AI walks to the Crystal Tree and attacks it when no red snowman is near', () => {
  const state = emptyBattle();
  place(state, 'red', 520, 60).stats.attackRange = 0;
  const blue = place(state, 'blue', 620, 480);
  planBlueAI(state);
  assert.equal(blue.targetId, null);
  for (let i = 0; i < 1200 && state.treeIntegrity === tree.integrity; i++) stepBattle(state, 16);
  assert.equal(blue.targetId, TREE_ID);
  assert.equal(state.treeIntegrity, tree.integrity - 1);
  assert.ok(distance(blue, tree) >= tree.radius + GAME_CONFIG.snowmanRadius - 0.01);
});

test('a red snowman standing close draws blue away from the tree', () => {
  const state = emptyBattle();
  const blue = place(state, 'blue', tree.x - 120, tree.y);
  planBlueAI(state);
  assert.equal(blue.targetId, TREE_ID);
  const red = place(state, 'red', blue.x - 60, blue.y);
  planBlueAI(state);
  assert.equal(blue.targetId, red.id);
});

test('the tree loses one point per hit and is shielded for a moment afterwards', () => {
  const state = emptyBattle();
  for (const dy of [-60, 0, 60]) {
    const blue = place(state, 'blue', tree.x - 110, tree.y + dy);
    blue.cooldownLeft = 0;
  }
  let hits = 0;
  for (let t = 0; t < tree.shieldMs - 100; t += 16) {
    hits += stepBattle(state, 16).filter((e) => e.type === 'treeHit').length;
  }
  assert.equal(hits, 1);
  assert.equal(state.treeIntegrity, tree.integrity - 1);
});

test('a red snowman in the way blocks a snowball thrown at the tree', () => {
  const state = emptyBattle();
  const blue = place(state, 'blue', tree.x - 130, tree.y);
  blue.targetId = TREE_ID;
  blue.cooldownLeft = 0;
  updateCombat(state, 16, []);
  const red = place(state, 'red', tree.x - 70, tree.y);
  const events: BattleEvent[] = [];
  for (let i = 0; i < 60; i++) updateSnowballs(state, 16, events);
  assert.ok(events.some((e) => e.type === 'save'));
  assert.equal(red.hitCount, 1);
  assert.equal(state.treeIntegrity, tree.integrity);
});

test('match end: the tree standing at the end wins, a shattered tree loses', () => {
  const win = emptyBattle();
  const r = place(win, 'red', 900, 100);
  r.status = 'defeated';
  r.respawnLeft = 3000;
  stepBattle(win, 1000);
  assert.equal(win.gameStatus, 'playing', 'losing every red snowman does not end the match');
  win.elapsedTime = win.round.durationMs - 10;
  const events = stepBattle(win, 50);
  assert.equal(win.gameStatus, 'victory');
  assert.ok(events.some((e) => e.type === 'end' && e.status === 'victory'));

  const lose = emptyBattle();
  lose.treeIntegrity = 0;
  stepBattle(lose, 16);
  assert.equal(lose.gameStatus, 'defeat');
  assert.deepEqual(stepBattle(lose, 16), [], 'nothing happens after the match ends');
});

test('restart: a new battle does not share state with the old one', () => {
  const a = createBattle(3);
  startBattle(a);
  for (let i = 0; i < 300; i++) stepBattle(a, 16);
  const b = createBattle(3);
  assert.equal(b.elapsedTime, 0);
  assert.equal(b.knockouts, 0);
  assert.equal(b.snowballs.length, 0);
  assert.equal(b.blueSnowmen.length, roundRules(1).initialBlue);
  assert.notEqual(a.redSnowmen[0], b.redSnowmen[0]);
});

test('rounds: ten rounds that never get easier', () => {
  assert.equal(ROUND_COUNT, 10);
  ROUNDS.forEach((r, i) => {
    assert.equal(r.number, i + 1);
    assert.ok(r.spawnEnd.max <= r.spawnStart.max && r.spawnEnd.min <= r.spawnStart.min, `round ${r.number} speeds up`);
    assert.ok(r.capEnd >= r.capStart);
    assert.ok(r.events.every((e, k) => e.atMs < r.durationMs && e.atMs >= (r.events[k - 1]?.atMs ?? 0)), 'events in order');
    const prev = ROUNDS[i - 1];
    if (!prev) return;
    assert.ok(r.durationMs >= prev.durationMs, `round ${r.number} is not shorter`);
    assert.ok(r.capEnd >= prev.capEnd, `round ${r.number} is not less crowded`);
    assert.ok(r.blueScaleEnd >= prev.blueScaleEnd, `round ${r.number} has no weaker snowmen`);
  });
});

test('rounds: each round sets the length of the match and how tough blue is', () => {
  const easy = createBattle(1, 1);
  const hard = createBattle(1, 10);
  assert.ok(first(easy.blueSnowmen).maxHealth < first(hard.blueSnowmen).maxHealth);
  startBattle(easy);
  easy.elapsedTime = roundRules(1).durationMs - 10;
  stepBattle(easy, 50);
  assert.equal(easy.gameStatus, 'victory');
  assert.equal(roundRules(0).number, 1, 'out-of-range rounds are clamped');
  assert.equal(roundRules(99).number, ROUND_COUNT);
});

test('rounds: crystals unlock the next round, in order', () => {
  assert.equal(nextRound(0), 1);
  assert.equal(nextRound(3), 4);
  assert.equal(nextRound(ROUND_COUNT), ROUND_COUNT, 'a finished tree replays the last round');
  assert.ok(isUnlocked(4, 3));
  assert.ok(!isUnlocked(5, 3));
  assert.ok(isUnlocked(1, 0));
});

test('sent red snowmen walk there in a straight line and stop, even before the match starts', () => {
  const state = createBattle(1);
  const red = first(state.redSnowmen);
  const start = { x: red.x, y: red.y };
  const goal = orderRed(state, red.id, { x: 600, y: 120 });
  assert.ok(goal);
  stepSetup(state, 100);
  assert.ok(red.x !== start.x || red.y !== start.y, 'walks during the countdown');
  const before = distance(red, goal);
  // Each step is along the straight line to the goal: no sideways wander.
  const along = (red.y - start.y) * (goal.x - start.x) - (red.x - start.x) * (goal.y - start.y);
  assert.ok(Math.abs(along) / distance(start, goal) < 0.01);
  startBattle(state);
  for (let i = 0; i < 300 && red.goal; i++) stepBattle(state, 16);
  assert.equal(red.goal, null, 'arrives');
  assert.ok(distance(red, goal) < before);
  assert.ok(distance(red, goal) < GAME_CONFIG.snowmanRadius * 2 + 3);
});

test('sent red snowmen stay on their side and off the tree', () => {
  const state = createBattle(1);
  const red = first(state.redSnowmen);
  const across = orderRed(state, red.id, { x: 100, y: 270 });
  assert.ok(across && isInsideRect(across, RED_TERRITORY));
  const onTree = orderRed(state, red.id, { x: tree.x, y: tree.y });
  assert.ok(onTree && distance(onTree, tree) >= tree.radius + GAME_CONFIG.snowmanRadius - 0.01);
});

test('tap destinations: inside red territory, off the tree, never on a teammate or where one is heading', () => {
  const state = createBattle(1);
  const [a, b] = state.redSnowmen;
  assert.ok(a && b);
  const heading = orderRed(state, b.id, { x: 600, y: 120 });
  assert.ok(heading);
  const clear = GAME_CONFIG.moveClearance;
  // Tapping a free spot goes exactly there.
  assert.deepEqual(redDestination(state, a.id, { x: 700, y: 400 }), { x: 700, y: 400 });
  for (const target of [heading, { x: b.x, y: b.y }, { x: 100, y: 120 }, { x: tree.x, y: tree.y }]) {
    const p = redDestination(state, a.id, target);
    assert.ok(isInsideRect(p, RED_TERRITORY));
    assert.ok(distance(p, tree) >= tree.radius + GAME_CONFIG.snowmanRadius - 0.01);
    for (const r of state.redSnowmen) if (r !== a) assert.ok(distance(p, r.goal ?? r) >= clear - 0.01);
  }
  // The nearest free spot, not one far away.
  assert.ok(distance(redDestination(state, a.id, heading), heading) < clear + 13);
});
