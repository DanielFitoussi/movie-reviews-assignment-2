import { Aspect } from '../analysis/analysis.schema';
import { TextAnalyzer } from '../analysis/analyzer';
import { ModelOptions } from '../llm/llm.client';
import { EvalSet } from './args';
import { ReviewResult } from './runner';
import { actualAnswers, countQuotes, Metrics, scoreRun, summarize, Summary } from './scoring';

interface ReportMeta {
  version: string;
  set: EvalSet;
  date: string;
  // Only for the versions that use a model.
  llmModel?: string;
  promptVersion?: number;
  modelOptions?: ModelOptions;
}

// Saved with the scores, so each one can be traced to its model and prompt.
export const analyzerInfo = ({ llmModel, promptVersion, modelOptions }: TextAnalyzer) => ({
  llmModel,
  promptVersion,
  modelOptions,
});

// The object saved as JSON. It holds no review text and no quotes (they are
// copied from the text), and for test no error messages, which could quote it.
export const buildReport = (meta: ReportMeta, runs: ReviewResult[][]) => ({
  ...meta,
  metrics: summarize(runs.map(scoreRun)),
  runs: runs.map((results) => ({
    metrics: scoreRun(results),
    reviews: results.map((result) => ({
      id: result.review.id,
      expected: result.review.expected,
      actual: actualAnswers(result),
      quotes: countQuotes(result),
      seconds: result.seconds,
      ...(meta.set === 'dev' && result.error ? { error: result.error } : {}),
    })),
  })),
});

export type Report = ReturnType<typeof buildReport>;

const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
const count = (value: number) => String(Number(value.toFixed(2)));
const seconds = (value: number) => value.toFixed(4);

const ROWS: [keyof Metrics, string, (value: number) => string][] = [
  ['aspectAccuracy', 'Aspects (all)', percent],
  ['opinionAspectAccuracy', 'Aspects (with an opinion)', percent],
  ['spoilerAccuracy', 'Spoiler accuracy', percent],
  ['spoilerPrecision', 'Spoiler precision', percent],
  ['spoilerRecall', 'Spoiler recall', percent],
  ['mismatchAccuracy', 'Mismatch accuracy', percent],
  ['mismatchPrecision', 'Mismatch precision', percent],
  ['mismatchRecall', 'Mismatch recall', percent],
  ['sentimentAccuracy', 'Overall sentiment', percent],
  ['quotesFound', 'Quotes found in the text', percent],
  ['failures', 'Failures', count],
  ['avgSeconds', 'Average seconds', seconds],
  ['maxSeconds', 'Maximum seconds', seconds],
];

const formatTable = (report: Report): string => {
  const several = report.runs.length > 1;
  const line = (label: string, cells: string[]) =>
    label.padEnd(28) + cells.map((cell) => cell.padStart(9)).join('');

  const cells = (summary: Summary | null, format: (value: number) => string) => {
    if (!summary) return several ? ['n/a', 'n/a', 'n/a'] : ['n/a'];
    const { average, lowest, highest } = summary;
    return (several ? [average, lowest, highest] : [average]).map(format);
  };

  return [
    line('Metric', several ? ['average', 'lowest', 'highest'] : ['score']),
    ...ROWS.map(([key, label, format]) => line(label, cells(report.metrics[key], format))),
  ].join('\n');
};

const listMistakes = (results: ReviewResult[]): string[] =>
  results.flatMap((result) => {
    const { id, expected } = result.review;
    const actual = actualAnswers(result);
    if (!actual) return [`${id}: failed (${result.error})`];

    const fields: [string, unknown, unknown][] = [
      ...(Object.keys(expected.aspects) as Aspect[]).map(
        (aspect): [string, unknown, unknown] => [
          aspect,
          expected.aspects[aspect],
          actual.aspects[aspect],
        ],
      ),
      ['isSpoiler', expected.isSpoiler, actual.isSpoiler],
      ['overallSentiment', expected.overallSentiment, actual.overallSentiment],
      ['ratingMismatch', expected.ratingMismatch, actual.ratingMismatch],
    ];
    const mistakes = fields
      .filter(([, wanted, got]) => wanted !== got)
      .map(([field, wanted, got]) => `${id} ${field}: expected ${wanted}, got ${got}`);

    const quotes = countQuotes(result);
    const invented = quotes.returned - quotes.found;
    if (invented > 0) mistakes.push(`${id}: ${invented} quote(s) not found in the text`);
    return mistakes;
  });

// What is printed. The test set gets the table only, so its reviews stay unseen.
export const formatOutput = (report: Report, runs: ReviewResult[][]): string => {
  const header = `Version: ${report.version}, set: ${report.set}, runs: ${runs.length}`;
  const output = [header, '', formatTable(report)];

  if (report.set === 'dev') {
    runs.forEach((results, i) => {
      const mistakes = listMistakes(results);
      output.push('', runs.length > 1 ? `Mistakes in run ${i + 1}:` : 'Mistakes:');
      output.push(...(mistakes.length ? mistakes : ['none']));
    });
  }
  return output.join('\n');
};
