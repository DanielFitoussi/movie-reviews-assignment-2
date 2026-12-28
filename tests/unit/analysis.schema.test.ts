import { textAnalysisSchema } from '../../src/analysis/analysis.schema';

const notMentioned = { sentiment: 'not_mentioned', quote: null };

const validAnalysis = {
  aspects: {
    acting: { sentiment: 'positive', quote: 'The acting was great.' },
    plot: notMentioned,
    directing: notMentioned,
    cinematography: notMentioned,
    music: notMentioned,
  },
  spoiler: { isSpoiler: false, reason: 'No spoiler phrase was found.' },
  overallSentiment: 'positive',
};

const isValid = (value: unknown) => textAnalysisSchema.safeParse(value).success;

const withActing = (acting: unknown) => ({
  ...validAnalysis,
  aspects: { ...validAnalysis.aspects, acting },
});

describe('textAnalysisSchema', () => {
  it('accepts a valid analysis', () => {
    expect(isValid(validAnalysis)).toBe(true);
  });

  it('rejects a missing aspect', () => {
    expect(isValid(withActing(undefined))).toBe(false);
  });

  it('rejects an unknown sentiment', () => {
    expect(isValid(withActing({ sentiment: 'neutral', quote: 'ok' }))).toBe(false);
  });

  it('rejects not_mentioned as the overall sentiment', () => {
    expect(isValid({ ...validAnalysis, overallSentiment: 'not_mentioned' })).toBe(false);
  });

  it('rejects an empty spoiler reason', () => {
    expect(isValid({ ...validAnalysis, spoiler: { isSpoiler: false, reason: '' } })).toBe(false);
  });

  it('rejects a quote on an aspect that is not mentioned', () => {
    expect(isValid(withActing({ sentiment: 'not_mentioned', quote: 'Great.' }))).toBe(false);
  });

  it('rejects a mentioned aspect without a quote', () => {
    expect(isValid(withActing({ sentiment: 'positive', quote: null }))).toBe(false);
  });
});
