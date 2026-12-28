import { scoreRun, summarize } from '../../src/evaluation/scoring';
import { makeAnalysis, makeResult, makeReview } from '../setup/evaluation';

// A review with a spoiler and a mismatch (negative text, rating 9).
const badReview = makeReview(
  {
    aspects: { acting: 'negative' },
    isSpoiler: true,
    overallSentiment: 'negative',
    ratingMismatch: true,
  },
  { rating: 9, text: 'The acting was awful.' },
);
const badAnalysis = makeAnalysis({
  aspects: { acting: ['negative', 'acting was awful'] },
  isSpoiler: true,
  overallSentiment: 'negative',
});
// A review with no opinion, no spoiler and no mismatch.
const plainReview = makeReview();
const plainAnalysis = makeAnalysis();

describe('scoreRun', () => {
  it('gives a perfect analyzer 100%', () => {
    const metrics = scoreRun([
      makeResult(badReview, badAnalysis),
      makeResult(plainReview, plainAnalysis),
    ]);

    expect(metrics).toMatchObject({
      aspectAccuracy: 1,
      opinionAspectAccuracy: 1,
      spoilerAccuracy: 1,
      spoilerPrecision: 1,
      spoilerRecall: 1,
      mismatchAccuracy: 1,
      mismatchPrecision: 1,
      mismatchRecall: 1,
      sentimentAccuracy: 1,
      quotesFound: 1,
      failures: 0,
    });
  });

  it('separates the aspects with an opinion from all aspects', () => {
    const metrics = scoreRun([makeResult(badReview, makeAnalysis())]);

    expect(metrics.aspectAccuracy).toBe(4 / 5);
    expect(metrics.opinionAspectAccuracy).toBe(0);
  });

  it('counts mixed instead of positive as wrong', () => {
    const review = makeReview({ aspects: { music: 'positive' }, overallSentiment: 'positive' });
    const analysis = makeAnalysis({ aspects: { music: ['mixed', 'great'] } });

    const metrics = scoreRun([makeResult(review, analysis)]);

    expect(metrics.opinionAspectAccuracy).toBe(0);
    expect(metrics.sentimentAccuracy).toBe(0);
  });

  it('computes spoiler accuracy, precision and recall', () => {
    const spoiler = makeReview({ isSpoiler: true });
    const flagged = makeAnalysis({ isSpoiler: true });

    const metrics = scoreRun([
      makeResult(spoiler, flagged), // found
      makeResult(spoiler, plainAnalysis), // missed
      makeResult(spoiler, plainAnalysis), // missed
      makeResult(plainReview, flagged), // false alarm
      makeResult(plainReview, plainAnalysis), // correct "no"
    ]);

    expect(metrics.spoilerAccuracy).toBe(2 / 5);
    expect(metrics.spoilerPrecision).toBe(1 / 2);
    expect(metrics.spoilerRecall).toBe(1 / 3);
  });

  it('computes the rating mismatch from the rating and the returned sentiment', () => {
    const negative = makeAnalysis({ overallSentiment: 'negative' });
    const lowRating = makeReview({}, { rating: 2 });

    const metrics = scoreRun([
      makeResult(badReview, negative), // rating 9: found
      makeResult(badReview, plainAnalysis), // missed
      makeResult(lowRating, negative), // rating 2: correct "no"
      makeResult(makeReview({}, { rating: 8 }), negative), // false alarm
    ]);

    expect(metrics.mismatchAccuracy).toBe(2 / 4);
    expect(metrics.mismatchPrecision).toBe(1 / 2);
    expect(metrics.mismatchRecall).toBe(1 / 2);
  });

  it('counts the quotes that really appear in the text', () => {
    const analysis = makeAnalysis({
      aspects: { acting: ['negative', 'was awful'], plot: ['negative', 'invented words'] },
    });

    expect(scoreRun([makeResult(badReview, analysis)]).quotesFound).toBe(1 / 2);
  });

  it('scores an aspect with an invented quote as not_mentioned', () => {
    const analysis = makeAnalysis({ aspects: { acting: ['negative', 'invented words'] } });

    const metrics = scoreRun([makeResult(badReview, analysis)]);

    expect(metrics.opinionAspectAccuracy).toBe(0);
    expect(metrics.quotesFound).toBe(0); // still counted on the original answer
  });

  it('has no quote score when no quotes were returned', () => {
    expect(scoreRun([makeResult(plainReview, plainAnalysis)]).quotesFound).toBeNull();
  });

  it('has no recall when the set has no spoilers', () => {
    const metrics = scoreRun([makeResult(plainReview, plainAnalysis)]);

    expect(metrics.spoilerRecall).toBeNull();
    expect(metrics.spoilerAccuracy).toBe(1);
  });

  it('has no precision when nothing was flagged', () => {
    const metrics = scoreRun([makeResult(badReview, plainAnalysis)]);

    expect(metrics.spoilerPrecision).toBeNull();
  });

  it('counts a failed analysis as wrong, not as skipped', () => {
    const metrics = scoreRun([makeResult(badReview, badAnalysis), makeResult(badReview, null)]);

    expect(metrics).toMatchObject({
      aspectAccuracy: 1 / 2,
      opinionAspectAccuracy: 1 / 2,
      spoilerAccuracy: 1 / 2,
      spoilerRecall: 1 / 2,
      spoilerPrecision: 1,
      mismatchAccuracy: 1 / 2,
      mismatchRecall: 1 / 2,
      sentimentAccuracy: 1 / 2,
      failures: 1,
    });
  });

  it('counts a failure as wrong even when the expected answer is "no"', () => {
    const metrics = scoreRun([makeResult(plainReview, null)]);

    expect(metrics.spoilerAccuracy).toBe(0);
    expect(metrics.mismatchAccuracy).toBe(0);
    expect(metrics.spoilerPrecision).toBeNull();
  });

  it('copes with every analysis failing', () => {
    const metrics = scoreRun([makeResult(badReview, null)]);

    expect(metrics).toMatchObject({
      aspectAccuracy: 0,
      spoilerRecall: 0,
      spoilerPrecision: null,
      quotesFound: null,
      failures: 1,
    });
  });

  it('computes the average and maximum seconds, failures included', () => {
    const metrics = scoreRun([
      makeResult(plainReview, plainAnalysis, 1),
      makeResult(plainReview, null, 5),
    ]);

    expect(metrics.avgSeconds).toBe(3);
    expect(metrics.maxSeconds).toBe(5);
  });
});

describe('summarize', () => {
  const perfect = scoreRun([makeResult(badReview, badAnalysis)]);
  const failed = scoreRun([makeResult(badReview, null)]);

  it('gives the average, lowest and highest over the runs', () => {
    expect(summarize([perfect, failed, perfect]).aspectAccuracy).toEqual({
      average: 2 / 3,
      lowest: 0,
      highest: 1,
    });
  });

  it('leaves out runs where a score is undefined', () => {
    expect(summarize([perfect, failed]).quotesFound).toEqual({
      average: 1,
      lowest: 1,
      highest: 1,
    });
  });

  it('gives null when no run has the score', () => {
    expect(summarize([failed, failed]).spoilerPrecision).toBeNull();
  });
});
