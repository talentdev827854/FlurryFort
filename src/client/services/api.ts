import type { InitResponse, LeaderboardResponse, ResultRequest, ResultResponse } from '../../shared/api';

/** Give up on a request after this long, so the game never waits on a slow network. */
const TIMEOUT_MS = 6000;

const request = async <T>(url: string, init?: RequestInit): Promise<T> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: T = await res.json();
    return data;
  } finally {
    clearTimeout(timer);
  }
};

/** Player record and leaderboard. Null if the server cannot be reached (the game still works). */
export const fetchInit = async (): Promise<InitResponse | null> => {
  try {
    return await request<InitResponse>('/api/init');
  } catch (error) {
    console.error('FlurryFort: could not load player record', error);
    return null;
  }
};

/** Null if the server cannot be reached. */
export const submitResult = async (result: ResultRequest): Promise<ResultResponse | null> => {
  try {
    return await request<ResultResponse>('/api/result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result),
    });
  } catch (error) {
    console.error('FlurryFort: could not save result', error);
    return null;
  }
};

/** Just the leaderboard, for the results card's retry. Null if the server cannot be reached. */
export const fetchLeaderboard = async (): Promise<LeaderboardResponse | null> => {
  try {
    return await request<LeaderboardResponse>('/api/leaderboard');
  } catch (error) {
    console.error('FlurryFort: could not load leaderboard', error);
    return null;
  }
};
