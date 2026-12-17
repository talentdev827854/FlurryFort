export type PlayerRecord = {
  games: number;
  wins: number;
  /** Most blue snowmen knocked out in a single battle. */
  bestKnockouts: number;
  /** Longest survival in ms. */
  bestSurvivedMs: number;
};

export type LeaderboardEntry = {
  rank: number;
  username: string;
  knockouts: number;
};

export type InitResponse = {
  type: 'init';
  username: string | null;
  record: PlayerRecord | null;
  leaderboard: LeaderboardEntry[];
};

export type ResultRequest = {
  won: boolean;
  knockouts: number;
  survivedMs: number;
};

export type ResultResponse = {
  type: 'result';
  /** Null when the player is not logged in (nothing is saved). */
  record: PlayerRecord | null;
  newBest: boolean;
  leaderboard: LeaderboardEntry[];
};

export type ErrorResponse = {
  status: 'error';
  message: string;
};
