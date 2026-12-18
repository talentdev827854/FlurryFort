/**
 * Tests for the gameplay upgrade (docs/upgrade-kit): tree attack spots, lanes,
 * the wave director, blue snowman kinds, round events, gifts, rewards and the
 * final boss.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, orderRed, overtimeLeft, startBattle, stepBattle } from './battle.ts';
import { GAME_CONFIG } from './config.ts';
import { createSnowman, roleStats, TREE_ID } from './entities.ts';
import { ROUNDS, roundRules } from './rounds.ts';
import { planBlueAI } from './systems/ai.ts';
import { speedFactor } from './systems/events.ts';
import { blueCap, reinforcementStats } from './systems/spawn.ts';
import { distance, isInsideRect, RED_TERRITORY } from './territory.ts';
import type { BattleEvent, GameState, Reward, Snowman } from './types.ts';

const { tree, field } = GAME_CONFIG;

const battle = (round = 1, reward: Reward | null = null): GameState => {
  const state = createBattle(5, round, reward);
  startBattle(state);
  return state;
};

/** A started battle with no snowmen and no reinforcements. */
const emptyBattle = (round = 1, reward: Reward | null = null): GameState => {
  const state = battle(round, reward);
  state.redSnowmen = [];
  state.blueSnowmen = [];
  state.blueSpawnTimer = Infinity;
  return state;
};

const place = (state: GameState, team: 'red' | 'blue', x: number, y: number): Snowman => {
  const s = createSnowman(state, team, x, y);
  (team === 'red' ? state.redSnowmen : state.blueSnowmen).push(s);
  return s;
};

const run = (state: GameState, ms: number, until: () => boolean = () => false): BattleEvent[] => {
  const events: BattleEvent[] = [];
  for (let t = 0; t < ms && state.gameStatus === 'playing' && !until(); t += 16) events.push(...stepBattle(state, 16));
  return events;
};

const treeAttackers = (state: GameState): Snowman[] =>
  state.blueSnowmen.filter((s) => s.status === 'alive' && s.targetId === TREE_ID);

test('at most three blue snowmen attack the tree, each from its own spot, and they do not pile up', () => {
  const state = emptyBattle();
  for (let i = 0; i < 12; i++) {
    const b = place(state, 'blue', tree.x - 150 - (i % 4) * 30, 120 + i * 28);
    b.stats.attackRange = 0;
  }
  for (let t = 0; t < 8000; t += 16) {
    stepBattle(state, 16);
    assert.ok(treeAttackers(state).length <= tree.maxAttackers);
  }
  const attackers = treeAttackers(state);
  assert.equal(attackers.length, tree.maxAttackers);
  assert.equal(new Set(attackers.map((s) => s.treeSlot)).size, tree.maxAttackers, 'one spot each');
  const blues = state.blueSnowmen;
  for (let i = 0; i < blues.length; i++) {
    for (let j = i + 1; j < blues.length; j++) {
      const a = blues[i];
      const b = blues[j];
      assert.ok(a && b);
      assert.ok(distance(a, b) > GAME_CONFIG.snowmanRadius * 1.4, 'no two blue snowmen on top of each other');
    }
  }
});

test('a tree spot is freed when its attacker is knocked out, and a waiting snowman takes it', () => {
  const state = emptyBattle();
  for (let i = 0; i < 5; i++) place(state, 'blue', tree.x - 160, 160 + i * 50).stats.attackRange = 0;
  run(state, 6000);
  const [gone] = treeAttackers(state);
  assert.ok(gone);
  const slot = gone.treeSlot;
  gone.status = 'defeated';
  gone.health = 0;
  gone.treeSlot = null;
  gone.targetId = null;
  run(state, 5000);
  assert.equal(treeAttackers(state).length, tree.maxAttackers);
  assert.ok(state.blueSnowmen.some((s) => s !== gone && s.treeSlot === slot));
});

test('blue snowmen far from the tree walk up their own lane', () => {
  const state = emptyBattle();
  const lanes = ([-1, 0, 1] as const).map((lane) => {
    const b = place(state, 'blue', 60, field.height / 2);
    b.lane = lane;
    return b;
  });
  planBlueAI(state);
  const ys = lanes.map((b) => b.goal?.y ?? NaN);
  assert.ok((ys[0] ?? 0) < (ys[1] ?? 0) && (ys[1] ?? 0) < (ys[2] ?? 0), `lanes apart: ${ys.join(', ')}`);
});

