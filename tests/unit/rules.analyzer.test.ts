import { textAnalysisSchema } from '../../src/analysis/analysis.schema';
import { RulesAnalyzer } from '../../src/analysis/rules/rules.analyzer';

const analyze = (text: string) => new RulesAnalyzer().analyze(text);

const notMentioned = { sentiment: 'not_mentioned', quote: null };

describe('RulesAnalyzer aspects', () => {
  it.each([
    ['acting', 'The acting was great.', 'positive'],
    ['plot', 'The story was boring.', 'negative'],
    ['directing', 'The direction was superb.', 'positive'],
    ['cinematography', 'The visuals were ugly.', 'negative'],
    ['music', 'I loved the soundtrack.', 'positive'],
  ] as const)('detects %s', async (aspect, text, sentiment) => {
    const { aspects } = await analyze(text);

    expect(aspects[aspect]).toEqual({ sentiment, quote: text });
  });

  it('quotes the exact sentence where the match was found', async () => {
    const { aspects } = await analyze(
      'I saw it on Friday. The acting was GREAT, honestly!  Then I went home.',
    );

    expect(aspects.acting.quote).toBe('The acting was GREAT, honestly!');
  });

  it('leaves aspects that are not mentioned without a quote', async () => {
    const { aspects } = await analyze('The acting was great.');

    expect(aspects.plot).toEqual(notMentioned);
    expect(aspects.music).toEqual(notMentioned);
  });

  it('treats an aspect named without an opinion as not mentioned', async () => {
    const { aspects } = await analyze('The plot is about a war and the acting was great.');

    expect(aspects.plot).toEqual(notMentioned);
    expect(aspects.acting.sentiment).toBe('positive');
  });

  it.each([
    ['The acting was not good.', 'negative'],
    ["The acting wasn't bad.", 'positive'],
    ['The acting wasn’t bad.', 'positive'], // curly apostrophe
    ['No, the acting was great.', 'positive'], // "No," answers something, it negates nothing
  ])('handles negation in "%s"', async (text, sentiment) => {
    const { aspects } = await analyze(text);

    expect(aspects.acting.sentiment).toBe(sentiment);
  });

  it.each([
    'The acting was great but the plot was boring.',
    'The acting was great, the plot boring.',
    'The acting was great and the plot was boring.',
  ])('gives two aspects their own sentiment in "%s"', async (text) => {
    const { aspects } = await analyze(text);

    expect(aspects.acting.sentiment).toBe('positive');
    expect(aspects.plot.sentiment).toBe('negative');
  });

  it('shares one opinion between the aspects of a list', async () => {
    const { aspects } = await analyze('The acting, the music and the plot were great.');

    expect(aspects.acting.sentiment).toBe('positive');
    expect(aspects.music.sentiment).toBe('positive');
    expect(aspects.plot.sentiment).toBe('positive');
  });

  it('marks an aspect with both opinions as mixed and keeps the first quote', async () => {
    const { aspects } = await analyze('The music was beautiful. Later the music got annoying.');

    expect(aspects.music).toEqual({ sentiment: 'mixed', quote: 'The music was beautiful.' });
  });
});

describe('RulesAnalyzer overall sentiment', () => {
  it.each([
    ['A great film.', 'positive'],
    ['A terrible film.', 'negative'],
    ['Great, superb, brilliant, wonderful, but boring.', 'positive'], // 4 vs 1
    ['Terrible, awful, horrible, dull, but beautiful.', 'negative'], // 1 vs 4
    ['Great and superb, but boring.', 'positive'], // 2 vs 1
    ['Great but boring.', 'mixed'], // 1 vs 1
    ['I watched it on Friday.', 'mixed'], // no sentiment words
  ])('reads "%s" as %s', async (text, sentiment) => {
    expect((await analyze(text)).overallSentiment).toBe(sentiment);
  });
});

describe('RulesAnalyzer spoiler', () => {
  it('flags a spoiler phrase and names it', async () => {
    const { spoiler } = await analyze('It turns out the butler did it.');

    expect(spoiler).toEqual({
      isSpoiler: true,
      reason: 'The review contains the spoiler phrase "turns out".',
    });
  });

  it('does not flag a review without one', async () => {
    const { spoiler } = await analyze('The ending was great.');

    expect(spoiler).toEqual({ isSpoiler: false, reason: 'No spoiler phrase was found.' });
  });
});

describe('RulesAnalyzer output', () => {
  it.each(['', 'The acting was great but the plot was not good. The killer is the cook.'])(
    'passes the schema for "%s"',
    async (text) => {
      expect(textAnalysisSchema.safeParse(await analyze(text)).success).toBe(true);
    },
  );
});
