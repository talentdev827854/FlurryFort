import { context, showToast } from '@devvit/web/client';
import { ROUND_COUNT } from '../../shared/sim/rounds';

export type ShareStats = { round: number; won: boolean; crystals: number; knockouts: number };

/** The game post's address, so friends can play it too. */
const postLink = (): string | null => {
  const { postId, subredditName } = context ?? {};
  if (!postId || !subredditName) return null;
  return `https://www.reddit.com/r/${subredditName}/comments/${postId.replace(/^t3_/, '')}/`;
};

/** A short, honest summary of the player's result. */
export const shareText = ({ round, won, crystals, knockouts }: ShareStats): string => {
  const head =
    won && crystals >= ROUND_COUNT
      ? `I lit all ${ROUND_COUNT} crystals on my FlurryFort Christmas Tree!`
      : won
        ? `I cleared round ${round} of FlurryFort!`
        : `I held off the blue snowmen in round ${round} of FlurryFort!`;
  const lines = [`${head} ❄️🎄`, `${crystals}/${ROUND_COUNT} crystals · ${knockouts} snowmen bonked. Can you beat it?`];
  const link = postLink();
  if (link) lines.push(link);
  return lines.join('\n');
};

/** Copy the result to the clipboard; the player decides where to paste it. */
export const shareResult = async (stats: ShareStats): Promise<void> => {
  try {
    await navigator.clipboard.writeText(shareText(stats));
    showToast('Result copied! Paste it anywhere to share.');
  } catch {
    showToast('Could not copy your result.');
  }
};
