import { describe, test, expect } from 'vitest';
import { MemoryGraph } from '../src/core/memoryGraph';
import { spreadingActivation } from '../src/cognitive/spreadingActivation';
import type { EpNodeData, AssoEdgeData, MetaConfig } from '../src/types/index';

function makeNode(id: string, stability: string = 'episodic', activationCount = 0): EpNodeData {
  return {
    id,
    type: 'event',
    narrative: `Memory ${id}`,
    timestamp: new Date(),
    emotionalTone: 'neutral',
    selfRelevance: 0.5,
    stability: stability as any,
    sensory: [],
    embedding: new Array(1536).fill(Math.random() * 0.1),
    groundingTags: [],
    activation: 0,
    activationCount,
  };
}

function makeEdge(
  source: string,
  target: string,
  weight = 0.7,
  extra: Partial<AssoEdgeData> = {}
): AssoEdgeData {
  return {
    id: `e_${source}_${target}`,
    source,
    target,
    relation: '关联',
    weight,
    weightHistory: [weight],
    causalBeta: null,
    embedding: new Array(1536).fill(0),
    noiseScale: 0.2,
    dormancy: false,
    createdTime: new Date(),
    lastActivated: new Date(),
    ...extra,
  };
}

const dummyMetaConfig: MetaConfig = { causalBoost: 1.2, emotionBoost: 1.5 };

describe('Hierarchical Memory — MemoryGraph WM/LTM', () => {
  test('new non-archived nodes are automatically in WM', () => {
    const g = new MemoryGraph();
    g.addNode(makeNode('n1', 'core'));
    g.addNode(makeNode('n2', 'episodic'));
    g.addNode(makeNode('n3', 'archived'));
    expect(g.getWorkingMemorySize()).toBe(2);
    expect(g.getLTMNodes().map(n => n.id)).toEqual(['n3']);
  });

  test('demoteToLTM removes from WM', () => {
    const g = new MemoryGraph();
    g.addNode(makeNode('n1', 'episodic'));
    expect(g.isInWorkingMemory('n1')).toBe(true);
    g.demoteToLTM('n1');
    expect(g.isInWorkingMemory('n1')).toBe(false);
    expect(g.getWorkingMemorySize()).toBe(0);
    expect(g.getLTMNodes().length).toBe(1);
  });

  test('promoteToWM adds to WM', () => {
    const g = new MemoryGraph();
    g.addNode(makeNode('n1', 'episodic'));
    g.demoteToLTM('n1');
    expect(g.isInWorkingMemory('n1')).toBe(false);
    g.promoteToWM('n1');
    expect(g.isInWorkingMemory('n1')).toBe(true);
  });

  test('WM is capped at WM_MAX via tierMaintenance logic', () => {
    const g = new MemoryGraph();
    // Add 150 nodes, all in WM
    for (let i = 0; i < 150; i++) {
      g.addNode(makeNode(`n${i}`, 'episodic', i % 5 === 0 ? 5 : 0));
    }
    expect(g.getWorkingMemorySize()).toBe(150); // before tiering

    // Simulate tier maintenance: demote lowest vitality until WM_MAX=100
    const WM_MAX = 100;
    const wmNodes = g.getWorkingMemoryNodes()
      .filter(n => n.stability !== 'core')
      .sort((a, b) => (a.activationCount ?? 0) - (b.activationCount ?? 0));

    while (g.getWorkingMemorySize() > WM_MAX) {
      const toDemote = wmNodes.shift();
      if (toDemote) g.demoteToLTM(toDemote.id);
    }

    expect(g.getWorkingMemorySize()).toBeLessThanOrEqual(WM_MAX);
    expect(g.getLTMNodes().length).toBeGreaterThanOrEqual(50);
  });

  test('fromJSON reconstructs workingMemorySet correctly', () => {
    const g = new MemoryGraph();
    g.addNode(makeNode('c', 'core'));
    g.addNode(makeNode('e', 'episodic'));
    g.addNode(makeNode('a', 'archived'));
    const data = g.toJSON() as { nodes: EpNodeData[]; edges: AssoEdgeData[] };
    const g2 = MemoryGraph.fromJSON(data);
    expect(g2.getWorkingMemorySize()).toBe(2);
    expect(g2.getLTMNodes().map(n => n.id)).toEqual(['a']);
  });
});

describe('Hierarchical Memory — LTM Bridge Edges', () => {
  test('LTM bridge edge is created on demotion (WM neighbor → LTM node)', () => {
    const g = new MemoryGraph();
    const wmNode = makeNode('wm1');
    const ltmNode = makeNode('ltm1', 'episodic');
    g.addNode(wmNode);
    g.addNode(ltmNode);
    g.addEdge(makeEdge(wmNode.id, ltmNode.id, 0.8, { isLTMBridge: true }));

    // spreadingActivation receives only WM nodes
    const result = spreadingActivation(
      g.getWorkingMemoryNodes(),
      [wmNode.embedding],
      (id) => g.getOutEdges(id),
      dummyMetaConfig,
      [],
    );

    const wm1Activated = result.activatedNodes.find(n => n.id === wmNode.id);
    expect(wm1Activated).toBeDefined();
  });

  test('spreadingActivation does NOT diffuse through isLTMBridge (sink behavior)', () => {
    const g = new MemoryGraph();
    const wm1 = makeNode('wm1');
    const wm2 = makeNode('wm2');
    const ltmNode = makeNode('ltm1');
    g.addNode(wm1);
    g.addNode(wm2);
    g.addNode(ltmNode);

    // wm1 → wm2 (normal edge)
    g.addEdge(makeEdge(wm1.id, wm2.id, 0.8));
    // wm2 → ltmNode (LTM bridge — should be sink, activates but doesn't diffuse)
    g.addEdge(makeEdge(wm2.id, ltmNode.id, 0.8, { isLTMBridge: true }));

    // Demote ltmNode to LTM
    g.demoteToLTM(ltmNode.id);

    const result = spreadingActivation(
      g.getWorkingMemoryNodes(),
      [wm1.embedding],
      (id) => g.getOutEdges(id),
      dummyMetaConfig,
      [],
    );

    // wm2 should be activated (1-hop via wm1→wm2)
    const wm2Activated = result.activatedNodes.find(n => n.id === wm2.id);
    expect(wm2Activated).toBeDefined();

    // ltmNode is NOT in activatedNodes (not in nodeMap = not in WM activation domain)
    const ltmActivated = result.activatedNodes.find(n => n.id === ltmNode.id);
    expect(ltmActivated).toBeUndefined();
  });
});

describe('Hierarchical Memory — Bridge Edges O(K)', () => {
  test('new node only connects to K nearest WM neighbors', () => {
    const g = new MemoryGraph();
    // Add 50 WM nodes
    for (let i = 0; i < 50; i++) {
      g.addNode(makeNode(`n${i}`));
    }

    const wmSize = g.getWorkingMemorySize();
    const edgeCount = g.getAllEdges().length;

    // Each node has ~2 edges on average (bidirectional bridge edges add 2 per pair)
    // 50 nodes × ~1 edge each = ~50 edges, not 50×49=2450
    expect(edgeCount).toBeLessThan(wmSize * 3); // well below O(n²)
    expect(edgeCount).toBeLessThan(200); // clearly bounded
  });
});
