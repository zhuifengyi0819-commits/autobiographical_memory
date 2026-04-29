import { getLLMClient, CHAT_MODEL } from './client';

export async function generateDreamInsight(recentNarratives: string[]): Promise<string> {
  if (recentNarratives.length === 0) return '暂无洞察。';
  const client = getLLMClient();
  const narratives = recentNarratives.slice(0, 5).map(n => `- ${n}`).join('\n');
  const prompt = `你是自传记忆的分析师。以下是一些最近产生的记忆片段，请总结出一个高层洞察（一段话，第一人称），描述用户行为模式或系统自身的发现。

${narratives}

洞察:`;

  const completion = await client.chat.completions.create({
    model: CHAT_MODEL,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.7,
  });

  return completion.choices[0].message.content?.trim() ?? '暂无洞察。';
}