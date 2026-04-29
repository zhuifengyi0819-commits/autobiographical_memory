import OpenAI from 'openai';

// MiniMax 官方 OpenAI 兼容接口（chat completions）
let _llmClient: OpenAI | null = null;
export function getLLMClient(): OpenAI {
  if (!_llmClient) {
    _llmClient = new OpenAI({
      apiKey: 'sk-cp-Ozso8z7FTI9U0JS_AtL4rEAlDCfdSA1rvbg4p7vPoX-1oM2yckIaJT-3butFhN831S-kkILQPVd7dUEwXO7jmFhd_5Trl1lR__bEaVs0bxqcgG63TZpWCLQ',
      baseURL: 'https://api.minimaxi.com/v1',
    });
  }
  return _llmClient;
}

// 硅基流动（embedding 模型）
let _embedClient: OpenAI | null = null;
function getEmbedClient(): OpenAI {
  if (!_embedClient) {
    _embedClient = new OpenAI({
      apiKey: 'sk-zdvjopnrdcrtkksagvlktuhzmhlcpoprkbupkrxvpumavnrn',
      baseURL: 'https://api.siliconflow.cn/v1',
    });
  }
  return _embedClient;
}

export const CHAT_MODEL = 'MiniMax-M2.7';
export const EMBED_MODEL = 'BAAI/bge-m3';

export async function getEmbeddings(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const client = getEmbedClient();
  const resp = await client.embeddings.create({ model: EMBED_MODEL, input: texts });
  return resp.data.map(d => d.embedding);
}
