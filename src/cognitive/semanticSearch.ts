import { EpNodeData } from '../types/index';
import { cosineSimilarity } from '../core/utils';
import { getEmbeddings } from '../llm/client';
import { VectorIndex } from './vectorIndex';

export async function semanticSearch(
  nodes: EpNodeData[],
  query: string,
  topK: number = 5,
  vectorIndex?: VectorIndex
): Promise<Array<{ node: EpNodeData; score: number }>> {
  if (nodes.length === 0) return [];
  const [queryEmbedding] = await getEmbeddings([query]);

  // Filter archived nodes first
  const activeNodes = nodes.filter(n => n.stability !== 'archived');

  // If vectorIndex is provided, use ANN search
  if (vectorIndex) {
    // Build index from active nodes
    const indexEntries = activeNodes.map(n => ({ id: n.id, embedding: n.embedding }));
    vectorIndex.build(indexEntries);

    // Search the index
    const searchResults = vectorIndex.search(queryEmbedding, topK);

    // Map results back to nodes with scores
    const nodeMap = new Map(activeNodes.map(n => [n.id, n]));
    return searchResults
      .map(r => {
        const node = nodeMap.get(r.id);
        return node ? { node, score: r.score } : null;
      })
      .filter((r): r is { node: EpNodeData; score: number } => r !== null);
  }

  // Fall back to brute-force search
  const scored = activeNodes
    .map(n => ({ node: n, score: cosineSimilarity(n.embedding, queryEmbedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
  return scored;
}