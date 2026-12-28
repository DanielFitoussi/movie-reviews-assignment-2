// Made-up examples for the evaluation tests. Nothing here comes from evals/data.
import { Aspect, TextAnalysis } from '../../src/analysis/analysis.schema';
import { EvalReview } from '../../src/evaluation/dataset';
import { ReviewResult } from '../../src/evaluation/runner';

type Sentiment = TextAnalysis['aspects'][Aspect]['sentiment'];
type Expected = EvalReview['expected'];

const ASPECTS: Aspect[] = ['acting', 'plot', 'directing', 'cinematography', 'music'];

export const makeReview = (
  expected: Partial<Omit<Expected, 'aspects'>> & { aspects?: Partial<Expected['aspects']> } = {},
  review: Partial<Omit<EvalReview, 'expected'>> = {},
): EvalReview => ({
  id: 'made-up-1',
  rating: 5,
  text: 'The acting was great.',
  ...review,
  expected: {
    isSpoiler: false,
    overallSentiment: 'mixed',
    ratingMismatch: false,
    ...expected,
    aspects: {
      acting: 'not_mentioned',
      plot: 'not_mentioned',
      directing: 'not_mentioned',
      cinematography: 'not_mentioned',
      music: 'not_mentioned',
      ...expected.aspects,
    },
  },
});

interface AnalysisOptions {
  aspects?: Partial<Record<Aspect, [Sentiment, string]>>; // sentiment and quote
  isSpoiler?: boolean;
  overallSentiment?: TextAnalysis['overallSentiment'];
}

export const makeAnalysis = (options: AnalysisOptions = {}): TextAnalysis => {
  const aspects = Object.fromEntries(
    ASPECTS.map((aspect) => {
      const found = options.aspects?.[aspect];
      return [
        aspect,
        found
          ? { sentiment: found[0], quote: found[1] }
          : { sentiment: 'not_mentioned', quote: null },
      ];
    }),
  ) as TextAnalysis['aspects'];

  return {
    aspects,
    spoiler: { isSpoiler: options.isSpoiler ?? false, reason: 'Made up.' },
    overallSentiment: options.overallSentiment ?? 'mixed',
  };
};

export const makeResult = (
  review: EvalReview,
  analysis: TextAnalysis | null,
  seconds = 1,
): ReviewResult => ({
  review,
  analysis,
  seconds,
  ...(analysis ? {} : { error: 'the model crashed' }),
});
