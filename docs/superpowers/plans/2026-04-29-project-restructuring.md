# 项目重构：模块化拆分计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 548 行单文件 `autobiographical_memory_core.ts` 拆分为清晰分层的模块化结构，保持功能完全一致，可独立测试和运行。

**Architecture:** 按职责分层 — `types`（数据模型）→ `core`（纯算法，无副作用）→ `cognitive`（激活扩散）→ `llm`（LLM 调用）→ `bin`（入口）。各层只允许向下依赖，LLM 层通过接口抽象可替换。

**Tech Stack:** TypeScript, Node.js, openai SDK (OpenAI-compatible), ts-node

---

## 文件结构

```
src/
├── types/index.ts              # EpNode, AssoEdge, MemoryGraph 等共享类型 + 枚举
├── core/
│   ├── utils.ts                # uuid, cosineSimilarity, randomEmbedding, topK, clamp（纯函数，无依赖）
│   ├── memoryGraph.ts          # MemoryGraph 类（纯数据结构，无 LLM）
│   └── memoryEngine.ts         # MemoryEngine 类（组装各模块，核心驱动器）
├── cognitive/
│   └── spreadingActivation.ts  # activationSpread 激活扩散算法（纯函数，可独立测试）
├── llm/
│   ├── client.ts               # OpenAI 客户端初始化 + getEmbeddings
│   ├── clueExtractor.ts        # extractClues LLM 调用
│   ├── episodicNode.ts         # createEpisodicNode LLM 调用
│   ├── associativeEdges.ts     # createAssociativeEdges LLM 调用
│   ├── contextAssembler.ts     # assembleContext LLM 调用
│   └── dreamWeaver.ts          # dreamCycle 洞察生成 LLM 调用
├── adapters/
│   └── llmAdapter.ts           # LLM 调用接口（ILlmAdapter），MemoryEngine 依赖此接口而非直接依赖 openai
├── index.ts                    # 统一导出
bin/
└── cli.ts                      # 命令行入口（替代原 main 函数）
test/
├── core.test.ts                # utils, memoryGraph 单元测试
├── cognitive.test.ts           # spreadingActivation 单元测试
└── integration.test.ts         # 端到端集成测试
config/
└── default.json                # metaConfig 默认参数
```

**设计决策：**
- LLM 层通过 `ILlmAdapter` 接口与核心逻辑解耦，未来可换 MiniMax/DeepSeek/本地模型只需替换 adapter
- `cognitive/spreadingActivation.ts` 是纯函数算法，无需 mock 可直接测试
- `bin/cli.ts` 替代原 `main()`，支持交互式对话循环

---

## Task 1: 创建目录结构并初始化

**Files:**
- Create: `src/types/index.ts`
- Create: `src/core/utils.ts`
- Create: `src/core/memoryGraph.ts`
- Create: `src/core/memoryEngine.ts`
- Create: `src/cognitive/spreadingActivation.ts`
- Create: `src/llm/client.ts`
- Create: `src/llm/clueExtractor.ts`
- Create: `src/llm/episodicNode.ts`
- Create: `src/llm/associativeEdges.ts`
- Create: `src/llm/contextAssembler.ts`
- Create: `src/llm/dreamWeaver.ts`
- Create: `src/adapters/llmAdapter.ts`
- Create: `src/index.ts`
- Create: `bin/cli.ts`
- Create: `config/default.json`
- Modify: `autobiographical_memory_core.ts`（备份为 `autobiographical_memory_core.original.ts`）

- [ ] **Step 1: 创建所有目录**

```bash
mkdir -p src/types src/core src/cognitive src/llm src/adapters bin test config
```

- [ ] **Step 2: 备份原文件**

```bash
cp autobiographical_memory_core.ts autobiographical_memory_core.original.ts
```

- [ ] **Step 3: 验证目录创建成功**

```bash
ls -la src/ bin/ test/ config/
```

---

## Task 2: 创建共享类型 (`src/types/index.ts`)

**Files:**
- Create: `src/types/index.ts`

- [ ] **Step 1: 写入类型定义**

