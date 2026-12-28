import { readOllamaConfig } from '../config/llm';
import { OllamaClient } from '../llm/ollama.client';
import { TextAnalyzer } from './analyzer';
import { LlmAnalyzer } from './llm/llm.analyzer';
import { basicPrompt } from './llm/prompts/basic.prompt';
import { fewShotPrompt } from './llm/prompts/fewShot.prompt';
import { RulesAnalyzer } from './rules/rules.analyzer';

const analyzers = new Map<string, () => TextAnalyzer>([
  ['rules', () => new RulesAnalyzer()],
  ['llm-basic', () => new LlmAnalyzer(new OllamaClient(readOllamaConfig()), basicPrompt)],
  ['llm-few-shot', () => new LlmAnalyzer(new OllamaClient(readOllamaConfig()), fewShotPrompt)],
]);

export const createAnalyzer = (version: string): TextAnalyzer => {
  const create = analyzers.get(version);
  if (!create) {
    const allowed = [...analyzers.keys()].join(', ');
    throw new Error(`Unknown ANALYZER_VERSION "${version}". Allowed values: ${allowed}.`);
  }
  return create();
};
