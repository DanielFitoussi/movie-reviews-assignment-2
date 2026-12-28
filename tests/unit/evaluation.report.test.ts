import { createAnalyzer } from '../../src/analysis/analyzer.factory';
import { analyzerInfo, buildReport, formatOutput } from '../../src/evaluation/report';
import { makeAnalysis, makeResult, makeReview } from '../setup/evaluation';

const review = makeReview(
  { aspects: { acting: 'negative' }, overallSentiment: 'negative' },
  { id: 'made-up-7', text: 'SECRET TEXT, the acting was poor.' },
);
const wrong = makeAnalysis({
  aspects: { plot: ['positive', 'SECRET TEXT'] },
  overallSentiment: 'positive',
});
const runs = [[makeResult(review, wrong), makeResult(review, null)]];
const meta = { version: 'rules', date: '2026-01-01T00:00:00.000Z' };

const output = (set: 'dev' | 'test') => formatOutput(buildReport({ ...meta, set }, runs), runs);

describe('formatOutput', () => {
  it('shows every metric, with n/a for an undefined score', () => {
    const text = output('dev');

    for (const label of [
      'Aspects (all)',
      'Aspects (with an opinion)',
      'Spoiler accuracy',
      'Spoiler precision',
      'Spoiler recall',
      'Mismatch accuracy',
      'Mismatch precision',
      'Mismatch recall',
      'Overall sentiment',
      'Quotes found in the text',
      'Failures',
      'Average seconds',
      'Maximum seconds',
    ]) {
      expect(text).toContain(label);
    }
    expect(text).toMatch(/Spoiler recall\s+n\/a/);
  });

  it('shows average, lowest and highest with several runs', () => {
    const several = [runs[0], runs[0]];
    const text = formatOutput(buildReport({ ...meta, set: 'dev' }, several), several);

    expect(text).toMatch(/average\s+lowest\s+highest/);
  });

  it('lists the mistakes for dev', () => {
    const text = output('dev');

    expect(text).toContain('made-up-7 acting: expected negative, got not_mentioned');
    expect(text).toContain('made-up-7 overallSentiment: expected negative, got positive');
    expect(text).toContain('made-up-7: failed (the model crashed)');
  });

  it('prints only the table for test', () => {
    const text = output('test');

    expect(text).not.toContain('made-up-7');
    expect(text).not.toContain('the model crashed');
    expect(text).not.toContain('expected');
  });
});

describe('buildReport', () => {
  it('has the version, set, date, metrics and the answers per review', () => {
    const report = buildReport({ ...meta, set: 'dev' }, runs);

    expect(report).toMatchObject({ ...meta, set: 'dev' });
    expect(report.metrics.failures).toEqual({ average: 1, lowest: 1, highest: 1 });
    expect(report.runs[0].reviews[0]).toMatchObject({
      id: 'made-up-7',
      expected: review.expected,
      actual: { overallSentiment: 'positive', ratingMismatch: false },
    });
    expect(report.runs[0].reviews[1]).toMatchObject({ actual: null });
  });

  it('records the model, prompt version and options of an LLM version', () => {
    const info = analyzerInfo(createAnalyzer('llm-basic'));
    const report = buildReport({ ...meta, version: 'llm-basic', set: 'test', ...info }, runs);

    expect(report).toMatchObject({
      llmModel: expect.any(String),
      promptVersion: 1,
      modelOptions: { temperature: 0.1, num_ctx: 8192, num_predict: 1024 },
    });
  });

  it('records no model for rules', () => {
    const info = analyzerInfo(createAnalyzer('rules'));

    expect(JSON.parse(JSON.stringify(info))).toEqual({});
  });

  it.each(['dev', 'test'] as const)('saves no review text for %s', (set) => {
    expect(JSON.stringify(buildReport({ ...meta, set }, runs))).not.toContain('SECRET');
  });

  it('saves no error messages for test', () => {
    expect(JSON.stringify(buildReport({ ...meta, set: 'test' }, runs))).not.toContain('crashed');
  });
});