test('the wave director keeps to the round cap and does not pile up arrivals', () => {
  const state = battle(2);
  for (const s of [...state.redSnowmen, ...state.blueSnowmen]) s.stats.attackRange = 0;
  let maxStanding = 0;
  let warnings = 0;
  for (let t = 0; t < state.round.durationMs - 100; t += 16) {
    for (const e of stepBattle(state, 16)) if (e.type === 'spawnWarning') warnings += 1;
    const standing = state.blueSnowmen.filter((s) => s.status === 'alive').length + (state.pendingSpawn ? 1 : 0);
    assert.ok(standing <= Math.max(blueCap(state), state.round.initialBlue), `over the cap: ${standing}`);
    maxStanding = Math.max(maxStanding, standing);
  }
  assert.ok(warnings >= 1);
  assert.ok(maxStanding <= state.round.capEnd);
});

test('flanking rounds bring reinforcements along the top and bottom edges only', () => {
  const state = battle(8);
  for (const s of [...state.redSnowmen, ...state.blueSnowmen]) s.stats.attackRange = 0;
  const ys: number[] = [];
  for (const e of run(state, 40_000)) if (e.type === 'spawnWarning') ys.push(e.y);
  assert.ok(ys.length >= 3);
  for (const y of ys) assert.ok(Math.abs(y - field.height / 2) > field.height * 0.15, `edge lane, got y=${y}`);
});

test('blue snowman kinds: runners are fast, guardians sturdy, the giant is a slow heavy hitter', () => {
  const soldier = roleStats('soldier');
  const runner = roleStats('runner');
  const guardian = roleStats('guardian');
  const giant = roleStats('giant');
  assert.ok(runner.movementSpeed > soldier.movementSpeed && runner.attackRange < soldier.attackRange);
  assert.ok(guardian.health > soldier.health && guardian.movementSpeed < soldier.movementSpeed);
  assert.ok(giant.health > guardian.health && giant.attackPower > soldier.attackPower);
  assert.ok(giant.movementSpeed < soldier.movementSpeed);
  const state = battle(7);
  assert.ok(reinforcementStats(state, 'guardian').health >= guardian.health * state.round.blueScaleStart - 1);
  // Kinds only appear from the round that introduces them.
  const first = (role: string) => ROUNDS.find((r) => r.introduces === role)?.number ?? 99;
  for (const r of ROUNDS) {
    if (r.number < first('runner')) assert.equal(r.runners, 0);
    if (r.number < first('guardian')) assert.equal(r.guardians, 0);
  }
});

test('the Snow Giant round sends one giant, announced before it lands', () => {
  const state = battle(5);
  for (const s of [...state.redSnowmen, ...state.blueSnowmen]) s.stats.attackRange = 0;
  const events = run(state, state.round.durationMs - 200);
  const warning = events.find((e) => e.type === 'spawnWarning' && e.role === 'giant');
  assert.ok(warning);
  assert.equal(state.blueSnowmen.filter((s) => s.role === 'giant').length, 1);
});

test('blizzard: everyone walks slower for a few seconds, after a warning', () => {
  const state = battle(6);
  const events = run(state, 30_000);
  const kinds = events.flatMap((e) => (e.type === 'roundEvent' ? [e.kind] : []));
  assert.deepEqual(kinds.slice(0, 3), ['blizzardWarning', 'blizzard', 'blizzardEnd']);
  state.effects.blizzard = 1000;
  assert.equal(speedFactor(state, 'red'), GAME_CONFIG.events.blizzardSpeed);
  assert.equal(speedFactor(state, 'blue'), GAME_CONFIG.events.blizzardSpeed);
  assert.ok(speedFactor(battle(4), 'blue') > 1, 'ice makes everyone faster');
});

test('Last Stand: no arrivals during a calm, then a quick surge', () => {
  const state = battle(9);
  for (const s of [...state.redSnowmen, ...state.blueSnowmen]) s.stats.attackRange = 0;
  const calm = state.round.events.find((e) => e.kind === 'calm');
  assert.ok(calm);
  run(state, calm.atMs + 50 - state.elapsedTime);
  state.pendingSpawn = null;
  const during = run(state, GAME_CONFIG.spawn.calmMs - 200).filter((e) => e.type === 'spawnWarning');
  assert.equal(during.length, 0);
  assert.ok(run(state, 6000).some((e) => e.type === 'roundEvent' && e.kind === 'surge'));
});

test('mystery gift: lands on the red side and a red snowman walking onto it picks it up', () => {
  const state = battle(3);
  run(state, 13_000, () => state.gift !== null);
  const gift = state.gift;
  assert.ok(gift);
  assert.ok(isInsideRect(gift, RED_TERRITORY));
  gift.kind = 'shield';
  const red = state.redSnowmen.find((s) => s.status === 'alive');
  assert.ok(red);
  orderRed(state, red.id, gift);
  const events = run(state, 6000, () => state.gift === null);
  run(state, 16);
  assert.equal(state.gift, null);
  assert.ok([...events].some((e) => e.type === 'giftCollected') || state.treeShields === 1);
  assert.equal(state.treeShields, 1);
});

test('an unclaimed gift melts away', () => {
  const state = emptyBattle(3);
  state.gift = { x: 600, y: 100, kind: 'speed', leftMs: 100 };
  const events = run(state, 200);
  assert.ok(events.some((e) => e.type === 'giftExpired'));
  assert.equal(state.gift, null);
});

