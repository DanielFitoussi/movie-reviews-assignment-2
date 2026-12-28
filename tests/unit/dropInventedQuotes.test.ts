import { dropInventedQuotes } from '../../src/analysis/dropInventedQuotes';
import { analysisResult } from '../setup/analyzer';

const TEXT = 'The acting was superb. The story was dull.';

describe('dropInventedQuotes', () => {
  const analysis = analysisResult('mixed', {
    acting: { sentiment: 'positive', quote: 'acting was superb' },
    plot: { sentiment: 'negative', quote: 'the plot was boring' },
  });

  it('turns an aspect with an invented quote into not_mentioned', () => {
    expect(dropInventedQuotes(analysis, TEXT).aspects.plot).toEqual({
      sentiment: 'not_mentioned',
      quote: null,
    });
  });

  it('keeps the rest of the analysis, and does not change the original', () => {
    const copy = structuredClone(analysis);
    const result = dropInventedQuotes(analysis, TEXT);

    expect(result.aspects.acting).toEqual(analysis.aspects.acting);
    expect(result.spoiler).toEqual(analysis.spoiler);
    expect(result.overallSentiment).toBe('mixed');
    expect(analysis).toEqual(copy);
  });
});