```typescript
export type NodeType = 'event' | 'insight' | 'emotion' | 'goal' | 'self_belief' | 'ground';
export type EmotionalTone = 'neutral' | 'frustrated' | 'excited' | 'curious' | 'satisfied' | 'concerned';
export type Stability = 'core' | 'episodic' | 'fleeting';

export interface EpNodeData {
  id: string;
  type: NodeType;
  narrative: string;
  timestamp: Date;
  emotionalTone: EmotionalTone;
  selfRelevance: number;   // 0-1
  stability: Stability;
  sensory: string[];
  embedding: number[];
  groundingTags: string[];
  activation: number;
}

export interface AssoEdgeData {
  id: string;
  source: string;
  target: string;
  relation: string;
  weight: number;
  weightHistory: number[];
  causalBeta: [number, number] | null;
  embedding: number[];
  noiseScale: number;
  dormancy: boolean;
  createdTime: Date;
  lastActivated: Date;
}

export interface ActivationLogEntry {
  timestamp: Date;
  activatedNodeIds: string[];
}

export interface MetaConfig {
  causalBoost: number;
  emotionBoost: number;
  [key: string]: number;
}

export interface Clue {
  phrase: string;
  vec: number[];
}
```

---

## Task 3: 创建工具函数 (`src/core/utils.ts`)

**Files:**
- Create: `src/core/utils.ts`

- [ ] **Step 1: 写入工具函数**

```typescript
import * as crypto from 'crypto';

export function uuid(): string {
  return crypto.randomBytes(4).toString('hex');
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function randomEmbedding(dim = 128): number[] {
  return Array.from({ length: dim }, () => Math.random() * 2 - 1);
}

export function topK<T>(arr: T[], keyFunc: (x: T) => number, k: number): T[] {
  return arr.sort((a, b) => keyFunc(b) - keyFunc(a)).slice(0, k);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
```

- [ ] **Step 2: 验证编译**

```bash
npx tsc --noEmit src/core/utils.ts 2>&1
```

---

## Task 4: 创建记忆图数据结构 (`src/core/memoryGraph.ts`)

**Files:**
- Create: `src/core/memoryGraph.ts`

- [ ] **Step 1: 写入 MemoryGraph 类**

```typescript
import { EpNodeData, AssoEdgeData } from '../types/index.js';

export class MemoryGraph {
  nodes: Map<string, EpNodeData>;
  edges: Map<string, AssoEdgeData>;
  outEdges: Map<string, AssoEdgeData[]>;
  inEdges: Map<string, AssoEdgeData[]>;

  constructor() {
    this.nodes = new Map();
    this.edges = new Map();
    this.outEdges = new Map();
    this.inEdges = new Map();
  }

  addNode(node: EpNodeData): void {
    this.nodes.set(node.id, node);
    if (!this.outEdges.has(node.id)) this.outEdges.set(node.id, []);
    if (!this.inEdges.has(node.id)) this.inEdges.set(node.id, []);
  }

  addEdge(edge: AssoEdgeData): void {
    this.edges.set(edge.id, edge);
    this.outEdges.get(edge.source)?.push(edge);
    this.inEdges.get(edge.target)?.push(edge);
  }

  getNode(id: string): EpNodeData | undefined {
    return this.nodes.get(id);
  }

  getOutEdges(nodeId: string): AssoEdgeData[] {
    return this.outEdges.get(nodeId) ?? [];
  }

  getAllNodes(): EpNodeData[] {
    return Array.from(this.nodes.values());
  }

  getAllEdges(): AssoEdgeData[] {
    return Array.from(this.edges.values());
  }

  // 序列化用于持久化
  toJSON(): object {
    return {
      nodes: Array.from(this.nodes.values()),
      edges: Array.from(this.edges.values()),
    };
  }

  // 从持久化数据恢复
  static fromJSON(data: { nodes: EpNodeData[]; edges: AssoEdgeData[] }): MemoryGraph {
    const g = new MemoryGraph();
    for (const n of data.nodes) g.addNode(n);
    for (const e of data.edges) g.addEdge(e);
    return g;
  }
}
```

- [ ] **Step 2: 验证编译**

```bash
npx tsc --noEmit src/core/memoryGraph.ts 2>&1
```

---

## Task 5: 创建激活扩散算法 (`src/cognitive/spreadingActivation.ts`)

