import { redis } from '@devvit/web/server';
import type { LeaderboardEntry, PlayerRecord, ResultRequest } from '../../shared/api';
import { GAME_CONFIG } from '../../shared/sim/config';

const LEADERBOARD_KEY = 'leaderboard:knockouts';
const LEADERBOARD_SIZE = 5;
const playerKey = (username: string) => `player:${username}`;

const toInt = (value: string | undefined): number => {
  const n = Number.parseInt(value ?? '0', 10);
  return Number.isFinite(n) ? n : 0;
};

export const getRecord = async (username: string): Promise<PlayerRecord> => {
  const h = await redis.hGetAll(playerKey(username));
  return {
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
  return rows.map((row, i) => ({ rank: i + 1, username: row.member, knockouts: row.score }));
};

/**
 * Checks a result sent by the client. The battle runs in the browser, so this
 * only rejects impossible values; it cannot prove a score is genuine.
 */
export const parseResult = (body: unknown): ResultRequest | null => {
  if (typeof body !== 'object' || body === null) return null;
  const { won, knockouts, survivedMs } = body as Record<string, unknown>;
  if (typeof won !== 'boolean') return null;
  if (typeof knockouts !== 'number' || !Number.isInteger(knockouts)) return null;
  if (typeof survivedMs !== 'number' || !Number.isFinite(survivedMs)) return null;
  const maxMs = GAME_CONFIG.match.duration;
  // Generous ceiling: roughly one knockout per half second of play.
  const maxKnockouts = Math.ceil(survivedMs / 500) + 10;
  if (knockouts < 0 || knockouts > maxKnockouts) return null;
  if (survivedMs < 0 || survivedMs > maxMs + 1000) return null;
  if (won && survivedMs < maxMs - 1000) return null;
  return { won, knockouts, survivedMs: Math.round(survivedMs) };
};

/** Save a finished battle. Returns the updated record and whether it set a new best. */
export const saveResult = async (
  username: string,
  result: ResultRequest
): Promise<{ record: PlayerRecord; newBest: boolean }> => {
  const key = playerKey(username);
  const before = await getRecord(username);
  const newBest = result.knockouts > before.bestKnockouts;

  await redis.hIncrBy(key, 'games', 1);
  if (result.won) await redis.hIncrBy(key, 'wins', 1);
  const updates: Record<string, string> = {};
  if (newBest) updates.bestKnockouts = String(result.knockouts);
  if (result.survivedMs > before.bestSurvivedMs) updates.bestSurvivedMs = String(result.survivedMs);
  if (Object.keys(updates).length > 0) await redis.hSet(key, updates);
  if (newBest) await redis.zAdd(LEADERBOARD_KEY, { member: username, score: result.knockouts });

  return { record: await getRecord(username), newBest };
};
