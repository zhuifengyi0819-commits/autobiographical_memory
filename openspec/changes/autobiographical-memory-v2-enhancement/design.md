# Design: autobiographical_memory V2 增强

## 1. 架构总览

```
src/
  cognitive/
    vectorIndex.ts        # [NEW] 向量索引接口 + BinningVectorIndex 实现
    spreadingActivation.ts # [FIX] 修复 O(N²) + clue 融合
    semanticSearch.ts      # [REFACTOR] 接入 VectorIndex
    forgetting.ts         # [ENHANCE] 双因子遗忘
    metaRuleEngine.ts     # [unchanged]
    documentIngester.ts   # [unchanged]
  llm/
    client.ts             # [REFACTOR] 统一 embedding 模型
    clueExtractor.ts      # [unchanged]
    episodicNode.ts       # [REFACTOR] 移除重复 embedding 调用
    associativeEdges.ts   # [REFACTOR] 移除重复 embedding 调用
    contextAssembler.ts   # [ENHANCE] 支持对话历史
    dreamWeaver.ts        # [unchanged]
    conversation.ts        # [NEW] ConversationWindow + buildRagPrompt
    adapterImpl.ts        # [NEW] LLMAdapter 默认实现（含 generateResponse）
  adapters/
    llmAdapter.ts         # [ENHANCE] 新增 3 个方法签名
    siliconFlowAdapter.ts # [REFACTOR] 实现新增接口
  engine/
    memoryEngine.ts       # [REFACTOR] RAG processTurn + ConversationWindow
  test/
    cognitive.test.ts     # [ENHANCE] 新增 VectorIndex + forgetting 测试
    engine.test.ts        # [NEW] processTurn + dreamCycle 测试
    spreadingActivation.test.ts  # [NEW] 激活扩散专项测试
    vectorIndex.test.ts   # [NEW] 向量索引测试
```

## 2. VectorIndex 实现

### 2.1 BinningVectorIndex 详细设计

```typescript
// src/cognitive/vectorIndex.ts

export interface VectorIndex {
  build(nodes: Array<{ id: string; embedding: number[] }>): void;
  insert(id: string, embedding: number[]): void;
  remove(id: string): void;
  search(query: number[], topK: number): Array<{ id: string; score: number }>;
  clear(): void;
}

export class BinningVectorIndex implements VectorIndex {
  private dim: number;
  private nBins: number;
  private vectors: Map<string, number[]>;      // id → embedding
  private binAssignments: Map<string, string>;  // id → binKey
  private bins: Map<string, Set<string>>;        // binKey → ids

  constructor(dim: number = 1024, nBins: number = 64) {
    this.dim = dim;
    this.nBins = nBins;
    this.vectors = new Map();
    this.binAssignments = new Map();
    this.bins = new Map();
  }

  // 计算向量属于哪个 bin（基于余弦相似度到量化中心的距离）
  private getBinKey(embedding: number[]): string {
    // 简化：对向量每个维度分桶，取前 nBins 个维度计算哈希
    const hashParts: string[] = [];
    for (let i = 0; i < Math.min(this.dim, 16); i++) {
      const bin = Math.floor((embedding[i] + 1) / 2 * 8); // 归一化到 [0, 7]
      hashParts.push(`${i}:${bin}`);
    }
    return hashParts.join('|');
  }

  build(nodes: Array<{ id: string; embedding: number[] }>): void {
    this.clear();
    for (const { id, embedding } of nodes) {
      this.insert(id, embedding);
    }
  }

  insert(id: string, embedding: number[]): void {
    if (embedding.length !== this.dim) {
      throw new Error(`Embedding dim mismatch: expected ${this.dim}, got ${embedding.length}`);
    }
    // 移除旧位置（如果存在）
    this.remove(id);
    this.vectors.set(id, embedding);
    const binKey = this.getBinKey(embedding);
    this.binAssignments.set(id, binKey);
    if (!this.bins.has(binKey)) this.bins.set(binKey, new Set());
    this.bins.get(binKey)!.add(id);
  }

  remove(id: string): void {
    const binKey = this.binAssignments.get(id);
    if (binKey) {
      this.bins.get(binKey)?.delete(id);
      this.binAssignments.delete(id);
    }
    this.vectors.delete(id);
  }

  search(query: number[], topK: number): Array<{ id: string; score: number }> {
    if (this.vectors.size === 0) return [];

    // Step 1: 找到 query 最近的若干个 bin（简化：只用 query 所在 bin）
    const queryBinKey = this.getBinKey(query);
    const candidateIds = new Set<string>();

    // 扩展搜索：query bin 本身 + 相邻 bin
    const allBinKeys = [...this.bins.keys()];
    for (const binKey of allBinKeys) {
      // 简单距离：计算 binKey 和 queryBinKey 的重叠程度
      const qParts = new Set(queryBinKey.split('|'));
      const bParts = new Set(binKey.split('|'));
      const overlap = [...qParts].filter(p => bParts.has(p)).length;
      if (overlap >= 8) {  // 至少 50% 重叠
        this.bins.get(binKey)?.forEach(id => candidateIds.add(id));
      }
    }

    // Step 2: 在候选集上暴力计算 cosine similarity
    const results: Array<{ id: string; score: number }> = [];
    for (const id of candidateIds) {
      const emb = this.vectors.get(id)!;
      const score = cosineSimilarity(query, emb);
      results.push({ id, score });
    }

    // Step 3: 如果候选太少，补充全局最近邻（fallback to brute force all）
    if (results.length < topK) {
      for (const [id, emb] of this.vectors) {
        if (!candidateIds.has(id)) {
          results.push({ id, score: cosineSimilarity(query, emb) });
        }
      }
    }

    return results.sort((a, b) => b.score - a.score).slice(0, topK);
  }

  clear(): void {
    this.vectors.clear();
    this.binAssignments.clear();
    this.bins.clear();
  }
}
```

