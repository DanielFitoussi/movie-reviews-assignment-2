import { TextAnalysis } from './analysis.schema';

// Every analyzer version implements this. It returns a Promise because
// later versions call a local LLM.
export interface TextAnalyzer {
  analyze(text: string): Promise<TextAnalysis>;
}
