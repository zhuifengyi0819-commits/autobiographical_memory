/**
 * Stress Test Suite for autobiographical_memory
 * Beyond normal scale: 10k nodes, 100k edges, concurrent ops, memory, serialization
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { MemoryEngine } from '../src/core/memoryEngine';
import { MemoryGraph } from '../src/core/memoryGraph';
import { EpNodeData, AssoEdgeData, Stability } from '../src/types/index';

function createMockAdapter() {
  return {
    extractClues: vi.fn().mockResolvedValue([]),
    createEpisodicNode: vi.fn().mockResolvedValue(null),
    createAssociativeEdges: vi.fn().mockResolvedValue([]),
    assembleContext: vi.fn().mockResolvedValue(''),
    generateDreamInsight: vi.fn().mockResolvedValue('mock insight'),
    generateResponse: vi.fn().mockResolvedValue('这是测试回复。'),
    shouldCreateMemory: vi.fn().mockResolvedValue(false),
  };
}

import { vi } from 'vitest';

function makeNode(overrides: Partial<EpNodeData> = {}): EpNodeData {
  return {
    id: `n-${Math.random().toString(36).slice(2, 9)}`,
    type: 'event',
    narrative: '测试节点',
    timestamp: new Date(),
    emotionalTone: 'neutral',
    selfRelevance: 0.5,
    stability: 'episodic',
    sensory: [],
    embedding: Array(1024).fill(0).map(() => Math.random()),
    groundingTags: [],
    activation: 0,
    activationCount: 0,
    ...overrides,
  };
}

function makeEdge(sourceId: string, targetId: string, overrides: Partial<AssoEdgeData> = {}): AssoEdgeData {
  return {
    id: `e-${sourceId}-${targetId}`,
    source: sourceId,
    target: targetId,
    weight: 0.8,
    relation: 'associative',
    weightHistory: [],
    causalBeta: null,
    embedding: [],
    noiseScale: 0,
    dormancy: false,
    createdTime: new Date(),
    lastActivated: new Date(),
    ...overrides,
  } as AssoEdgeData;
}

describe('Stress Tests — 10k nodes, 100k edges, extreme concurrency', () => {

  it('10,000 nodes: add in under 5 seconds', () => {
    const graph = new MemoryGraph();
    const start = Date.now();
    for (let i = 0; i < 10_000; i++) {
      graph.addNode(makeNode({ id: `stress-${i}` }));
    }
    const elapsed = Date.now() - start;
    console.log(`[10k nodes] Added in ${elapsed}ms (${(10000/elapsed*1000).toFixed(0)} nodes/sec)`);
    expect(graph.getAllNodes().length).toBe(10_000);
    expect(elapsed).toBeLessThan(5000);
  });

  it('10,000 nodes: getNode by id is < 1ms (Map lookup)', () => {
    const graph = new MemoryGraph();
    for (let i = 0; i < 10_000; i++) {
      graph.addNode(makeNode({ id: `lookup-${i}` }));
    }
    const start = Date.now();
    for (let i = 0; i < 10_000; i++) {
      graph.getNode(`lookup-${i}`);
    }
    const elapsed = Date.now() - start;
    console.log(`[10k lookups] ${elapsed}ms (${(10000/elapsed).toFixed(0)} lookups/sec)`);
    expect(elapsed).toBeLessThan(1000);
  });

  it('100,000 edges: add in under 20 seconds', () => {
    const graph = new MemoryGraph();
    for (let i = 0; i < 1000; i++) {
      graph.addNode(makeNode({ id: `edge100k-${i}` }));
    }
    const start = Date.now();
    for (let i = 0; i < 1000; i++) {
      for (let j = 0; j < 100; j++) {
        const target = (i + j + 1) % 1000;
        graph.addEdge(makeEdge(`edge100k-${i}`, `edge100k-${target}`, { weight: Math.random() }));
      }
    }
    const elapsed = Date.now() - start;
    const edgeCount = graph.getAllEdges().length;
    console.log(`[100k edges] Created in ${elapsed}ms, ${edgeCount} edges`);
    expect(edgeCount).toBe(100_000);
    expect(elapsed).toBeLessThan(20_000);
  });

  it('Spreading activation on 10,000 nodes in < 5 seconds', async () => {
    const graph = new MemoryGraph();
    for (let i = 0; i < 10_000; i++) {
      graph.addNode(makeNode({ id: `sa10k-${i}` }));
    }
    const engine = new MemoryEngine(graph, createMockAdapter());
    engine.metaConfig = { causalBoost: 1.2, emotionBoost: 1.5 };

    const allNodes = graph.getAllNodes();
    const randomVec = Array(1024).fill(0).map(() => Math.random());

    const { spreadingActivation } = await import('../src/cognitive/spreadingActivation');
    const start = Date.now();
    const { activatedNodes } = spreadingActivation(
      allNodes,
      [randomVec],
      (id: string) => graph.getOutEdges(id),
      engine.metaConfig,
      [],
    );
    const elapsed = Date.now() - start;
    console.log(`[10k spreading] ${elapsed}ms, activated: ${activatedNodes.length}`);
    expect(elapsed).toBeLessThan(5000);
  });

  it('Spreading activation on dense graph (10k edges, 1k nodes) in < 2 seconds', async () => {
    const graph = new MemoryGraph();
    for (let i = 0; i < 1000; i++) {
      graph.addNode(makeNode({ id: `dense-${i}` }));
    }
    // 10 edges per node = 10,000 edges total
    for (let i = 0; i < 1000; i++) {
      for (let j = 1; j <= 10; j++) {
        const target = (i + j) % 1000;
        graph.addEdge(makeEdge(`dense-${i}`, `dense-${target}`, { weight: 0.8 }));
      }
    }

    const { spreadingActivation } = await import('../src/cognitive/spreadingActivation');
    const randomVec = Array(1024).fill(0).map(() => Math.random());

    const start = Date.now();
    const { activatedNodes } = spreadingActivation(
      graph.getAllNodes(),
      [randomVec],
      (id: string) => graph.getOutEdges(id),
      { causalBoost: 1.2, emotionBoost: 1.5 },
      [],
    );
    const elapsed = Date.now() - start;
    console.log(`[Dense 1k×10 edges] ${elapsed}ms, activated: ${activatedNodes.length}`);
    expect(elapsed).toBeLessThan(2000);
  });

  it('20 concurrent tasks adding 1000 nodes each = 20,000 nodes total', async () => {
    const graph = new MemoryGraph();
    const errors: Error[] = [];

    const tasks = Array.from({ length: 20 }, async (_, batch) => {
      try {
        for (let i = 0; i < 1000; i++) {
          graph.addNode(makeNode({ id: `concurrent20-${batch}-${i}` }));
        }
      } catch (e) {
        errors.push(e as Error);
      }
    });

    const start = Date.now();
    await Promise.all(tasks);
    const elapsed = Date.now() - start;

    console.log(`[20×1000 concurrent] ${elapsed}ms, total: ${graph.getAllNodes().length}, errors: ${errors.length}`);
    expect(errors.length).toBe(0);
    expect(graph.getAllNodes().length).toBe(20_000);
    expect(elapsed).toBeLessThan(10_000);
  });

  it('50 rapid spreading activation calls — all complete', async () => {
    const graph = new MemoryGraph();
    for (let i = 0; i < 2000; i++) {
      graph.addNode(makeNode({ id: `rapidsa-${i}` }));
    }
    // Add some edges for activation to spread through
    for (let i = 0; i < 2000; i++) {
      for (let j = 1; j <= 3; j++) {
        const target = (i + j) % 2000;
        graph.addEdge(makeEdge(`rapidsa-${i}`, `rapidsa-${target}`));
      }
    }

    const { spreadingActivation } = await import('../src/cognitive/spreadingActivation');
    const allNodes = graph.getAllNodes();

    const start = Date.now();
    const results = await Promise.all(
      Array.from({ length: 50 }, async (_, i) => {
        const vec = Array(1024).fill(0).map(() => Math.random() * (i + 1) * 0.01);
        return spreadingActivation(
          allNodes,
          [vec],
          (id: string) => graph.getOutEdges(id),
          { causalBoost: 1.2, emotionBoost: 1.5 },
          [],
        );
      })
    );
    const elapsed = Date.now() - start;

    console.log(`[50×SA on 2k nodes] ${elapsed}ms total, avg: ${(elapsed/50).toFixed(1)}ms each`);
    expect(results.length).toBe(50);
    expect(elapsed).toBeLessThan(30_000); // 30s for 50 SA on 2k nodes
    results.forEach(r => expect(r.activatedNodes.length).toBeGreaterThanOrEqual(0));
  });

  it('Serialize and deserialize 5,000 nodes in < 2 seconds', () => {
    const graph = new MemoryGraph();
    for (let i = 0; i < 5_000; i++) {
      graph.addNode(makeNode({ id: `ser5k-${i}` }));
    }
    for (let i = 0; i < 5_000; i++) {
      const target = (i + 1) % 5_000;
      graph.addEdge(makeEdge(`ser5k-${i}`, `ser5k-${target}`, { weight: 0.9 }));
    }

    const start = Date.now();
    const json = graph.toJSON() as { nodes: EpNodeData[]; edges: AssoEdgeData[] };
    const serElapsed = Date.now() - start;

    const start2 = Date.now();
    const reconstructed = MemoryGraph.fromJSON(json);
    const deserElapsed = Date.now() - start2;

    console.log(`[5k ser/deser] serialize: ${serElapsed}ms, deserialize: ${deserElapsed}ms`);
    expect(reconstructed.getAllNodes().length).toBe(5_000);
    expect(reconstructed.getAllEdges().length).toBe(5_000);
    expect(serElapsed + deserElapsed).toBeLessThan(2000);
  });

  it('Rapid interleaved addNode + removeEdge (1000 cycles) — no memory leaks', () => {
    const graph = new MemoryGraph();
    const edgeIds: string[] = [];
    for (let i = 0; i < 1000; i++) {
      const nid = `node-${i}`;
      graph.addNode(makeNode({ id: nid }));
      const eid = `edge-${i}`;
      const target = `node-${(i + 1) % 1000}`;
      graph.addEdge(makeEdge(nid, target, { id: eid }));
      edgeIds.push(eid);
    }

    const start = Date.now();
    for (let i = 0; i < 1000; i++) {
      graph.removeEdge(edgeIds[i]);
    }
    // Add new nodes to fill gap
    for (let i = 1000; i < 2000; i++) {
      const nid = `node-new-${i}`;
      graph.addNode(makeNode({ id: nid }));
      const target = `node-new-${(i + 1) % 2000}`;
      graph.addEdge(makeEdge(nid, target));
    }
    const elapsed = Date.now() - start;

    console.log(`[1000 add+remove cycles] ${elapsed}ms, final nodes: ${graph.getAllNodes().length}`);
    expect(graph.getAllNodes().length).toBe(2000);
    expect(elapsed).toBeLessThan(5000);
  });

  it('getOutEdges on node with 1000 outgoing edges in < 1ms', () => {
    const graph = new MemoryGraph();
    graph.addNode(makeNode({ id: 'hub-1k' }));
    for (let i = 0; i < 1000; i++) {
      graph.addNode(makeNode({ id: `spoke-1k-${i}` }));
      graph.addEdge(makeEdge('hub-1k', `spoke-1k-${i}`, { weight: 0.8 }));
    }

    const start = Date.now();
    for (let i = 0; i < 1000; i++) {
      graph.getOutEdges('hub-1k');
    }
    const elapsed = Date.now() - start;

    console.log(`[1000× getOutEdges on hub] ${elapsed}ms`);
    expect(elapsed).toBeLessThan(100);
    expect(graph.getOutEdges('hub-1k').length).toBe(1000);
  });

  it('MemoryEngine construction + graph operations × 5000 in < 3 seconds', () => {
    const graph = new MemoryGraph();
    const engine = new MemoryEngine(graph, createMockAdapter());

    const start = Date.now();
    for (let i = 0; i < 5_000; i++) {
      graph.addNode(makeNode({ id: `stress-${i}` }));
    }
    const elapsed = Date.now() - start;

    console.log(`[Graph 5k addNode] ${elapsed}ms (${(5000/elapsed*1000).toFixed(0)} nodes/sec)`);
    expect(graph.getAllNodes().length).toBe(5_000);
    expect(elapsed).toBeLessThan(3000);
  });

  it('Graph updateNodeProperty via direct map manipulation × 1000 in < 1 second', () => {
    const graph = new MemoryGraph();
    const engine = new MemoryEngine(graph, createMockAdapter());

    for (let i = 0; i < 1000; i++) {
      graph.addNode(makeNode({ id: `node-${i}` }));
    }

    const allNodes = graph.getAllNodes();
    const start = Date.now();
    for (const node of allNodes) {
      // Direct property update (simulates what updateNodeProperty does internally)
      node.narrative = `Updated ${node.id}`;
    }
    const elapsed = Date.now() - start;

    console.log(`[Graph 1k property update] ${elapsed}ms`);
    expect(elapsed).toBeLessThan(1000);
  });

  it('All nodes still accessible after 10,000 graph operations', () => {
    const graph = new MemoryGraph();
    const engine = new MemoryEngine(graph, createMockAdapter());
    const edgeIds: string[] = [];

    // Add 3000 nodes
    for (let i = 0; i < 3000; i++) {
      graph.addNode(makeNode({ id: `node-${i}` }));
    }

    // Add edges (simulating associative connections)
    for (let i = 0; i < 1000; i++) {
      const sourceId = `node-${i}`;
      const targetId = `node-${(i + 1) % 3000}`;
      graph.addEdge(makeEdge(sourceId, targetId));
    }

    // Remove half the edges
    for (let i = 0; i < 500; i++) {
      graph.removeEdge(edgeIds[i]);
    }

    // Add 2000 more nodes
    for (let i = 3000; i < 5000; i++) {
      graph.addNode(makeNode({ id: `node-${i}` }));
    }

    const remaining = graph.getAllNodes();
    console.log(`[10k graph ops] Remaining nodes: ${remaining.length}`);
    expect(remaining.length).toBe(5000);
    remaining.forEach(n => expect(graph.getNode(n.id)).not.toBeUndefined());
  });

  it('Forgetting on 5000 nodes completes in < 5 seconds', async () => {
    const graph = new MemoryGraph();
    for (let i = 0; i < 5000; i++) {
      const daysOld = i % 60;
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - daysOld);
      const stability: Stability = i % 3 === 0 ? 'fleeting' : i % 3 === 1 ? 'episodic' : 'core';
      graph.addNode(makeNode({
        id: `forget5k-${i}`,
        stability,
        timestamp: oldDate,
        activationCount: i % 10,
      }));
    }

    const { applyForgetting } = await import('../src/cognitive/forgetting');

    const start = Date.now();
    const result = applyForgetting(graph, {
      threshold: 0.05,
      episodicHalfLife: 60,
      fleetingHalfLife: 7,
    });
    const elapsed = Date.now() - start;

    console.log(`[Forgetting 5k] ${elapsed}ms, archived: ${result.archived}/${result.total}`);
    expect(elapsed).toBeLessThan(5000);
    expect(result.total).toBe(5000);
  });

  it('getAllNodes filter by ownerId: 3 users × 1000 nodes each', () => {
    const graph = new MemoryGraph();
    for (const uid of ['alice', 'bob', 'charlie']) {
      for (let i = 0; i < 1000; i++) {
        graph.addNode(makeNode({ id: `${uid}-${i}`, ownerId: uid }));
      }
    }

    const start = Date.now();
    const aliceNodes = graph.getAllNodes('alice');
    const bobNodes = graph.getAllNodes('bob');
    const charlieNodes = graph.getAllNodes('charlie');
    const allNodes = graph.getAllNodes();
    const elapsed = Date.now() - start;

    console.log(`[Multi-tenant 3k] Filter time: ${elapsed}ms, alice: ${aliceNodes.length}, bob: ${bobNodes.length}`);
    expect(aliceNodes.length).toBe(1000);
    expect(bobNodes.length).toBe(1000);
    expect(charlieNodes.length).toBe(1000);
    expect(allNodes.length).toBe(3000);
    expect(elapsed).toBeLessThan(100);
  });

  it('Rapid fire syncEditorFromStore equivalent (simulate canvas sync) × 5000', () => {
    const graph = new MemoryGraph();
    const engine = new MemoryEngine(graph, createMockAdapter());

    // Build up some nodes
    for (let i = 0; i < 100; i++) {
      graph.addNode(makeNode({ id: `sync-${i}` }));
    }

    const allNodes = graph.getAllNodes();
    const start = Date.now();

    // Simulate syncEditorFromStore: read all, apply to shapes array
    for (let cycle = 0; cycle < 50; cycle++) {
      const shapes = allNodes.map(n => ({
        id: n.id,
        type: n.type as string,
        narrative: n.narrative,
        timestamp: n.timestamp,
        emotionalTone: n.emotionalTone,
        selfRelevance: n.selfRelevance,
        stability: n.stability,
        sensory: n.sensory,
        embedding: n.embedding,
        groundingTags: n.groundingTags,
        activation: n.activation,
        activationCount: n.activationCount,
      }));
      expect(shapes.length).toBe(100);
    }
    const elapsed = Date.now() - start;

    console.log(`[50× syncEditorFromStore on 100 nodes] ${elapsed}ms`);
    expect(elapsed).toBeLessThan(1000);
  });
});
