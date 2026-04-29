import OpenAI from 'openai';

// LLM client (MiniMax)
let _llmClient: OpenAI | null = null;
export function getLLMClient(): OpenAI {
  if (!_llmClient) {
    const apiKey = process.env.LLM_API_KEY;
    if (!apiKey) throw new Error('LLM_API_KEY environment variable is not set');
    _llmClient = new OpenAI({
      apiKey,
      baseURL: process.env.LLM_BASE_URL ?? 'https://api.minimaxi.com/v1',
    });
  }
  return _llmClient;
}

// Embedding client (siliconflow)
let _embedClient: OpenAI | null = null;
function getEmbedClient(): OpenAI {
  if (!_embedClient) {
    const apiKey = process.env.EMBED_API_KEY;
    if (!apiKey) throw new Error('EMBED_API_KEY environment variable is not set');
    _embedClient = new OpenAI({
      apiKey,
      baseURL: process.env.EMBED_BASE_URL ?? 'https://api.siliconflow.cn/v1',
    });
  }
  return _embedClient;
}

export const CHAT_MODEL = process.env.LLM_MODEL ?? 'MiniMax-M2.7';
export const EMBED_MODEL = process.env.EMBED_MODEL ?? 'BAAI/bge-m3';

export async function getEmbeddings(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const client = getEmbedClient();
  const resp = await client.embeddings.create({ model: EMBED_MODEL, input: texts });
  return resp.data.map(d => d.embedding);
}
