import { Clue } from '../types/index';
import { getLLMClient, CHAT_MODEL } from './client';

export async function extractClues(userInput: string): Promise<Clue[]> {
  const client = getLLMClient();
  const prompt = `你是自传记忆系统的线索提取器。
从用户的消息中提取 1~4 条关键短语，作为回忆线索。
这些线索必须是简短、具体的名词短语或动词短语，不得包含完整句子。
以 JSON 对象格式输出：{"clues": ["短语1", "短语2", ...]}

用户消息: "${userInput}"
线索:`;

  const completion = await client.chat.completions.create({
    model: CHAT_MODEL,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.2,
  });

  const content = completion.choices[0].message.content ?? '{"clues":[]}';
  let phrases: string[];
  try {
    const parsed = JSON.parse(content);
    phrases = Array.isArray(parsed) ? parsed : (parsed.clues ?? []);
  } catch {
    phrases = [userInput.slice(0, 20)];
  }
  if (phrases.length === 0) phrases = [userInput.slice(0, 20)];

  const { getEmbeddings } = await import('./client');
  const vecs = await getEmbeddings(phrases);
  return phrases.map((phrase, i) => ({ phrase, vec: vecs[i] }));
}