import { createOpenAICompatible } from '@ai-sdk/openai-compatible';

const ollamaBaseUrl = process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434/v1';

export const ollama = createOpenAICompatible({
  name: 'ollama',
  baseURL: ollamaBaseUrl,
  headers: {},
});

// Model helpers - use these throughout the app
export function getDefaultModel() {
  return ollama(process.env.DEFAULT_MODEL ?? 'gemma4:e4b');
}

export function getFastModel() {
  return ollama(process.env.FAST_MODEL ?? 'gemma4:e4b');
}
