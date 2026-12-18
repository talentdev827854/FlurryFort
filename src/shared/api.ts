export type PlayerRecord = {
  /** Rounds cleared, which is also the number of crystals on the player's Christmas Tree (0-10). */
  crystals: number;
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
  crystals: number;
};

export type InitResponse = {
  type: 'init';
  username: string | null;
  record: PlayerRecord | null;
  leaderboard: LeaderboardEntry[];
};

export type ResultRequest = {
  /** The round played (1-10). */
  round: number;
  won: boolean;
  knockouts: number;
  survivedMs: number;
};

export type ResultResponse = {
  type: 'result';
  /** Null when the player is not logged in (nothing is saved). */
  record: PlayerRecord | null;
  newBest: boolean;
  /** This win cleared the next round and added a crystal to the tree. */
  earned: boolean;
  leaderboard: LeaderboardEntry[];
};

export type LeaderboardResponse = {
  type: 'leaderboard';
  leaderboard: LeaderboardEntry[];
};

export type ErrorResponse = {
  status: 'error';
  message: string;
};
