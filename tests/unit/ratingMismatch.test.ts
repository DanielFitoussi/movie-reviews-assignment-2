import { computeRatingMismatch } from '../../src/analysis/ratingMismatch';

describe('computeRatingMismatch', () => {
  it.each([7, 10])('marks negative text with rating %i', (rating) => {
    expect(computeRatingMismatch(rating, 'negative')).toBe(true);
  });

  it.each([1, 4, 5, 6])('does not mark negative text with rating %i', (rating) => {
    expect(computeRatingMismatch(rating, 'negative')).toBe(false);
  });

  it.each([1, 4])('marks positive text with rating %i', (rating) => {
    expect(computeRatingMismatch(rating, 'positive')).toBe(true);
  });

  it.each([5, 6, 7, 10])('does not mark positive text with rating %i', (rating) => {
    expect(computeRatingMismatch(rating, 'positive')).toBe(false);
  });

  it.each([1, 4, 5, 6, 7, 10])('does not mark mixed text with rating %i', (rating) => {
    expect(computeRatingMismatch(rating, 'mixed')).toBe(false);
  });
});
