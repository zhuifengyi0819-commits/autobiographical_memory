import 'dotenv/config';
import express, { Request, Response } from 'express';
import { MemoryGraph, MemoryEngine, SiliconFlowAdapter, MemoryStore, EpNodeData, getEmbeddings } from '../src/index';

const app = express();
app.use(express.json());

const PORT = parseInt(process.env.PORT ?? '3000', 10);

const store = new MemoryStore('./memory.db');
const graph = new MemoryGraph();
store.loadGraph(graph);

// 异步冷启动初始化
async function initColdStart() {
  if (graph.getAllNodes().length === 0) {
    console.log('冷启动，初始化地面节点...');
    const [groundEmb, selfEmb] = await getEmbeddings([
      '用户是量化交易员，关注数据延迟与本地化部署。',
      '我是助手，目标是深度理解用户的交易系统需求。',
    ]);

    const groundNode: EpNodeData = {
      id: 'ground-1',
      type: 'ground',
      narrative: '用户是量化交易员，关注数据延迟与本地化部署。',
      timestamp: new Date(),
      emotionalTone: 'neutral',
      selfRelevance: 1.0,
      stability: 'core',
      sensory: [],
      embedding: groundEmb,
      groundingTags: [],
      activation: 0,
    };
    graph.addNode(groundNode);

    const selfNode: EpNodeData = {
      id: 'self-1',
      type: 'self_belief',
      narrative: '我是助手，目标是深度理解用户的交易系统需求。',
      timestamp: new Date(),
      emotionalTone: 'neutral',
      selfRelevance: 1.0,
      stability: 'core',
      sensory: [],
      embedding: selfEmb,
      groundingTags: [],
      activation: 0,
    };
    graph.addNode(selfNode);
    store.saveGraph(graph);
  }
}

const adapter = new SiliconFlowAdapter();
const engine = new MemoryEngine(graph, adapter);
engine.setStorage(store);

console.log(`已加载 ${graph.getAllNodes().length} 个记忆节点`);

// POST /chat — 对话
app.post('/chat', async (req: Request, res: Response) => {
  try {
    const { message } = req.body as { message?: string };
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'message is required' });
    }
    const reply = await engine.processTurn(message);
    return res.json({ reply });
  } catch (err: any) {
    console.error('[POST /chat]', err?.message ?? err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /memory/nodes — 所有记忆节点概要
app.get('/memory/nodes', (_req: Request, res: Response) => {
  const nodes = engine.graph.getAllNodes().map(n => ({
    id: n.id,
    type: n.type,
    narrative: n.narrative.substring(0, 100),
    emotional_tone: n.emotionalTone,
    self_relevance: n.selfRelevance,
    stability: n.stability,
    timestamp: n.timestamp.toISOString(),
  }));
  res.json({ count: nodes.length, nodes });
});

// GET /memory/edges — 所有联想边
app.get('/memory/edges', (_req: Request, res: Response) => {
  const edges = engine.graph.getAllEdges().map(e => ({
    id: e.id,
    source: e.source,
    target: e.target,
    relation: e.relation,
    weight: e.weight,
    dormancy: e.dormancy,
  }));
  res.json({ count: edges.length, edges });
});

// POST /dream — 手动触发梦境
app.post('/dream', async (req: Request, res: Response) => {
  try {
    await engine.dreamCycle();
    res.json({ status: 'dream completed' });
  } catch (err: any) {
    console.error('[POST /dream]', err?.message ?? err);
    return res.status(500).json({ error: 'Dream failed' });
  }
});

// GET /memory/stats — 基本统计
app.get('/memory/stats', (_req: Request, res: Response) => {
  const nodes = engine.graph.getAllNodes();
  const edges = engine.graph.getAllEdges();
  res.json({
    totalNodes: nodes.length,
    totalEdges: edges.length,
    activationLogs: engine.activationLog.length,
  });
});

// 异步启动：先冷启动，再监听
initColdStart().then(() => {
  app.listen(PORT, () => {
    console.log(`🧠 自传神经记忆系统 API 运行在 http://localhost:${PORT}`);
  });
}).catch((err) => {
  console.error('冷启动失败:', err);
  process.exit(1);
});
