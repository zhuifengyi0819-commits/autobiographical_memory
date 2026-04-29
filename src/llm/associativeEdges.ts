import { EpNodeData } from '../types/index';
import { getLLMClient, CHAT_MODEL } from './client';

export async function createAssociativeEdges(
  newNode: EpNodeData,
  activatedNodes: EpNodeData[],
): Promise<Array<{
  source: string;
  target: string;
  relation: string;
  weight: number;
  causal: boolean;
  embedding: number[];
}>> {
  if (activatedNodes.length === 0) return [];
  const client = getLLMClient();
  const candidates = activatedNodes.slice(0, 3).map((n, i) => `${i}: ${n.narrative}`).join('\n');

  const prompt = `你是一个联想网络构建者。一个新记忆节点需要与已激活的记忆建立联想边。
新节点叙事: "${newNode.narrative}"
已激活记忆:
${candidates}

请为每个候选记忆判断是否应该建立边，并描述关系。用 JSON 数组输出：
[{"candidate_index": 0, "relation": "自然语言关系描述", "causal": false, "weight": 0.5~0.9}]`;

  const completion = await client.chat.completions.create({
    model: CHAT_MODEL,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.6,
  });

  let suggestions: any[] = [];
  try {
    const parsed = JSON.parse(completion.choices[0].message.content ?? '[]');
    suggestions = Array.isArray(parsed) ? parsed : (parsed.edges ?? []);
  } catch { /* ignore */ }

  const { getEmbeddings } = await import('./client');
  const edges = [];
  for (const s of suggestions) {
    const targetNode = activatedNodes[s.candidate_index];
    if (!targetNode || targetNode.id === newNode.id) continue;
    const relation = s.relation ?? '相关';
    const embedText = `关系: ${relation}，源: ${newNode.narrative}，目标: ${targetNode.narrative}`;
    const embedding = (await getEmbeddings([embedText]))[0];
    edges.push({
      source: newNode.id,
      target: targetNode.id,
      relation,
      weight: s.weight ?? 0.5,
      causal: s.causal ?? false,
      embedding,
    });
  }
  return edges;
}
