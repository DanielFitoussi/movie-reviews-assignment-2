import { readOllamaConfig } from '../../src/config/llm';
import { env } from '../../src/config/env';

// Importing env.ts loads .env, so this shows that .env can't override the test values.
describe('test environment', () => {
  it('never uses a real model', () => {
    expect(env.analyzerVersion).toBe('rules');
    expect(readOllamaConfig().baseUrl).toBe('http://127.0.0.1:1');
  });
});
