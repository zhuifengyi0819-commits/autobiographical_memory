import { EpNodeData, AssoEdgeData, MetaConfig, ActivationLogEntry } from '../types/index';
import { cosineSimilarity } from '../core/utils';

export interface SpreadingActivationResult {
  activatedNodes: EpNodeData[];
  logs: ActivationLogEntry[];
}

export function spreadingActivation(
  allNodes: EpNodeData[],
  clueVecs: number[][],
  getOutEdges: (id: string) => AssoEdgeData[],
  metaConfig: MetaConfig,
  activationLog: ActivationLogEntry[],
): SpreadingActivationResult {
  const activatedNodes: EpNodeData[] = [];
  const logs: ActivationLogEntry[] = [...activationLog];
  const actMap = new Map<string, number>();

  // 0-hop: 直接相似度
  for (const node of allNodes) {
    if (node.stability === 'core' || node.type === 'insight') continue;
    let maxSim = 0;
    for (const vec of clueVecs) {
      const sim = cosineSimilarity(node.embedding, vec);
      if (sim > maxSim) maxSim = sim;
    }
    if (maxSim > 0.05) {
      let boosted = maxSim * (node.emotionalTone !== 'neutral' ? metaConfig.emotionBoost : 1.0);
      if (node.emotionalVec) {
        const currentEmotion = { valence: 0, arousal: 0.5, dominance: 0.5 };
        const dist = Math.abs(node.emotionalVec.valence - currentEmotion.valence) +
                     Math.abs(node.emotionalVec.arousal - currentEmotion.arousal) +
                     Math.abs(node.emotionalVec.dominance - currentEmotion.dominance);
        boosted *= (1.0 + (1 - dist / 3) * 0.15);
      }
      actMap.set(node.id, boosted);
    }
  }

  // 1-hop 扩散
  for (const [nodeId, act] of actMap) {
    const edges = getOutEdges(nodeId);
    for (const edge of edges) {
      if (edge.dormancy) continue;
      const targetNode = allNodes.find(n => n.id === edge.target);
      if (!targetNode) continue;
      const newAct = act * edge.weight * (edge.causalBeta ? metaConfig.causalBoost : 1.0);
      actMap.set(edge.target, (actMap.get(edge.target) ?? 0) + newAct);
    }
  }

  // 2-hop 扩散
  for (const [nodeId, act] of actMap) {
    const edges = getOutEdges(nodeId);
    for (const edge of edges) {
      if (edge.dormancy) continue;
      const nextEdges = getOutEdges(edge.target);
      for (const nextEdge of nextEdges) {
        if (nextEdge.dormancy) continue;
        const newAct = act * edge.weight * nextEdge.weight * 0.5;
        actMap.set(nextEdge.target, (actMap.get(nextEdge.target) ?? 0) + newAct);
      }
    }
  }

  // 横向抑制：选 Top-10，再选 Top-8（排除已选节点的直接邻居）
  const sorted = [...actMap.entries()].sort((a, b) => b[1] - a[1]);
  const top10 = sorted.slice(0, 10).map(([id]) => id);

  const inhibited = new Set<string>();
  for (const id of top10) {
    inhibited.add(id);
    const edges = getOutEdges(id);
    for (const e of edges) {
      if (actMap.get(e.target)! < actMap.get(id)! * 0.3) {
        inhibited.add(e.target);
      }
    }
  }

  const top8 = [...inhibited].slice(0, 8);
  const topNodes = top8
    .map(id => allNodes.find(n => n.id === id))
    .filter((n): n is EpNodeData => n !== undefined);

  for (const n of topNodes) n.activation = actMap.get(n.id) ?? 0;
  activatedNodes.push(...topNodes);

  logs.push({ timestamp: new Date(), activatedNodeIds: top8 });
  return { activatedNodes, logs };
}