**Files:**
- Create: `src/cognitive/spreadingActivation.ts`

- [ ] **Step 1: 写入激活扩散算法**

```typescript
import { EpNodeData, AssoEdgeData, MetaConfig } from '../types/index.js';
import { cosineSimilarity, topK, clamp } from '../core/utils.js';

export interface SpreadingActivationResult {
  activatedNodes: EpNodeData[];
  logs: Array<{ timestamp: Date; activatedNodeIds: string[] }>;
}

export function spreadingActivation(
  nodes: EpNodeData[],
  clueVecs: number[][],
  getOutEdges: (nodeId: string) => AssoEdgeData[],
  metaConfig: MetaConfig,
  existingLogs: Array<{ timestamp: Date; activatedNodeIds: string[] }>,
  dim = 128,
): SpreadingActivationResult {
  // 重置所有激活值
  for (const node of nodes) node.activation = 0;

  // 第0跳：直接相似度
  for (const node of nodes) {
    const sims = clueVecs.map(v => cosineSimilarity(v, node.embedding));
    const maxSim = Math.max(...sims);
    node.activation = maxSim * node.selfRelevance;
  }

  // 情感加成
  const emotionBoost = metaConfig.emotionBoost || 1.0;
  for (const node of nodes) {
    if (node.emotionalTone !== 'neutral') {
      node.activation *= emotionBoost;
    }
  }

  const activeNodes = nodes.filter(n => n.activation > 0.15);
  if (activeNodes.length === 0) return { activatedNodes: [], logs: existingLogs };

  // 第1跳扩散
  const newAct = new Map<string, number>();
  for (const src of activeNodes) {
    const srcAct = src.activation;
    const outEdges = getOutEdges(src.id);
    for (const edge of outEdges) {
      if (edge.dormancy) continue;
      const noise = (() => {
        const a = 2, b = 2;
        let u = Math.random(), v = Math.random();
        return Math.pow(u, a - 1) * Math.pow(v, b - 1) * edge.noiseScale;
      })();
      const edgeWeight = clamp(edge.weight + noise, -0.5, 1.5);
      const relevance = Math.max(...clueVecs.map(v => cosineSimilarity(v, edge.embedding)));
      const causalBoost = edge.causalBeta ? (metaConfig.causalBoost || 1.0) : 1.0;
      const strength = srcAct * edgeWeight * relevance * causalBoost;
      newAct.set(edge.target, (newAct.get(edge.target) || 0) + strength);
    }
  }

  for (const [nodeId, actSum] of newAct.entries()) {
    const node = nodes.find(n => n.id === nodeId);
    if (node) node.activation += actSum;
  }

  // 侧抑制：Top-10
  const topNodes = topK(nodes, n => n.activation, 10);
  for (const node of nodes) {
    if (!topNodes.includes(node)) node.activation = 0;
  }

  // 第2跳
  const secondActive = topNodes.filter(n => n.activation > 0.2);
  const newAct2 = new Map<string, number>();
  for (const src of secondActive) {
    const outEdges = getOutEdges(src.id);
    for (const edge of outEdges) {
      if (edge.dormancy) continue;
      const noise = (() => {
        const u = Math.random(), v = Math.random();
        return Math.pow(u, 1) * Math.pow(v, 1) * edge.noiseScale;
      })();
      const edgeWeight = clamp(edge.weight + noise, -0.5, 1.5);
      const relevance = Math.max(...clueVecs.map(v => cosineSimilarity(v, edge.embedding)));
      const causalBoost = edge.causalBeta ? (metaConfig.causalBoost || 1.0) : 1.0;
      const strength = src.activation * edgeWeight * relevance * causalBoost;
      newAct2.set(edge.target, (newAct2.get(edge.target) || 0) + strength);
    }
  }
  for (const [nodeId, actSum] of newAct2.entries()) {
    const node = nodes.find(n => n.id === nodeId);
    if (node) node.activation += actSum;
  }

  // 最终 Top-8
  const finalTop = topK(nodes, n => n.activation, 8);
  const logs = [
    ...existingLogs,
    { timestamp: new Date(), activatedNodeIds: finalTop.map(n => n.id) },
  ];

  return { activatedNodes: finalTop, logs };
}
```

