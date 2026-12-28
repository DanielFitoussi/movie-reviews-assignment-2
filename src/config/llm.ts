// Not part of env.ts: the evaluation needs these without the database and JWT settings.
// A function, so the variables are read after dotenv has loaded .env.
export const readOllamaConfig = (env: NodeJS.ProcessEnv = process.env) => ({
  baseUrl: env.OLLAMA_BASE_URL || 'http://localhost:11434',
  model: env.OLLAMA_MODEL || 'qwen2.5:7b',
});
