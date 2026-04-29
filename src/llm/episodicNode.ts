import { EpNodeData } from '../types/index';
import { getLLMClient, CHAT_MODEL } from './client';
import { uuid } from '../core/utils';

export async function createEpisodicNode(
  userInput: string,
  aiResponse: string,
  activatedNodes: EpNodeData[],
): Promise<EpNodeData | null> {
  const client = getLLMClient();
  const activatedSummary = activatedNodes.slice(0, 3).map(n => n.narrative).join('；');
  const prompt = `你是自传记忆的作者。根据当前对话和已激活的记忆，判断是否需要创建一条新的记忆节点。

当前对话:
用户: "${userInput}"
助手: "${aiResponse}"

最近联想到的记忆:
${activatedSummary || '（无）'}

如果需要记忆，用以下 JSON 格式返回。如果不需要，返回 { "create": false }。
{
  "create": true,
  "narrative": "第一人称简短叙事，以'我'为主语",
  "emotional_tone": "neutral|frustrated|excited|curious|satisfied|concerned",
  "self_relevance": 0.0~1.0,
  "stability": "core|episodic|fleeting",
  "sensory": ["关键词1", "关键词2"]
}`;

  const completion = await client.chat.completions.create({
    model: CHAT_MODEL,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.7,
  });

  let json: any = {};
  try {
    json = JSON.parse(completion.choices[0].message.content ?? '{}');
  } catch { return null; }
  if (!json.create) return null;

  const { getEmbeddings } = await import('./client');
  const embedding = (await getEmbeddings([json.narrative]))[0];

  return {
    id: uuid(),
    type: 'event',
    narrative: json.narrative,
    timestamp: new Date(),
    emotionalTone: json.emotional_tone ?? 'neutral',
    selfRelevance: json.self_relevance ?? 0.5,
    stability: json.stability ?? 'episodic',
    sensory: json.sensory ?? [],
    embedding,
    groundingTags: [],
    activation: 0,
  };
}
