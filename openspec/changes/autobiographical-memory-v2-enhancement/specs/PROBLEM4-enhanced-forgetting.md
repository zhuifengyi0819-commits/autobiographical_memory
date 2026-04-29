# SPEC: RAG Conversation Capability (RAG 对话能力)

## 1. Concept & Vision

将 `processTurn` 从硬编码假响应改造为真正的 RAG 流程：
1. 用户输入 → 激活扩散召回相关记忆
2. 组装上下文（叙事+记忆片段）→ 调用 MiniMax M2.7 生成有意义的回复
3. 视情况创建或不创建记忆节点

## 2. Design

### 2.1 新 processTurn 流程

```typescript
async processTurn(userInput: string, ownerId: string = 'default'): Promise<string> {
  // Step 1: 激活扩散召回
  const clues = await this.llm.extractClues(userInput);
  const clueVecs = clues.map(c => c.vec);
  const { activatedNodes } = spreadingActivation(/* ... */);

  // Step 2: 组装 RAG 上下文
  const memoryContext = await this.llm.assembleContext(activatedNodes);

  // Step 3: 构建 RAG prompt
  const conversationHistory = this.getRecentConversations?.(ownerId, limit=10) ?? [];
  const ragPrompt = this.buildRagPrompt(userInput, memoryContext, conversationHistory);

  // Step 4: 调用 LLM 生成真实回复
  const aiResponse = await this.llm.generateResponse(ragPrompt);

  // Step 5: 判断是否需要创建记忆（可选）
  const shouldRemember = await this.llm.shouldCreateMemory(userInput, aiResponse, activatedNodes);
  if (shouldRemember) {
    const newNode = await this.llm.createEpisodicNode(userInput, aiResponse, activatedNodes);
    if (newNode) { /* 添加节点和边 */ }
  }

  this.autoSave();
  return aiResponse;
}
```

### 2.2 扩展 ILlmAdapter 接口

```typescript
interface ILlmAdapter {
  extractClues(userInput: string): Promise<Clue[]>;
  createEpisodicNode(userInput: string, aiResponse: string, activatedNodes: EpNodeData[]): Promise<EpNodeData | null>;
  createAssociativeEdges(newNode: EpNodeData, activatedNodes: EpNodeData[]): Promise<AssoEdgeData[]>;
  assembleContext(activatedNodes: EpNodeData[]): Promise<string>;
  generateDreamInsight(recentNarratives: string[]): Promise<string>;
  // NEW:
  generateResponse(ragPrompt: string): Promise<string>;         // RAG 对话生成
  shouldCreateMemory(userInput: string, aiResponse: string, activatedNodes: EpNodeData[]): Promise<boolean>;  // 判断是否记忆
  buildRagPrompt(userInput: string, memoryContext: string, history: Array<{role: string; content: string}>): string; // 拼装 prompt
}
```

### 2.3 ConversationHistory 管理

在 `MemoryEngine` 或新 `ConversationWindow` 类中维护最近 N 轮对话：

```typescript
interface ConversationEntry {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

class ConversationWindow {
  private history: Map<string, ConversationEntry[]>;  // ownerId → history
  private maxHistory: number = 10;

  add(ownerId: string, role: 'user' | 'assistant', content: string): void;
  getHistory(ownerId: string, limit?: number): ConversationEntry[];
  clear(ownerId: string): void;
}
```

### 2.4 buildRagPrompt 示例

```
【系统】
你是一个有帮助的AI助手，配备自传神经记忆系统。你会基于用户的个人记忆生成个性化回复。

【记忆上下文】
{memoryContext}

【最近对话】
{conversationHistory}

【当前对话】
用户: {userInput}
助手:
```

## 3. Acceptance Criteria

- [ ] `processTurn` 返回真实 LLM 生成的回复（非硬编码）
- [ ] 对话多轮后，上下文窗口内历史记录被保留
- [ ] 记忆创建判断由 LLM 决定（非每次都创建）
- [ ] RAG prompt 模板可配置
- [ ] `ILlmAdapter` 所有方法均有完整实现
- [ ] CLI REPL 中 `/memory` 和 `/search` 行为正确

## 4. Edge Cases

- `activatedNodes` 为空 → 正常 RAG（仅用系统 prompt）
- LLM API 超时 → 返回兜底回复，捕获异常不崩溃
- 连续快速调用 → 异步队列或并发控制
