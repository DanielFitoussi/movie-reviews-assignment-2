import { createAnalyzer } from '../../src/analysis/analyzer.factory';

describe('createAnalyzer', () => {
  it('returns a working analyzer for "rules"', async () => {
    const analysis = await createAnalyzer('rules').analyze('The acting was great.');

    expect(analysis.aspects.acting.sentiment).toBe('positive');
  });

  it.each(['gpt', 'toString'])('throws a clear error for "%s"', (version) => {
    expect(() => createAnalyzer(version)).toThrow(
      `Unknown ANALYZER_VERSION "${version}". Allowed values: rules.`,
    );
  });
});
