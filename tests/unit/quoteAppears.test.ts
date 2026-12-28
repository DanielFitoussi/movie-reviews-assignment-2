import { quoteAppears } from '../../src/analysis/quoteAppears';

const TEXT = 'The acting was superb. The story kept me guessing.';

describe('quoteAppears', () => {
  it('finds a quote copied from the review', () => {
    expect(quoteAppears('acting was superb', TEXT)).toBe(true);
  });

  it('rejects a quote that is not in the review', () => {
    expect(quoteAppears('acting was great', TEXT)).toBe(false);
  });

  it('is case-sensitive', () => {
    expect(quoteAppears('the acting was superb', TEXT)).toBe(false);
  });
});
