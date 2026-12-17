import type { InitResponse, ResultRequest, ResultResponse } from '../shared/api';

/** Player record and leaderboard. Null if the server cannot be reached (the game still works). */
export const fetchInit = async (): Promise<InitResponse | null> => {
  try {
    const res = await fetch('/api/init');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as InitResponse;
  } catch (error) {
    console.error('FlurryFort: could not load player record', error);
    return null;
  }
};

export const submitResult = async (result: ResultRequest): Promise<ResultResponse | null> => {
  try {
    const res = await fetch('/api/result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as ResultResponse;
  } catch (error) {
    console.error('FlurryFort: could not save result', error);
    return null;
  }
};