test('rewards: each helps in the round it was chosen for, and only once', () => {
  const plain = battle(4);
  const frost = battle(4, 'frost_power');
  const red = (s: GameState) => s.redSnowmen[0]?.stats.attackCooldown ?? 0;
  assert.ok(Math.abs(red(plain) / red(frost) - GAME_CONFIG.rewards.frostPower) < 0.01);
  assert.equal(plain.treeShields, 0);
  assert.equal(plain.warmWinter, 'off');

  const shield = emptyBattle(4, 'crystal_shield');
  for (const dy of [-60, 60]) place(shield, 'blue', tree.x - 110, tree.y + dy).cooldownLeft = 0;
  const events = run(shield, 6000, () => shield.treeIntegrity < tree.integrity);
  assert.ok(events.some((e) => e.type === 'shieldBlock'), 'the shield takes the first hit');
  assert.equal(shield.treeShields, 0);
  assert.equal(shield.treeIntegrity, tree.integrity - 1, 'later hits count again');
});

test('Warm Winter dresses the first red snowman down to its last piece of clothing, once', () => {
  const state = emptyBattle(4, 'warm_winter');
  const a = place(state, 'red', 700, 200);
  const b = place(state, 'red', 700, 400);
  const blue = place(state, 'blue', 500, 300);
  blue.stats.attackRange = 0;
  const hit = (s: Snowman) =>
    state.snowballs.push({
      id: `x${state.snowballs.length}${state.elapsedTime}`, team: 'blue', ownerId: blue.id, x: s.x - 30, y: s.y,
      vx: 400, vy: 0, damage: 26, atTree: false, travelLeft: 60, flightDistance: 30, traveled: 0,
    });
  const events: BattleEvent[] = [];
  for (let i = 0; i < 3; i++) {
    hit(a);
    events.push(...run(state, 200));
  }
  assert.equal(a.health, a.maxHealth, 'refilled at its last piece');
  assert.equal(state.warmWinter, 'used');
  assert.equal(events.filter((e) => e.type === 'warmWinter').length, 1);
  for (let i = 0; i < 3; i++) {
    hit(b);
    run(state, 200);
  }
  assert.ok(b.health < b.maxHealth * 0.3, 'only once');
});

/** Nobody throws, so only the clock and the boss decide the round. */
const runPeacefully = (state: GameState, ms: number): BattleEvent[] => {
  const events: BattleEvent[] = [];
  for (let t = 0; t < ms && state.gameStatus === 'playing'; t += 16) {
    for (const s of [...state.redSnowmen, ...state.blueSnowmen]) s.stats.attackRange = 0;
    events.push(...stepBattle(state, 16));
  }
  return events;
};

test('final round: the boss must be beaten; time up with the boss standing starts a short overtime', () => {
  const state = battle(10);
  const events = runPeacefully(state, state.round.durationMs + 100);
  assert.ok(events.some((e) => e.type === 'spawnWarning' && e.boss));
  const boss = state.blueSnowmen.find((s) => s.boss);
  assert.ok(boss);
  assert.equal(state.gameStatus, 'playing', 'no win while the boss stands');
  assert.ok(state.overtime && overtimeLeft(state) > 0);
  assert.ok(events.some((e) => e.type === 'roundEvent' && e.kind === 'overtime'));
  assert.ok(!runPeacefully(state, 2000).some((e) => e.type === 'spawnWarning'), 'no reinforcements in overtime');
  assert.deepEqual(
    state.blueSnowmen.filter((s) => s.status === 'alive').map((s) => s.id),
    [boss.id],
    'a boss-only fight'
  );
  boss.status = 'defeated';
  boss.health = 0;
  run(state, 50);
  assert.equal(state.gameStatus, 'victory');
});

test('final round: overtime running out loses', () => {
  const state = battle(10);
  runPeacefully(state, state.round.durationMs + GAME_CONFIG.events.overtimeMs + 500);
  assert.equal(state.gameStatus, 'defeat');
  assert.ok(state.treeIntegrity > 0, 'lost on time, not by the tree');
});

test('a tree shattered on the last moment loses, even when the time is up', () => {
  const state = emptyBattle(9);
  state.elapsedTime = state.round.durationMs - 5;
  state.treeIntegrity = 1;
  place(state, 'blue', tree.x - 110, tree.y);
  state.snowballs.push({
    id: 'last', team: 'blue', ownerId: 'b0', x: tree.x - tree.radius - 4, y: tree.y, vx: 400, vy: 0,
    damage: 18, atTree: true, travelLeft: 100, flightDistance: 10, traveled: 0,
  });
  stepBattle(state, 16);
  assert.equal(state.gameStatus, 'defeat');
  assert.equal(roundRules(9).boss, false);
});