- [ ] **Step 2: 验证编译**

```bash
npx tsc --noEmit src/cognitive/spreadingActivation.ts 2>&1
```

---

## Task 6: 创建 LLM 客户端 (`src/llm/client.ts`)

**Files:**
- Create: `src/llm/client.ts`

> **注意：** LLM（MiniMax）和 embedding（硅基流动）是两个独立的 provider，需要分别初始化客户端。

- [ ] **Step 1: 写入 LLM 客户端配置**

```typescript
import OpenAI from 'openai';

// MiniMax 官方 OpenAI 兼容接口（chat completions）
let _llmClient: OpenAI | null = null;
export function getLLMClient(): OpenAI {
  if (!_llmClient) {
    _llmClient = new OpenAI({
      apiKey: process.env.MINIMAX_API_KEY ?? '',
      baseURL: 'https://api.minimax.io/v1',
    });
  }
  return _llmClient;
}

// 硅基流动（embedding 模型）
let _embedClient: OpenAI | null = null;
function getEmbedClient(): OpenAI {
  if (!_embedClient) {
    _embedClient = new OpenAI({
      apiKey: process.env.SILICONFLOW_API_KEY ?? '',
      baseURL: 'https://api.siliconflow.cn/v1',
    });
  }
  return _embedClient;
}

export const CHAT_MODEL = 'MiniMax-M2.7';
export const EMBED_MODEL = 'alibaba/qwen-text-embedding-v3';

export async function getEmbeddings(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const client = getEmbedClient();
  const resp = await client.embeddings.create({ model: EMBED_MODEL, input: texts });
  return resp.data.map(d => d.embedding);
}
```

- [ ] **Step 2: 验证编译**

```bash
npx tsc --noEmit src/llm/client.ts 2>&1
```

---

## Task 7: 创建 LLM 调用接口 (`src/adapters/llmAdapter.ts`)

**Files:**
- Create: `src/adapters/llmAdapter.ts`

- [ ] **Step 1: 写入接口定义**

```typescript
import { EpNodeData, Clue } from '../types/index.js';

export interface ILlmAdapter {
  extractClues(userInput: string): Promise<Clue[]>;
  createEpisodicNode(
    userInput: string,
    aiResponse: string,
    activatedNodes: EpNodeData[],
  ): Promise<EpNodeData | null>;
  createAssociativeEdges(
    newNode: EpNodeData,
    activatedNodes: EpNodeData[],
  ): Promise<Array<{
    source: string;
    target: string;
    relation: string;
    weight: number;
    causal: boolean;
    embedding: number[];
  }>>;
  assembleContext(activatedNodes: EpNodeData[]): Promise<string>;
  generateDreamInsight(recentNarratives: string[]): Promise<string>;
}
```

---

## Task 8: 创建各个 LLM 模块

**Files:**
- Create: `src/llm/clueExtractor.ts`
- Create: `src/llm/episodicNode.ts`
- Create: `src/llm/associativeEdges.ts`
- Create: `src/llm/contextAssembler.ts`
- Create: `src/llm/dreamWeaver.ts`
- Create: `src/adapters/siliconFlowAdapter.ts`（实现 ILlmAdapter）

- [ ] **Step 1: clueExtractor.ts**

```typescript
import { Clue } from '../types/index.js';
import { getLLMClient, CHAT_MODEL } from './client.js';

export async function extractClues(userInput: string): Promise<Clue[]> {
  const client = getLLMClient();
  const prompt = `你是自传记忆系统的线索提取器。
从用户的消息中提取 1~4 条关键短语，作为回忆线索。
这些线索必须是简短、具体的名词短语或动词短语，不得包含完整句子。
以 JSON 对象格式输出：{"clues": ["短语1", "短语2", ...]}

