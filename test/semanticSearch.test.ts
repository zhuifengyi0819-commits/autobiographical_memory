import { describe, it, expect, vi, beforeEach } from 'vitest';
import { semanticSearch } from '../src/cognitive/semanticSearch';
import { BinningVectorIndex } from '../src/cognitive/vectorIndex';
import { EpNodeData } from '../src/types';

function makeNode(id: string, narrative: string, embedding: number[]): EpNodeData {
  return {
    id,
    type: 'event',
    narrative,
    timestamp: new Date(),
    emotionalTone: 'neutral',
    selfRelevance: 0.5,
    stability: 'episodic',
    sensory: [],
    embedding,
    groundingTags: [],
    activation: 0,
  };
}

describe('semanticSearch with VectorIndex', () => {
  // Mock getEmbeddings to avoid real API calls
  beforeEach(() => {
    vi.mock('../src/llm/client', () => ({
      getEmbeddings: vi.fn().mockResolvedValue([[0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]]),
    }));
  });

  it('should use vector index when provided', async () => {
    const nodes = [
      makeNode('n1', 'Python 编程', [0.9, 0, 0, 0, 0, 0, 0, 0]),
      makeNode('n2', 'JavaScript 编程', [0, 0.9, 0, 0, 0, 0, 0, 0]),
      makeNode('n3', '天气很好', [0, 0, 0.9, 0, 0, 0, 0, 0]),
    ];
    const index = new BinningVectorIndex(8, 64);
    // Build index with only non-archived nodes
    for (const node of nodes) {
      index.insert(node.id, node.embedding);
    }
    
    const results = await semanticSearch(nodes, '编程语言', 2, index);
    expect(results.length).toBe(2);
    // Should find Python or JavaScript related nodes (they are in different bins but neighbor bins may include both)
  });

  it('should fall back to brute-force when no index provided', async () => {
    const nodes = [
      makeNode('n1', 'Python 编程', [0.9, 0, 0, 0, 0, 0, 0, 0]),
      makeNode('n2', 'JavaScript 编程', [0, 0.9, 0, 0, 0, 0, 0, 0]),
    ];
    const results = await semanticSearch(nodes, 'Python', 1);
    expect(results.length).toBe(1);
    expect(results[0].node.id).toBe('n1');
  });

  it('should filter archived nodes', async () => {
    const nodes = [
      makeNode('n1', 'Python', [0.9, 0, 0, 0, 0, 0, 0, 0]),
      makeNode('n2', 'JavaScript', [0, 0.9, 0, 0, 0, 0, 0, 0]),
    ];
    nodes[0].stability = 'archived';
    const results = await semanticSearch(nodes, 'Python', 2);
    expect(results.find(r => r.node.id === 'n1')).toBeUndefined();
    expect(results[0].node.id).toBe('n2');
  });
});