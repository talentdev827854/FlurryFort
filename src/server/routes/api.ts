import { Hono } from 'hono';
import { reddit } from '@devvit/web/server';
import type { ErrorResponse, InitResponse, LeaderboardResponse, ResultResponse } from '../../shared/api';
import { getLeaderboard, getRecord, parseResult, saveResult } from '../core/playerService';

export const api = new Hono();

api.get('/init', async (c) => {
  try {
    const username = (await reddit.getCurrentUsername()) ?? null;
    const [record, leaderboard] = await Promise.all([
      username ? getRecord(username) : Promise.resolve(null),
      getLeaderboard(),
    ]);
    return c.json<InitResponse>({ type: 'init', username, record, leaderboard });
  } catch (error) {
    console.error('API /init failed:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Could not load player record' }, 500);
  }
});

api.get('/leaderboard', async (c) => {
  try {
    return c.json<LeaderboardResponse>({ type: 'leaderboard', leaderboard: await getLeaderboard() });
  } catch (error) {
    console.error('API /leaderboard failed:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Could not load leaderboard' }, 500);
  }
});

api.post('/result', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json<ErrorResponse>({ status: 'error', message: 'Invalid JSON' }, 400);
  }
  const result = parseResult(body);
  if (!result) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Invalid result' }, 400);
  }

  try {
    const username = await reddit.getCurrentUsername();
    if (!username) {
      // Logged-out players can play; their results just are not saved.
      return c.json<ResultResponse>({
        type: 'result',
        record: null,
        newBest: false,
        earned: false,
        leaderboard: await getLeaderboard(),
      });
    }
    const { record, newBest, earned } = await saveResult(username, result);
    return c.json<ResultResponse>({
      type: 'result',
      record,
      newBest,
      earned,
      leaderboard: await getLeaderboard(),
    });
  } catch (error) {
    console.error('API /result failed:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Could not save result' }, 500);
  }
});
