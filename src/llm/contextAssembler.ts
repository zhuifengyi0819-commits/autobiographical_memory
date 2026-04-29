import { EpNodeData } from '../types/index';
import { getLLMClient, CHAT_MODEL } from './client';

export async function assembleContext(activatedNodes: EpNodeData[]): Promise<string> {
  if (activatedNodes.length === 0) return '';
  const client = getLLMClient();
  const nodeList = activatedNodes.map(n => `[${n.type} | ${n.emotionalTone}] ${n.narrative}`).join('\n');

  const prompt = `你是自传记忆的叙述者。以下是一组被当前对话激活的个人记忆片段。请将它们融合成一段连贯的第一人称叙事，只保留最相关的信息，语气自然。长度不超过 200 字。

记忆片段:
${nodeList}

融合后的叙事:`;

  const completion = await client.chat.completions.create({
    model: CHAT_MODEL,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.5,
  });

  return `[你的自传记忆]\n${completion.choices[0].message.content ?? ''}\n`;
}