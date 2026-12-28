import { parseArgs } from 'node:util';

import { createAnalyzer } from '../analysis/analyzer.factory';

const SETS = ['dev', 'test'] as const;

export type EvalSet = (typeof SETS)[number];

export interface EvalOptions {
  version: string;
  set: EvalSet;
  runs: number;
}

const isEvalSet = (value: string): value is EvalSet => (SETS as readonly string[]).includes(value);

export const parseEvalArgs = (
  argv: string[],
  configuredVersion: string | undefined,
): EvalOptions => {
  // Throws on an unknown flag or a value without a flag, so a lost "--version"
  // can't silently fall back to the defaults.
  const { values } = parseArgs({
    args: argv,
    options: {
      version: { type: 'string' },
      set: { type: 'string', default: 'dev' },
      runs: { type: 'string', default: '1' },
    },
  });

  const version = values.version ?? (configuredVersion || 'rules');
  createAnalyzer(version); // throws for an unknown version

  if (!isEvalSet(values.set)) {
    throw new Error(`Unknown set "${values.set}". Allowed values: ${SETS.join(', ')}.`);
  }

  const runs = Number(values.runs);
  if (!Number.isInteger(runs) || runs < 1) {
    throw new Error(`--runs must be a whole number of at least 1, not "${values.runs}".`);
  }

  return { version, set: values.set, runs };
};
