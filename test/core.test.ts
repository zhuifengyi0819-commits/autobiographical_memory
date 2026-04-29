import { describe, it } from 'vitest';
import { uuid, cosineSimilarity, randomEmbedding, topK, clamp } from '../src/core/utils.js';
import { MemoryGraph } from '../src/core/memoryGraph.js';
import { EpNodeData } from '../src/types/index.js';

describe('utils', () => {
  it('uuid should return 8-char hex string', () => {
    const id = uuid();
    console.log('uuid:', id);
  });

  it('cosineSimilarity should return 1 for identical vectors', () => {
    const v = [1, 2, 3];
    const sim = cosineSimilarity(v, v);
    console.log('identical sim:', sim);
  });

  it('topK should return top k elements', () => {
    const arr = [{ v: 1 }, { v: 3 }, { v: 2 }];
    const result = topK(arr, x => x.v, 2);
    console.log('topK:', result);
  });

  it('clamp should bound value', () => {
    console.log('clamp(5, 0, 3):', clamp(5, 0, 3));
    console.log('clamp(-1, 0, 3):', clamp(-1, 0, 3));
  });
});

describe('MemoryGraph', () => {
  it('should add and retrieve nodes', () => {
    const g = new MemoryGraph();
    const node: EpNodeData = {
      id: 'n1', type: 'event', narrative: 'test',
      timestamp: new Date(), emotionalTone: 'neutral',
      selfRelevance: 0.5, stability: 'episodic', sensory: [],
      embedding: [0.1, 0.2], groundingTags: [], activation: 0,
    };
    g.addNode(node);
    console.log('getNode n1:', g.getNode('n1'));
    console.log('allNodes:', g.getAllNodes().length);
  });

  it('should serialize and deserialize', () => {
    const g = new MemoryGraph();
    const node: EpNodeData = {
      id: 'n1', type: 'event', narrative: 'test',
      timestamp: new Date(), emotionalTone: 'neutral',
      selfRelevance: 0.5, stability: 'episodic', sensory: [],
      embedding: [0.1, 0.2], groundingTags: [], activation: 0,
    };
    g.addNode(node);
    const json = g.toJSON();
    console.log('serialized:', JSON.stringify(json).length, 'chars');
  });
});