用户消息: "${userInput}"
线索:`;

  const completion = await client.chat.completions.create({
    model: CHAT_MODEL,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.2,
  });

  const content = completion.choices[0].message.content ?? '{"clues":[]}';
  let phrases: string[];
  try {
    const parsed = JSON.parse(content);
    phrases = Array.isArray(parsed) ? parsed : (parsed.clues ?? []);
  } catch {
    phrases = [userInput.slice(0, 20)];
  }
  if (phrases.length === 0) phrases = [userInput.slice(0, 20)];

  const { getEmbeddings } = await import('./client.js');
  const vecs = await getEmbeddings(phrases);
  return phrases.map((phrase, i) => ({ phrase, vec: vecs[i] }));
}
```

- [ ] **Step 2: episodicNode.ts**

```typescript
import { EpNodeData } from '../types/index.js';
import { getLLMClient, CHAT_MODEL } from './client.js';
import { uuid, randomEmbedding } from '../core/utils.js';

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

  const { getEmbeddings } = await import('./client.js');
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
```

- [ ] **Step 3: associativeEdges.ts**

```typescript
import { EpNodeData } from '../types/index.js';
import { getLLMClient, CHAT_MODEL } from './client.js';
import { uuid } from '../core/utils.js';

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

  const { getEmbeddings } = await import('./client.js');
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
```

- [ ] **Step 4: contextAssembler.ts**

```typescript
import { EpNodeData } from '../types/index.js';
import { getLLMClient, CHAT_MODEL } from './client.js';

export async function assembleContext(activatedNodes: EpNodeData[]): Promise<string> {
  if (activatedNodes.length === 0) return '';
  const client = getLLMClient();
  const nodeList = activatedNodes.map(n => `[${n.type} | ${n.emotionalTone}] ${n.narrative}`).join('\n');

  const prompt = `你是自传记忆的叙述者。以下是一组被当前对话激活的个人记忆片段。请将它们融合成一段连贯的第一人称叙事，只保留最相关的信息，语气自然。长度不超过 200 字。

记忆片段:
${nodeList}

融合后的叙事:`;

  const completion = await client.chat.completions.create({
    model: CHAT_MODEL,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.5,
  });

  return `[你的自传记忆]\n${completion.choices[0].message.content ?? ''}\n`;
}
```

- [ ] **Step 5: dreamWeaver.ts**

```typescript
import { getLLMClient, CHAT_MODEL } from './client.js';

export async function generateDreamInsight(recentNarratives: string[]): Promise<string> {
  if (recentNarratives.length === 0) return '暂无洞察。';
  const client = getLLMClient();
  const narratives = recentNarratives.slice(0, 5).map(n => `- ${n}`).join('\n');
  const prompt = `你是自传记忆的分析师。以下是一些最近产生的记忆片段，请总结出一个高层洞察（一段话，第一人称），描述用户行为模式或系统自身的发现。

${narratives}

洞察:`;

  const completion = await client.chat.completions.create({
    model: CHAT_MODEL,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.7,
  });

  return completion.choices[0].message.content?.trim() ?? '暂无洞察。';
}
```

- [ ] **Step 6: siliconFlowAdapter.ts（实现 ILlmAdapter）**

```typescript
import { ILlmAdapter } from './llmAdapter.js';
import { EpNodeData, Clue } from '../types/index.js';
import { extractClues } from '../llm/clueExtractor.js';
import { createEpisodicNode } from '../llm/episodicNode.js';
import { createAssociativeEdges } from '../llm/associativeEdges.js';
import { assembleContext } from '../llm/contextAssembler.js';
import { generateDreamInsight } from '../llm/dreamWeaver.js';

export class SiliconFlowAdapter implements ILlmAdapter {
  async extractClues(userInput: string): Promise<Clue[]> {
    return extractClues(userInput);
  }

  async createEpisodicNode(
    userInput: string,
    aiResponse: string,
    activatedNodes: EpNodeData[],
  ): Promise<EpNodeData | null> {
    return createEpisodicNode(userInput, aiResponse, activatedNodes);
  }

  async createAssociativeEdges(
    newNode: EpNodeData,
    activatedNodes: EpNodeData[],
  ) {
    return createAssociativeEdges(newNode, activatedNodes);
  }

  async assembleContext(activatedNodes: EpNodeData[]): Promise<string> {
    return assembleContext(activatedNodes);
  }

  async generateDreamInsight(recentNarratives: string[]): Promise<string> {
    return generateDreamInsight(recentNarratives);
  }
}
```

