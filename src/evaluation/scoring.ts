import { Aspect } from '../analysis/analysis.schema';
import { dropInventedQuotes } from '../analysis/dropInventedQuotes';
import { quoteAppears } from '../analysis/quoteAppears';
import { computeRatingMismatch } from '../analysis/ratingMismatch';
import { EvalReview } from './dataset';
import { ReviewResult } from './runner';

// null means the score is undefined, for example recall with no spoilers in the set.
export interface Metrics {
  aspectAccuracy: number | null;
  opinionAspectAccuracy: number | null;
  spoilerAccuracy: number | null;
  spoilerPrecision: number | null;
  spoilerRecall: number | null;
  mismatchAccuracy: number | null;
  mismatchPrecision: number | null;
  mismatchRecall: number | null;
  sentimentAccuracy: number | null;
  quotesFound: number | null;
  failures: number | null;
  avgSeconds: number | null;
  maxSeconds: number | null;
}

export interface Summary {
  average: number;
  lowest: number;
  highest: number;
}

export type MetricsSummary = Record<keyof Metrics, Summary | null>;

// What the analyzer answered, in the same shape as the expected answers.
export const actualAnswers = ({ review, analysis }: ReviewResult): EvalReview['expected'] | null => {
  if (!analysis) return null;

  // The same step the system applies before saving.
  const { aspects, spoiler, overallSentiment } = dropInventedQuotes(analysis, review.text);
  return {
    aspects: {
      acting: aspects.acting.sentiment,
      plot: aspects.plot.sentiment,
      directing: aspects.directing.sentiment,
      cinematography: aspects.cinematography.sentiment,
      music: aspects.music.sentiment,
    },
    isSpoiler: spoiler.isSpoiler,
    overallSentiment,
    ratingMismatch: computeRatingMismatch(review.rating, overallSentiment),
  };
};

export const countQuotes = ({ review, analysis }: ReviewResult) => {
  const quotes = Object.values(analysis?.aspects ?? {}).flatMap((aspect) => aspect.quote ?? []);
  return {
    returned: quotes.length,
    found: quotes.filter((quote) => quoteAppears(quote, review.text)).length,
  };
};

const ratio = (part: number, whole: number): number | null => (whole === 0 ? null : part / whole);

const share = (values: boolean[]): number | null =>
  ratio(values.filter(Boolean).length, values.length);

// Accuracy, precision and recall of a yes/no answer. A failed analysis (null)
// is wrong and misses a "yes", but it flagged nothing, so precision ignores it.
const scoreFlag = (pairs: { expected: boolean; actual: boolean | null }[]) => {
  const flagged = pairs.filter((pair) => pair.actual === true);
  const positives = pairs.filter((pair) => pair.expected);
  return {
    accuracy: share(pairs.map((pair) => pair.actual === pair.expected)),
    precision: share(flagged.map((pair) => pair.expected)),
    recall: share(positives.map((pair) => pair.actual === true)),
  };
};

export const scoreRun = (results: ReviewResult[]): Metrics => {
  const answers = results.map((result) => ({
    expected: result.review.expected,
    actual: actualAnswers(result),
  }));

  const aspects = answers.flatMap(({ expected, actual }) =>
    (Object.keys(expected.aspects) as Aspect[]).map((aspect) => ({
      expected: expected.aspects[aspect],
      correct: actual?.aspects[aspect] === expected.aspects[aspect],
    })),
  );
  const spoiler = scoreFlag(
    answers.map(({ expected, actual }) => ({
      expected: expected.isSpoiler,
      actual: actual?.isSpoiler ?? null,
    })),
  );
  const mismatch = scoreFlag(
    answers.map(({ expected, actual }) => ({
      expected: expected.ratingMismatch,
      actual: actual?.ratingMismatch ?? null,
    })),
  );
  const quotes = results.map(countQuotes);
  const seconds = results.map((result) => result.seconds);
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

  return {
    aspectAccuracy: share(aspects.map((aspect) => aspect.correct)),
    opinionAspectAccuracy: share(
      aspects.filter((aspect) => aspect.expected !== 'not_mentioned').map((a) => a.correct),
    ),
    spoilerAccuracy: spoiler.accuracy,
    spoilerPrecision: spoiler.precision,
    spoilerRecall: spoiler.recall,
    mismatchAccuracy: mismatch.accuracy,
    mismatchPrecision: mismatch.precision,
    mismatchRecall: mismatch.recall,
    sentimentAccuracy: share(
      answers.map(({ expected, actual }) => actual?.overallSentiment === expected.overallSentiment),
    ),
    quotesFound: ratio(sum(quotes.map((q) => q.found)), sum(quotes.map((q) => q.returned))),
    failures: results.filter((result) => !result.analysis).length,
    avgSeconds: ratio(sum(seconds), seconds.length),
    maxSeconds: seconds.length ? Math.max(...seconds) : null,
  };
};

// Average, lowest and highest of each metric. Runs without the score are left out.
export const summarize = (runs: Metrics[]): MetricsSummary => {
  const summary = {} as MetricsSummary;

  for (const key of Object.keys(runs[0]) as (keyof Metrics)[]) {
    const values = runs.map((run) => run[key]).filter((value): value is number => value !== null);
    summary[key] = values.length
      ? {
          average: values.reduce((total, value) => total + value, 0) / values.length,
          lowest: Math.min(...values),
          highest: Math.max(...values),
        }
      : null;
  }
  return summary;
};
