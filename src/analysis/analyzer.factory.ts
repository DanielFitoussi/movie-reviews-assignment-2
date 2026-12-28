import { TextAnalyzer } from './analyzer';
import { RulesAnalyzer } from './rules/rules.analyzer';

const analyzers = new Map<string, () => TextAnalyzer>([['rules', () => new RulesAnalyzer()]]);

export const createAnalyzer = (version: string): TextAnalyzer => {
  const create = analyzers.get(version);
  if (!create) {
    const allowed = [...analyzers.keys()].join(', ');
    throw new Error(`Unknown ANALYZER_VERSION "${version}". Allowed values: ${allowed}.`);
  }
  return create();
};