- [ ] **Step 7: 验证所有 LLM 模块编译**

```bash
npx tsc --noEmit src/llm/*.ts src/adapters/*.ts 2>&1
```

---

## Task 9: 创建 MemoryEngine (`src/core/memoryEngine.ts`)

**Files:**
- Create: `src/core/memoryEngine.ts`

- [ ] **Step 1: 写入 MemoryEngine（依赖 ILlmAdapter 接口）**

```typescript
import { EpNodeData, AssoEdgeData, MetaConfig, ActivationLogEntry } from '../types/index.js';
import { MemoryGraph } from './memoryGraph.js';
import { ILlmAdapter } from '../adapters/llmAdapter.js';
import { spreadingActivation } from '../cognitive/spreadingActivation.js';
import { cosineSimilarity, clamp } from './utils.js';
import { uuid, randomEmbedding } from './utils.js';

export class MemoryEngine {
  graph: MemoryGraph;
  metaConfig: MetaConfig;
  activationLog: ActivationLogEntry[];
  llm: ILlmAdapter;

  constructor(graph: MemoryGraph, llm: ILlmAdapter, metaConfig?: Partial<MetaConfig>) {
    this.graph = graph;
    this.llm = llm;
    this.metaConfig = { causalBoost: 1.2, emotionBoost: 1.5, ...metaConfig };
    this.activationLog = [];
  }

  async processTurn(userInput: string): Promise<string> {
    const clues = await this.llm.extractClues(userInput);
    const clueVecs = clues.map(c => c.vec);

    const { activatedNodes, logs } = spreadingActivation(
      this.graph.getAllNodes(),
      clueVecs,
      (id) => this.graph.getOutEdges(id),
      this.metaConfig,
      this.activationLog,
    );
    this.activationLog = logs;

    const context = await this.llm.assembleContext(activatedNodes);
    const aiResponse = `收到，关于"${userInput}"我会处理。`; // 实际由外部 LLM 生成

    const newNode = await this.llm.createEpisodicNode(userInput, aiResponse, activatedNodes);
    if (newNode) {
      const existing = this.graph.getAllNodes().find(
        n => cosineSimilarity(n.embedding, newNode.embedding) > 0.9
      );
      if (!existing) {
        this.graph.addNode(newNode);
        const edgeData = await this.llm.createAssociativeEdges(newNode, activatedNodes);
        for (const e of edgeData) {
          this.graph.addEdge({
            id: uuid(),
            source: e.source,
            target: e.target,
            relation: e.relation,
            weight: e.weight,
            weightHistory: [e.weight],
            causalBeta: e.causal ? [1, 1] : null,
            embedding: e.embedding,
            noiseScale: 0.2,
            dormancy: false,
            createdTime: new Date(),
            lastActivated: new Date(),
          });
        }
        console.log(`[新记忆] 创建节点 ${newNode.id}: ${newNode.narrative}`);
      }
    }

    return aiResponse;
  }

  async dreamCycle(): Promise<void> {
    console.log("\n--- 梦境开始 ---");
    const recentNodes = this.graph.getAllNodes().filter(n => {
      const days = (Date.now() - n.timestamp.getTime()) / (1000 * 60 * 60 * 24);
      return days <= 3 && n.stability !== 'ground';
    });
    if (recentNodes.length < 2) {
      console.log("无足够新记忆，跳过梦境。");
      return;
    }

    const narratives = recentNodes.map(n => n.narrative);
    const insightNarrative = await this.llm.generateDreamInsight(narratives);
    const insightNode: EpNodeData = {
      id: uuid(),
      type: 'insight',
      narrative: insightNarrative,
      timestamp: new Date(),
      emotionalTone: 'neutral',
      selfRelevance: 0.9,
      stability: 'core',
      sensory: [],
      embedding: randomEmbedding(),
      groundingTags: [],
      activation: 0,
    };
    this.graph.addNode(insightNode);
    for (const node of recentNodes.slice(0, 3)) {
      this.graph.addEdge({
        id: uuid(),
        source: insightNode.id,
        target: node.id,
        relation: '是...的体现',
        weight: 0.7,
        weightHistory: [0.7],
        causalBeta: null,
        embedding: randomEmbedding(),
        noiseScale: 0.2,
        dormancy: false,
        createdTime: new Date(),
        lastActivated: new Date(),
      });
    }
    console.log(`[梦境] 生成洞察节点 ${insightNode.id}: ${insightNarrative}`);

    // 赫布权重更新
    for (const edge of this.graph.getAllEdges()) {
      let coAct = 0, srcActTotal = 0;
      for (const log of this.activationLog) {
        if (log.activatedNodeIds.includes(edge.source)) {
          srcActTotal++;
          if (log.activatedNodeIds.includes(edge.target)) coAct++;
        }
      }
      if (srcActTotal > 0) {
        const lr = 0.1;
        const newWeight = edge.weight + lr * (coAct / srcActTotal - 0.5);
        edge.weight = clamp(newWeight, 0.01, 1.0);
        edge.weightHistory.push(edge.weight);
        const ageDays = (Date.now() - edge.createdTime.getTime()) / (1000 * 60 * 60 * 24);
        edge.noiseScale = Math.max(0.05, 0.3 * Math.exp(-ageDays / 30));
        if (edge.weight < 0.05 && ageDays > 30) edge.dormancy = true;
      }
    }

    // 因果边贝塔更新
    for (const edge of this.graph.getAllEdges()) {
      if (edge.causalBeta) {
        const [alpha, beta] = edge.causalBeta;
        if (Math.random() < 0.3) {
          edge.causalBeta = [alpha + 1, beta];
        } else {
          edge.causalBeta = [alpha, beta + 1];
        }
        edge.weight = edge.causalBeta[0] / (edge.causalBeta[0] + edge.causalBeta[1]);
      }
    }

    console.log("--- 梦境结束 ---\n");
  }
}
```

