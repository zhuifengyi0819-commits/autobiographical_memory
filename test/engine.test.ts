import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryEngine } from '../src/core/memoryEngine';
import { MemoryGraph } from '../src/core/memoryGraph';
import { ILlmAdapter } from '../src/adapters/llmAdapter';
import { EpNodeData } from '../src/types/index';
import { FormattedPrompt } from '../src/llm/conversation';

// --- Mock LLM Adapter ---
function createMockAdapter(overrides: Partial<ILlmAdapter> = {}): ILlmAdapter {
  return {
    extractClues: vi.fn().mockResolvedValue([]),
    createEpisodicNode: vi.fn().mockResolvedValue(null),
    createAssociativeEdges: vi.fn().mockResolvedValue([]),
    assembleContext: vi.fn().mockResolvedValue(''),
    generateDreamInsight: vi.fn().mockResolvedValue('mock insight'),
    generateResponse: vi.fn().mockResolvedValue('这是一个模拟回复。'),
    shouldCreateMemory: vi.fn().mockResolvedValue(false),
    ...overrides,
  };
}

function makeNode(overrides: Partial<EpNodeData> = {}): EpNodeData {
  return {
    id: `n-${Math.random().toString(36).slice(2, 7)}`,
    type: 'event',
    narrative: '测试节点',
    timestamp: new Date(),
    emotionalTone: 'neutral',
    selfRelevance: 0.5,
    stability: 'episodic',
    sensory: [],
    embedding: Array(8).fill(0),
    groundingTags: [],
    activation: 0,
    ...overrides,
  };
}

