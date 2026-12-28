import { ChatRequest, LlmClient, ModelOptions } from './llm.client';

const TIMEOUT_MS = 2 * 60 * 1000;

// Low temperature: the same review should get the same answer. The context has
// room for the prompt and a long review, and the answer is a small JSON object.
const OPTIONS: ModelOptions = { temperature: 0.1, num_ctx: 8192, num_predict: 1024 };

interface OllamaSettings {
  baseUrl: string;
  model: string;
  fetch?: typeof fetch; // replaced in tests
  timeoutMs?: number; // shortened in tests
}

export class OllamaClient implements LlmClient {
  readonly model: string;
  readonly options = OPTIONS;
  private readonly baseUrl: string;
  private readonly fetch: typeof fetch;
  private readonly timeoutMs: number;

  constructor(settings: OllamaSettings) {
    this.model = settings.model;
    this.baseUrl = settings.baseUrl.replace(/\/+$/, '');
    this.fetch = settings.fetch ?? fetch;
    this.timeoutMs = settings.timeoutMs ?? TIMEOUT_MS;
  }

  async chat({ system, user, schema }: ChatRequest): Promise<string> {
    // One signal for the whole call: it also stops the reading of the body.
    const signal = AbortSignal.timeout(this.timeoutMs);
    let response: Response;
    let body: string;
    try {
      response = await this.fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          stream: false,
          format: schema,
          options: this.options,
        }),
        signal,
      });
      body = await response.text();
    } catch (error) {
      if (signal.aborted) {
        throw new Error(`Ollama did not answer within ${this.timeoutMs / 1000} seconds.`);
      }
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`Could not reach Ollama at ${this.baseUrl}: ${reason}`);
    }

    if (!response.ok) {
      throw new Error(`Ollama returned HTTP ${response.status}: ${body.slice(0, 200)}`);
    }

    let content: unknown;
    try {
      content = JSON.parse(body)?.message?.content;
    } catch {
      content = undefined;
    }
    if (typeof content !== 'string') {
      throw new Error("Ollama's response has no message content.");
    }
    return content;
  }
}
