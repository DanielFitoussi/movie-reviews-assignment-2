import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

import { createAnalyzer } from '../analysis/analyzer.factory';
import { parseEvalArgs } from '../evaluation/args';
import { loadDataset } from '../evaluation/dataset';
import { analyzerInfo, buildReport, formatOutput } from '../evaluation/report';
import { runEvaluation } from '../evaluation/runner';

// Not config/env.ts: it requires the database and JWT settings.
dotenv.config({ quiet: true });

const RESULTS_DIR = path.join(__dirname, '..', '..', 'evals', 'results');

const main = async () => {
  const { version, set, runs } = parseEvalArgs(
    process.argv.slice(2),
    process.env.ANALYZER_VERSION,
  );
  const analyzer = createAnalyzer(version);
  const results = await runEvaluation(loadDataset(set), analyzer, runs);
  const date = new Date().toISOString();
  const report = buildReport({ version, set, date, ...analyzerInfo(analyzer) }, results);

  mkdirSync(RESULTS_DIR, { recursive: true });
  // The set comes first in the name, so test results are easy to recognize.
  // Windows doesn't allow ":" in file names.
  const file = path.join(RESULTS_DIR, `${set}-${version}-${date.replace(/:/g, '-')}.json`);
  writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);

  console.log(formatOutput(report, results));
  console.log(`\nSaved to ${path.relative(process.cwd(), file)}`);
};

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
