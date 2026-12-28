import { randomUUID } from 'node:crypto';
import { z } from 'zod';

import { LlmClient } from '../../llm/llm.client';
import { TextAnalysis, textAnalysisSchema } from '../analysis.schema';
import { TextAnalyzer } from '../analyzer';
import { Prompt } from './prompts/prompt';

// Generated from the Zod schema, so the model is asked for what we validate.
const answerSchema = z.toJSONSchema(textAnalysisSchema);

// The review is untrusted. A random tag means its text can't fake the closing
// tag, and the text itself stays unchanged, so quotes can be copied from it.
const buildUserMessage = (text: string): string => {
  const tag = `review-${randomUUID()}`;
  return `<${tag}>\n${text}\n</${tag}>`;
};

// One call to a language model per review, with no retry. The prompt is the
// only difference between the LLM versions.
export class LlmAnalyzer implements TextAnalyzer {
  constructor(
    private readonly client: LlmClient,
    private readonly prompt: Prompt,
  ) {}

  get llmModel() {
    return this.client.model;
  }

  get promptVersion() {
    return this.prompt.version;
  }

  get modelOptions() {
    return this.client.options;
  }

  async analyze(text: string): Promise<TextAnalysis> {
    const content = await this.client.chat({
      system: this.prompt.system,
      user: buildUserMessage(text),
      schema: answerSchema,
    });

    let answer: unknown;
    try {
      answer = JSON.parse(content);
    } catch {
      // Not the original message: it quotes the answer, which can quote the review.
      throw new Error("The model's answer is not valid JSON.");
    }
    return textAnalysisSchema.parse(answer);
  }
}
