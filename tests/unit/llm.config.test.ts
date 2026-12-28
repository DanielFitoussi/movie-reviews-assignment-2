import { readOllamaConfig } from '../../src/config/llm';

describe('readOllamaConfig', () => {
  it('has defaults', () => {
    expect(readOllamaConfig({})).toEqual({
      baseUrl: 'http://localhost:11434',
      model: 'qwen2.5:7b',
    });
  });

  it('reads the environment variables', () => {
    const env = { OLLAMA_BASE_URL: 'http://other:1', OLLAMA_MODEL: 'small' };

    expect(readOllamaConfig(env)).toEqual({ baseUrl: 'http://other:1', model: 'small' });
  });
});
