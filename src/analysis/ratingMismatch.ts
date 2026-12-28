import { OverallSentiment } from './analysis.schema';

// On the 1-10 scale, 5 and 6 are the middle, so only clear contradictions are marked.
const NEGATIVE_MISMATCH_MIN_RATING = 7;
const POSITIVE_MISMATCH_MAX_RATING = 4;

export const computeRatingMismatch = (rating: number, sentiment: OverallSentiment): boolean => {
  if (sentiment === 'negative') return rating >= NEGATIVE_MISMATCH_MIN_RATING;
  if (sentiment === 'positive') return rating <= POSITIVE_MISMATCH_MAX_RATING;
  return false;
};