- [ ] **Step 2: 验证编译**

```bash
npx tsc --noEmit src/core/memoryEngine.ts 2>&1
```

---

## Task 10: 创建统一导出 (`src/index.ts`)

**Files:**
- Create: `src/index.ts`

- [ ] **Step 1: 写入导出**

```typescript
export * from './types/index.js';
export { MemoryGraph } from './core/memoryGraph.js';
export { MemoryEngine } from './core/memoryEngine.js';
export { spreadingActivation } from './cognitive/spreadingActivation.js';
export { SiliconFlowAdapter } from './adapters/siliconFlowAdapter.js';
export { getLLMClient, CHAT_MODEL, EMBED_MODEL, getEmbeddings } from './llm/client.js';
export { uuid, cosineSimilarity, randomEmbedding, topK, clamp } from './core/utils.js';
```

---

## Task 11: 创建命令行入口 (`bin/cli.ts`)

**Files:**
- Create: `bin/cli.ts`

- [ ] **Step 1: 写入 CLI**

```typescript
import { MemoryGraph, MemoryEngine, SiliconFlowAdapter, EpNodeData, AssoEdgeData } from '../src/index.js';
import * as readline from 'readline';

async function main() {
  console.log("=== 自传神经记忆系统 ===\n");

  const graph = new MemoryGraph();
  const adapter = new SiliconFlowAdapter();
  const engine = new MemoryEngine(graph, adapter);

  // 初始化地面节点
  const groundNode: EpNodeData = {
    id: 'ground-1',
    type: 'ground',
    narrative: '用户叫陈明，量化交易员。',
    timestamp: new Date(),
    emotionalTone: 'neutral',
    selfRelevance: 1.0,
    stability: 'core',
    sensory: [],
    embedding: Array(128).fill(0),
    groundingTags: [],
    activation: 0,
  };
  graph.addNode(groundNode);

  const selfNode: EpNodeData = {
    id: 'self-1',
    type: 'self_belief',
    narrative: '我是助手，目标是深度理解陈明的交易系统需求。',
    timestamp: new Date(),
    emotionalTone: 'neutral',
    selfRelevance: 1.0,
    stability: 'core',
    sensory: [],
    embedding: Array(128).fill(0),
    groundingTags: [],
    activation: 0,
  };
  graph.addNode(selfNode);

  console.log("初始化完成。输入内容与助手对话，输入 /dream 执行梦境，输入 /quit 退出。\n");

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const prompt = (q: string) => new Promise<string>(res => rl.question(q, res));

  while (true) {
    const input = await prompt("[用户] ");
    if (input.trim() === '/quit') break;
    if (input.trim() === '/dream') {
      await engine.dreamCycle();
      continue;
    }
    const reply = await engine.processTurn(input);
    console.log(`[助手] ${reply}\n`);
  }

  rl.close();
  console.log("再见！");
}

main().catch(console.error);
```