## 3. SpreadingActivation 修复

### 3.1 关键改动

```typescript
// src/cognitive/spreadingActivation.ts

// 改动 1: 预建 nodeMap，消除循环内 find()
const nodeMap = new Map<string, EpNodeData>();
for (const node of allNodes) nodeMap.set(node.id, node);

// 改动 2: clue 加权融合（max → avg）
let avgSim = clueVecs.length > 0 ? weightedSim / clueVecs.length : 0;

// 改动 3: 缓存 actMap 迭代结果，避免边迭代时动态修改导致问题
const sorted = [...actMap.entries()].sort((a, b) => b[1] - a[1]);
```

## 4. RAG Conversation 流程

### 4.1 ConversationWindow

```typescript
// src/llm/conversation.ts

export interface ConversationEntry {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export class ConversationWindow {
  private history: Map<string, ConversationEntry[]> = new Map();
  private maxHistory: number = 10;

  add(ownerId: string, role: 'user' | 'assistant', content: string): void {
    if (!this.history.has(ownerId)) this.history.set(ownerId, []);
    const entries = this.history.get(ownerId)!;
    entries.push({ role, content, timestamp: new Date() });
    if (entries.length > this.maxHistory) entries.shift();
  }

  getHistory(ownerId: string, limit?: number): ConversationEntry[] {
    const entries = this.history.get(ownerId) ?? [];
    return limit ? entries.slice(-limit) : entries;
  }

  clear(ownerId: string): void {
    this.history.delete(ownerId);
  }

  formatForPrompt(ownerId: string, limit: number = 10): string {
    const entries = this.getHistory(ownerId, limit);
    return entries.map(e => `${e.role === 'user' ? '用户' : '助手'}: ${e.content}`).join('\n');
  }
}
```

### 4.2 RAG Prompt 构建

```typescript
// src/llm/adapterImpl.ts

export function buildRagPrompt(
  userInput: string,
  memoryContext: string,
  conversationHistory: string,
): string {
  return `【系统】
你是一个配备自传神经记忆系统的AI助手。你会根据用户的个人记忆和对话历史，生成个性化、有帮助的回复。

【记忆上下文】
${memoryContext || '（暂无相关记忆）'}

【最近对话】
${conversationHistory || '（无历史对话）'}

【当前对话】
用户: ${userInput}
助手:`;
}
```

## 5. 增强遗忘机制

### 5.1 分离的遗忘函数

```typescript
// src/cognitive/forgetting.ts

export interface ForgettingResult {
  archivedNodes: number;
  prunedEdges: number;
  totalNodes: number;
  totalEdges: number;
}

export function applyNodeForgetting(
  graph: MemoryGraph,
  activationLog: ActivationLogEntry[],
  config: ForgettingConfig = {}
): { archived: number } {
  // 双因子：激活频率 + 时间衰减
}

export function applyEdgeForgetting(
  graph: MemoryGraph,
  config: ForgettingConfig = {}
): { pruned: number } {
  // 边权重 + 共激活方差
}
```

## 6. 测试策略

| 文件 | 测试内容 |
|------|----------|
| `vectorIndex.test.ts` | BinningVectorIndex 的 build/search/insert/remove |
| `spreadingActivation.test.ts` | clue融合/预计算查找表/侧抑制 |
| `forgetting.test.ts` | 节点/边遗忘/双因子公式 |
| `engine.test.ts` | processTurn RAG 流程/conversationWindow |
| `cognitive.test.ts` | 扩展覆盖 semanticSearch/documentIngester |

---

## 7. 文件变更汇总

| 操作 | 文件路径 |
|------|----------|
| CREATE | `src/cognitive/vectorIndex.ts` |
| CREATE | `src/llm/conversation.ts` |
| CREATE | `src/llm/adapterImpl.ts` |
| CREATE | `test/vectorIndex.test.ts` |
| CREATE | `test/spreadingActivation.test.ts` |
| CREATE | `test/engine.test.ts` |
| MODIFY | `src/cognitive/spreadingActivation.ts` |
| MODIFY | `src/cognitive/semanticSearch.ts` |
| MODIFY | `src/cognitive/forgetting.ts` |
| MODIFY | `src/adapters/llmAdapter.ts` |
| MODIFY | `src/adapters/siliconFlowAdapter.ts` |
| MODIFY | `src/llm/client.ts` |
| MODIFY | `src/core/memoryEngine.ts` |
| MODIFY | `src/llm/contextAssembler.ts` |
| MODIFY | `src/index.ts` |
| MODIFY | `bin/cli.ts` |
| MODIFY | `bin/server.ts` |