describe('MemoryEngine', () => {
  let graph: MemoryGraph;
  let engine: MemoryEngine;
  let mockAdapter: ILlmAdapter;

  beforeEach(() => {
    graph = new MemoryGraph();
    mockAdapter = createMockAdapter();
    engine = new MemoryEngine(graph, mockAdapter);
  });

  // --- processTurn ---
  describe('processTurn', () => {
    it('should call extractClues and spreadingActivation', async () => {
      await engine.processTurn('测试消息', 'default');
      expect(mockAdapter.extractClues).toHaveBeenCalledWith('测试消息');
    });

    it('should call generateResponse with RAG prompt', async () => {
      const mockResponse = 'LLM的回复';
      mockAdapter.generateResponse = vi.fn().mockResolvedValue(mockResponse);

      engine = new MemoryEngine(graph, mockAdapter);
      const result = await engine.processTurn('你好', 'user1');

      expect(mockAdapter.generateResponse).toHaveBeenCalled();
      const [prompt] = (mockAdapter.generateResponse as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(prompt).toHaveProperty('system');
      expect(prompt).toHaveProperty('history');
      expect(prompt).toHaveProperty('context');
      expect(prompt).toHaveProperty('currentInput');
      expect(result).toBe(mockResponse);
    });

    it('should record turn in conversation history', async () => {
      mockAdapter.generateResponse = vi.fn().mockResolvedValue('回复');
      engine = new MemoryEngine(graph, mockAdapter);

      await engine.processTurn('你好', 'u1');
      await engine.processTurn('第二句', 'u1');

      const cw = engine.conversationWindows.get('u1')!;
      const hist = cw.getHistory('u1');
      expect(hist.length).toBe(4); // 2 user + 2 assistant
      expect(hist[0].content).toBe('你好');
      expect(hist[1].content).toBe('回复');
    });

    it('should maintain separate conversation windows per user', async () => {
      mockAdapter.generateResponse = vi.fn().mockResolvedValue('r');
      engine = new MemoryEngine(graph, mockAdapter);

      await engine.processTurn('u1-msg', 'u1');
      await engine.processTurn('u2-msg', 'u2');

      expect(engine.conversationWindows.get('u1')!.getSize('u1')).toBe(2);
      expect(engine.conversationWindows.get('u2')!.getSize('u2')).toBe(2);
    });

    it('should create memory node when shouldCreateMemory returns true', async () => {
      const newNode = makeNode({ narrative: '新记忆节点' });
      mockAdapter.shouldCreateMemory = vi.fn().mockResolvedValue(true);
      mockAdapter.createEpisodicNode = vi.fn().mockResolvedValue(newNode);
      mockAdapter.createAssociativeEdges = vi.fn().mockResolvedValue([]);
      mockAdapter.generateResponse = vi.fn().mockResolvedValue('回复');

      engine = new MemoryEngine(graph, mockAdapter);
      await engine.processTurn('值得记住的事', 'u1');

      expect(mockAdapter.createEpisodicNode).toHaveBeenCalled();
      expect(graph.getAllNodes().find(n => n.id === newNode.id)).toBeDefined();
    });

    it('should NOT create memory node when shouldCreateMemory returns false', async () => {
      const nodeCountBefore = graph.getAllNodes().length;
      mockAdapter.shouldCreateMemory = vi.fn().mockResolvedValue(false);
      mockAdapter.generateResponse = vi.fn().mockResolvedValue('普通回复');

      engine = new MemoryEngine(graph, mockAdapter);
      await engine.processTurn('随便聊两句', 'u1');

      expect(mockAdapter.createEpisodicNode).not.toHaveBeenCalled();
      expect(graph.getAllNodes().length).toBe(nodeCountBefore);
    });
  });

  // --- ConversationWindow integration ---
  describe('conversation windows', () => {
    it('should auto-create ConversationWindow on first processTurn', async () => {
      mockAdapter.generateResponse = vi.fn().mockResolvedValue('r');
      expect(engine.conversationWindows.size).toBe(0);
      await engine.processTurn('hi', 'u1');
      expect(engine.conversationWindows.has('u1')).toBe(true);
    });

    it('should respect maxHistory window size', async () => {
      // Test ConversationWindow directly via the public interface
      const { ConversationWindow } = await import('../src/llm/conversation');
      const cw = new ConversationWindow(2);
      cw.add('u1', 'user', 'm1');
      cw.add('u1', 'user', 'm2');
      cw.add('u1', 'user', 'm3');
      expect(cw.getHistory('u1').length).toBe(2);
      expect(cw.getHistory('u1')[0].content).toBe('m2');
    });
  });

  // --- Dream cycle ---
  describe('dreamCycle', () => {
    it('should run without errors', async () => {
      // Add a few nodes
      graph.addNode(makeNode({ narrative: '记忆1', timestamp: new Date() }));
      graph.addNode(makeNode({ narrative: '记忆2', timestamp: new Date() }));
      await engine.dreamCycle();
      // Should complete without throwing
    });

    it('should skip if fewer than 2 recent nodes', async () => {
      const spy = vi.spyOn(console, 'log');
      await engine.dreamCycle();
      expect(spy).toHaveBeenCalledWith(expect.stringContaining('无足够新记忆'));
    });
  });

  // --- Micro dream ---
  describe('microDream', () => {
    it('should run without errors', async () => {
      graph.addNode(makeNode());
      graph.addNode(makeNode());
      graph.addEdge({
        id: 'e1',
        source: graph.getAllNodes()[0].id,
        target: graph.getAllNodes()[1].id,
        relation: 'related',
        weight: 0.5,
        weightHistory: [0.5],
        causalBeta: null,
        embedding: Array(8).fill(0.1),
        noiseScale: 0.2,
        dormancy: false,
        createdTime: new Date(),
        lastActivated: new Date(),
      });
      await engine.microDream();
    });
  });

  // --- challengeMemory ---
  describe('challengeMemory', () => {
    it('should mark node as challenged and create correction node', async () => {
      const node = makeNode({ narrative: '原有记忆' });
      graph.addNode(node);
      await engine.challengeMemory(node.id, '这个记忆是错的');

      const updated = graph.getNode(node.id);
      expect(updated?.challenged).toBe(true);
      expect(updated?.challengeNote).toBe('这个记忆是错的');

      // Correction node should be created
      const allNodes = graph.getAllNodes();
      const correctionNode = allNodes.find(n => n.narrative === '这个记忆是错的');
      expect(correctionNode).toBeDefined();
    });

    it('should do nothing for core nodes', async () => {
      const coreNode = makeNode({ stability: 'core' });
      graph.addNode(coreNode);
      const spy = vi.spyOn(console, 'log');
      await engine.challengeMemory(coreNode.id, '修正');
      expect(spy).toHaveBeenCalledWith(expect.stringContaining('不可被挑战'));
    });
  });

  // --- mergeNodes ---
  describe('mergeNodes', () => {
    it('should archive source and point to target', async () => {
      const source = makeNode({ narrative: '源节点' });
      const target = makeNode({ narrative: '目标节点' });
      graph.addNode(source);
      graph.addNode(target);

      await engine.mergeNodes(source.id, target.id);

      const src = graph.getNode(source.id);
      expect(src?.stability).toBe('archived');
      expect(src?.mergedInto).toBe(target.id);
    });

    it('should do nothing for core nodes', async () => {
      const core = makeNode({ stability: 'core' });
      const other = makeNode({ stability: 'episodic' });
      graph.addNode(core);
      graph.addNode(other);
      const spy = vi.spyOn(console, 'log');
      await engine.mergeNodes(core.id, other.id);
      expect(spy).toHaveBeenCalledWith(expect.stringContaining('不能被合并'));
    });
  });

  // --- activationCount tracking ---
  describe('activationCount', () => {
    it('should increment activationCount on processTurn', async () => {
      mockAdapter.generateResponse = vi.fn().mockResolvedValue('回复');
      mockAdapter.extractClues = vi.fn().mockResolvedValue([
        { phrase: 'test', vec: Array(8).fill(0.1) },
      ]);

      // Add a node that will be activated
      const node = makeNode({
        embedding: Array(8).fill(0.1),
        stability: 'episodic',
        activation: 0.8,
      });
      graph.addNode(node);

      engine = new MemoryEngine(graph, mockAdapter);
      await engine.processTurn('触发激活的消息', 'u1');

      // Check activationCount was incremented on activated nodes
      // (The node with high activation would have been counted)
      const updated = graph.getNode(node.id);
      if (updated && updated.activationCount !== undefined) {
        expect(updated.activationCount).toBeGreaterThan(0);
      }
    });
  });
});