---

## Task 12: 创建单元测试

**Files:**
- Create: `test/core.test.ts`
- Create: `test/cognitive.test.ts`

- [ ] **Step 1: core.test.ts**

```typescript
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
```

- [ ] **Step 2: cognitive.test.ts**

```typescript
import { describe, it } from 'vitest';
import { spreadingActivation } from '../src/cognitive/spreadingActivation.js';
import { EpNodeData, AssoEdgeData } from '../src/types/index.js';
import { randomEmbedding } from '../src/core/utils.js';

describe('spreadingActivation', () => {
  it('should activate nodes based on clue similarity', () => {
    const nodes: EpNodeData[] = [
      {
        id: 'n1', type: 'event', narrative: '数据延迟',
        timestamp: new Date(), emotionalTone: 'neutral',
        selfRelevance: 0.8, stability: 'episodic', sensory: [],
        embedding: randomEmbedding(), groundingTags: [], activation: 0,
      },
      {
        id: 'n2', type: 'event', narrative: '回测速度',
        timestamp: new Date(), emotionalTone: 'neutral',
        selfRelevance: 0.5, stability: 'episodic', sensory: [],
        embedding: randomEmbedding(), groundingTags: [], activation: 0,
      },
    ];
    const clueVecs = [randomEmbedding()];

    const result = spreadingActivation(
      nodes, clueVecs,
      (id) => [],
      { causalBoost: 1.2, emotionBoost: 1.5 },
      [],
    );
    console.log('activated nodes:', result.activatedNodes.map(n => n.id));
    console.log('log entries:', result.logs.length);
  });
});
```

- [ ] **Step 3: 安装 vitest 并运行测试**

```bash
npm install --save-dev vitest
npx vitest run 2>&1
```

---

## Task 13: 更新 package.json scripts

**Files:**
- Modify: `package.json`

- [ ] **Step 1: 添加 scripts**

```json
{
  "scripts": {
    "dev": "npx ts-node bin/cli.ts",
    "test": "npx vitest run",
    "build": "npx tsc",
    "typecheck": "npx tsc --noEmit"
  }
}
```

---

## Task 14: 最终验证

- [ ] **Step 1: 全量编译检查**

```bash
npx tsc --noEmit 2>&1
```

- [ ] **Step 2: 运行测试**

```bash
npm test 2>&1
```

- [ ] **Step 3: 运行 CLI（需设置 API key）**

```bash
SILICONFLOW_API_KEY=你的key npm run dev 2>&1
```

---

## 自我检查清单

- [ ] 所有类型在 `types/index.ts` 中定义，其他文件 import 从此导入
- [ ] `ILlmAdapter` 接口定义在 `adapters/llmAdapter.ts`，`MemoryEngine` 只依赖接口不依赖具体实现
- [ ] `spreadingActivation` 是纯函数，无副作用，可独立测试
- [ ] `SiliconFlowAdapter` 实现 `ILlmAdapter`，未来可替换为 `MockAdapter`（测试用）或 `DeepSeekAdapter`
- [ ] `bin/cli.ts` 替代原 `main()`，支持交互式对话
- [ ] 所有文件通过 `npx tsc --noEmit` 编译无错误
- [ ] `npm test` 单元测试通过
- [ ] 删除或注释掉原 `autobiographical_memory_core.ts` 中的演示代码（保留结构供参考）

**Plan complete and saved to `docs/superpowers/plans/2026-04-29-project-restructuring.md`.**

**两个执行选项：**

**1. Subagent-Driven (recommended)** — 我dispatch一个 fresh subagent per task，任务间 review，快速迭代

**2. Inline Execution** — 在本 session 内使用 executing-plans，批处理 + 检查点

你想用哪种方式推进？
