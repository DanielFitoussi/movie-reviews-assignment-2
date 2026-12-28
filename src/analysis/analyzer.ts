import { ModelOptions } from '../llm/llm.client';
import { TextAnalysis } from './analysis.schema';

// Every analyzer version implements this. It returns a Promise because
// later versions call a local LLM.
export interface TextAnalyzer {
  // Set only by the versions that use a model.
  readonly llmModel?: string;
  readonly promptVersion?: number;
  readonly modelOptions?: ModelOptions;
  analyze(text: string): Promise<TextAnalysis>;
}
