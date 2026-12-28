// What an analyzer needs from a language model. The analyzer gets a client from
// outside, so the model server can be replaced and tests can use a mock.

export interface ChatRequest {
  system: string;
  user: string;
  schema: object; // JSON schema the answer has to follow
}

export interface ModelOptions {
  temperature: number;
  num_ctx: number; // how many tokens the model can read and write in total
  num_predict: number; // the most tokens it can write
}

export interface LlmClient {
  readonly model: string;
  readonly options: ModelOptions;
  // Returns the model's answer as text. Throws if there is no answer.
  chat(request: ChatRequest): Promise<string>;
}
