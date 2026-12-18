import { redis } from '@devvit/web/server';
import type { LeaderboardEntry, PlayerRecord, ResultRequest } from '../../shared/api';
import { nextRound, ROUND_COUNT, roundRules } from '../../shared/sim/rounds';

/** Players ranked by crystals on their tree (rounds cleared). */
const LEADERBOARD_KEY = 'leaderboard:crystals';
const LEADERBOARD_SIZE = 5;
const playerKey = (username: string) => `player:${username}`;

const toInt = (value: string | undefined): number => {
  const n = Number.parseInt(value ?? '0', 10);
  return Number.isFinite(n) ? n : 0;
};

export const getRecord = async (username: string): Promise<PlayerRecord> => {
  const h = await redis.hGetAll(playerKey(username));
  return {
    crystals: Math.min(ROUND_COUNT, toInt(h.crystals)),
    games: toInt(h.games),
    wins: toInt(h.wins),
    bestKnockouts: toInt(h.bestKnockouts),
    bestSurvivedMs: toInt(h.bestSurvivedMs),
  };
};

export const getLeaderboard = async (): Promise<LeaderboardEntry[]> => {
  const rows = await redis.zRange(LEADERBOARD_KEY, 0, LEADERBOARD_SIZE - 1, {
    by: 'rank',
    reverse: true,
  });
  return rows.map((row, i) => ({ rank: i + 1, username: row.member, crystals: row.score }));
};

/**
 * Checks a result sent by the client. The battle runs in the browser, so this
 * only rejects impossible values; it cannot prove a score is genuine.
 */
export const parseResult = (body: unknown): ResultRequest | null => {
  if (typeof body !== 'object' || body === null) return null;
  const { round, won, knockouts, survivedMs } = body as Record<string, unknown>;
  if (typeof round !== 'number' || !Number.isInteger(round) || round < 1 || round > ROUND_COUNT) return null;
  if (typeof won !== 'boolean') return null;
  if (typeof knockouts !== 'number' || !Number.isInteger(knockouts)) return null;
  if (typeof survivedMs !== 'number' || !Number.isFinite(survivedMs)) return null;
  const maxMs = roundRules(round).durationMs;
  // Generous ceiling: roughly one knockout per half second of play.
  const maxKnockouts = Math.ceil(survivedMs / 500) + 10;
  if (knockouts < 0 || knockouts > maxKnockouts) return null;
  if (survivedMs < 0 || survivedMs > maxMs + 1000) return null;
  if (won && survivedMs < maxMs - 1000) return null;
  return { round, won, knockouts, survivedMs: Math.round(survivedMs) };
};

/**
 * Save a finished battle. Winning the next uncleared round adds a crystal to the
 * player's tree; replaying an earlier round does not. Returns the updated record.
 */
export const saveResult = async (
  username: string,
  result: ResultRequest
): Promise<{ record: PlayerRecord; newBest: boolean; earned: boolean }> => {
  const key = playerKey(username);
  const before = await getRecord(username);
  const newBest = result.knockouts > before.bestKnockouts;
  const earned = result.won && before.crystals < ROUND_COUNT && result.round === nextRound(before.crystals);

  await redis.hIncrBy(key, 'games', 1);
  if (result.won) await redis.hIncrBy(key, 'wins', 1);
  const updates: Record<string, string> = {};
  if (earned) updates.crystals = String(before.crystals + 1);
  if (newBest) updates.bestKnockouts = String(result.knockouts);
  if (result.survivedMs > before.bestSurvivedMs) updates.bestSurvivedMs = String(result.survivedMs);
  if (Object.keys(updates).length > 0) await redis.hSet(key, updates);
  if (earned) await redis.zAdd(LEADERBOARD_KEY, { member: username, score: before.crystals + 1 });

  return { record: await getRecord(username), newBest, earned };
};
