# Tasks: autobiographical_memory V2 Enhancement

> **Total Tasks:** 12
> **Precondition:** All tasks follow TDD. Run `npm run test` after each task. Commit after each passing task.

---

## Task 1: Create VectorIndex Interface and BinningVectorIndex

**Objective:** Create the vector index layer with ANN support.

**Files:**
- Create: `src/cognitive/vectorIndex.ts`
- Create: `test/vectorIndex.test.ts`

**Step 1: Write failing test**

```typescript
// test/vectorIndex.test.ts
import { describe, it, expect } from 'vitest';
import { VectorIndex, BinningVectorIndex } from '../src/cognitive/vectorIndex';

describe('BinningVectorIndex', () => {
  it('should build index and search for top-K', () => {
    const index = new BinningVectorIndex(128, 64);
    const nodes = [
      { id: 'a', embedding: Array.from({ length: 128 }, () => Math.random()) },
      { id: 'b', embedding: Array.from({ length: 128 }, () => Math.random()) },
      { id: 'c', embedding: Array.from({ length: 128 }, () => Math.random()) },
    ];
    index.build(nodes);
    const results = index.search(nodes[0].embedding, 2);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].id).toBe('a'); // self should be highest
  });

  it('should insert and search new node', () => {
    const index = new BinningVectorIndex(128, 64);
    index.insert('x', Array.from({ length: 128 }, () => 0.5));
    const results = index.search(Array.from({ length: 128 }, () => 0.5), 1);
    expect(results[0].id).toBe('x');
  });

  it('should remove node', () => {
    const index = new BinningVectorIndex(128, 64);
    index.insert('y', Array.from({ length: 128 }, () => 0.3));
    index.remove('y');
    const results = index.search(Array.from({ length: 128 }, () => 0.3), 1);
    expect(results.find(r => r.id === 'y')).toBeUndefined();
  });

  it('should throw on dim mismatch', () => {
    const index = new BinningVectorIndex(128, 64);
    expect(() => index.insert('z', Array.from({ length: 64 }, () => 0.1))).toThrow();
  });
});
```

**Step 2: Run test — expect FAIL**

```bash
cd /Users/zhy/Desktop/ai_service/autobiographical_memory
npx vitest run test/vectorIndex.test.ts
```

**Step 3: Write minimal implementation** (implement VectorIndex interface + BinningVectorIndex per design.md)

**Step 4: Run test — expect PASS**

**Step 5: Run full test suite**

```bash
npm run test
```

**Step 6: Commit**

```bash
git add src/cognitive/vectorIndex.ts test/vectorIndex.test.ts
git commit -m "feat(vector): add BinningVectorIndex with build/search/insert/remove"
```

---

## Task 2: Refactor semanticSearch to Use VectorIndex

**Objective:** Replace O(N) brute-force scan with VectorIndex for semantic search.

**Files:**
- Modify: `src/cognitive/semanticSearch.ts`
- Modify: `test/cognitive.test.ts` (add regression test)

**Step 1: Write failing test**

```typescript
it('should use vector index for search', async () => {
  const nodes = [
    makeNode('n1', 'Python 是编程语言', 0.5),
    makeNode('n2', 'JavaScript 也是编程语言', 0.6),
    makeNode('n3', '今天天气很好', 0.1),
  ];
  const results = await semanticSearch(nodes, '编程语言', 2);
  expect(results.length).toBe(2);
  // Python and JavaScript should rank higher than weather
  const ids = results.map(r => r.node.id);
  expect(ids).toContain('n1');
  expect(ids).toContain('n2');
});
```

**Step 2: Run test — expect FAIL**

**Step 3: Refactor semanticSearch** to accept optional `VectorIndex` parameter, fall back to brute force if not provided.

**Step 4: Run test — expect PASS**

**Step 5: Commit**

```bash
git add src/cognitive/semanticSearch.ts test/cognitive.test.ts
git commit -m "refactor(semantic): integrate VectorIndex for fast ANN search"
```

---

## Task 3: Fix SpreadingActivation - Precomputed NodeMap + Clue Fusion

**Objective:** Fix O(N²) and implement clue weighted-average fusion.

**Files:**
- Modify: `src/cognitive/spreadingActivation.ts`
- Create: `test/spreadingActivation.test.ts`

**Step 1: Write failing test**

```typescript
it('should use avg clue fusion not max', () => {
  // When a node is similarly related to ALL clues, avg and max differ
  // avg should give more balanced activation
});

it('should precompute nodeMap for O(1) lookup', () => {
  // 2-hop should not call allNodes.find() inside loops
});

it('should correctly spread through 2-hop chain', () => {
  // A -> B -> C chain: C gets 2-hop activation from A
});
```

**Step 2: Run test — expect FAIL**

**Step 3: Implement fixes per design.md section 3**

**Step 4: Run test — expect PASS**

**Step 5: Commit**

```bash
git add src/cognitive/spreadingActivation.ts test/spreadingActivation.test.ts
git commit -m "fix(activation): precompute nodeMap and implement avg clue fusion"
```

---

## Task 4: Add ConversationWindow and buildRagPrompt

**Objective:** Add conversation history management for multi-turn RAG.

**Files:**
- Create: `src/llm/conversation.ts`
- Create: `test/conversation.test.ts`

**Step 1: Write failing test**

```typescript
it('should limit history to maxHistory', () => {
  const cw = new ConversationWindow(3);
  cw.add('u1', 'user', 'msg1');
  cw.add('u1', 'user', 'msg2');
  cw.add('u1', 'user', 'msg3');
  cw.add('u1', 'user', 'msg4');
  const hist = cw.getHistory('u1');
  expect(hist.length).toBe(3);
  expect(hist[0].content).toBe('msg2'); // msg1 was evicted
});

it('should format for prompt correctly', () => {
  const cw = new ConversationWindow(10);
  cw.add('u1', 'user', '你好');
  cw.add('u1', 'assistant', '你好！有什么可以帮你？');
  const formatted = cw.formatForPrompt('u1');
  expect(formatted).toContain('用户: 你好');
  expect(formatted).toContain('助手: 你好！有什么可以帮你？');
});
```

**Step 2: Run test — expect FAIL**

**Step 3: Write ConversationWindow implementation**

**Step 4: Run test — expect PASS**

**Step 5: Write buildRagPrompt function in adapterImpl.ts**

**Step 6: Commit**

```bash
git add src/llm/conversation.ts test/conversation.test.ts
git commit -m "feat(conversation): add ConversationWindow with history limit and prompt formatting"
```

---

## Task 5: Add generateResponse + shouldCreateMemory to ILlmAdapter

**Objective:** Extend the LLM adapter interface for RAG conversation.

**Files:**
- Modify: `src/adapters/llmAdapter.ts`
- Modify: `src/adapters/siliconFlowAdapter.ts`
- Create: `src/llm/adapterImpl.ts`

**Step 1: Write failing test (mock-based)**

```typescript
it('should have generateResponse method', () => {
  const adapter = new SiliconFlowAdapter();
  expect(typeof adapter.generateResponse).toBe('function');
});

it('should have shouldCreateMemory method', () => {
  const adapter = new SiliconFlowAdapter();
  expect(typeof adapter.shouldCreateMemory).toBe('function');
});
```

**Step 2: Run test — expect FAIL (method doesn't exist)**

**Step 3: Add new methods to ILlmAdapter interface**

```typescript
interface ILlmAdapter {
  // ... existing methods ...
  generateResponse(ragPrompt: string): Promise<string>;
  shouldCreateMemory(userInput: string, aiResponse: string, activatedNodes: EpNodeData[]): Promise<boolean>;
  buildRagPrompt(userInput: string, memoryContext: string, conversationHistory: string): string;
}
```

**Step 4: Implement in SiliconFlowAdapter + adapterImpl.ts**

**Step 5: Run test — expect PASS**

**Step 6: Commit**

```bash
git add src/adapters/llmAdapter.ts src/adapters/siliconFlowAdapter.ts src/llm/adapterImpl.ts
git commit -m "feat(adapter): add generateResponse and shouldCreateMemory to ILlmAdapter"
```

---

## Task 6: Refactor processTurn to Full RAG Pipeline

**Objective:** Replace hardcoded "收到，我会处理" with real LLM-generated responses.

**Files:**
- Modify: `src/core/memoryEngine.ts`

**Step 1: Write failing test (mock LLM)**

```typescript
it('should generate real response via LLM', async () => {
  const { engine, mockLlm } = setupEngineWithMocks();
  mockLlm.generateResponse.mockResolvedValue('这是我基于记忆的真实回复');
  const response = await engine.processTurn('我最近在学 Python', 'user1');
  expect(response).toBe('这是我基于记忆的真实回复');
  expect(mockLlm.generateResponse).toHaveBeenCalled();
});
```

**Step 2: Run test — expect FAIL**

**Step 3: Implement RAG processTurn** (add ConversationWindow, call generateResponse, shouldCreateMemory)

**Step 4: Run test — expect PASS**

**Step 5: Commit**

```bash
git add src/core/memoryEngine.ts
git commit -m "refactor(engine): implement full RAG pipeline in processTurn"
```

---

## Task 7: Enhance Forgetting Mechanism (Dual-Factor)

**Objective:** Replace single-factor time-decay with dual-factor (frequency + time).

**Files:**
- Modify: `src/cognitive/forgetting.ts`
- Modify: `test/cognitive.test.ts`

**Step 1: Write failing test**

```typescript
it('should archive low-frequency nodes even if recently activated', () => {
  // A node activated 1 day ago but only once should archive faster
});

it('should not archive high-frequency nodes even if old', () => {
  // A node activated 10 times in last 30 days should survive
});

it('should return separate archivedNodes and prunedEdges counts', () => {
  const result = applyForgetting(graph, activationLog);
  expect(result.archivedNodes).toBeDefined();
  expect(result.prunedEdges).toBeDefined();
});
```

**Step 2: Run test — expect FAIL**

**Step 3: Implement dual-factor forgetting** with `applyNodeForgetting` and `applyEdgeForgetting` separate functions.

**Step 4: Run test — expect PASS**

**Step 5: Commit**

```bash
git add src/cognitive/forgetting.ts test/cognitive.test.ts
git commit -m "feat(forgetting): dual-factor node/edge forgetting with frequency+decay"
```

---

## Task 8: Add engine.test.ts - ProcessTurn + DreamCycle Tests

**Objective:** Increase test coverage for engine layer.

**Files:**
- Create: `test/engine.test.ts`

**Step 1: Write failing tests**

```typescript
it('should create memory node on processTurn when shouldCreateMemory=true', async () => {
  // Setup mock LLM returning true for shouldCreateMemory
  // Verify new node added to graph
});

it('should NOT create memory node when shouldCreateMemory=false', async () => {
  // Setup mock LLM returning false
  // Verify no new node
});

it('should run microDream without generating insight', async () => {
  // Add some edges
  // Run microDream
  // Verify edge weights updated but no insight node created
});

it('should run deepDream and create insight node', async () => {
  // Add 3+ recent nodes
  // Run deepDream
  // Verify insight node created
});
```

**Step 2: Run tests — expect FAIL**

**Step 3: Implement needed engine fixes to make tests pass**

**Step 4: Run tests — expect PASS**

**Step 5: Commit**

```bash
git add test/engine.test.ts
git commit -m "test(engine): add processTurn and dreamCycle tests"
```

---

## Task 9: Unify Embedding Model in client.ts

**Objective:** Remove embedded API key from client.ts and load from env properly; unify model to BAAI/bge-m3.

**Files:**
- Modify: `src/llm/client.ts`
- Create `.env.example`

**Step 1: Write failing test**

```bash
# Check that API key is not hardcoded
grep -n "sk-cp-...WCLQ" src/llm/client.ts  # Should fail (not found after fix)
```

**Step 2: Fix client.ts** — read from `process.env.MINIMAX_API_KEY` and `process.env.SILICONFLOW_API_KEY`

**Step 3: Create `.env.example`**

```
MINIMAX_API_KEY=your_minimax_key_here
SILICONFLOW_API_KEY=your_siliconflow_key_here
```

**Step 4: Commit**

```bash
git add src/llm/client.ts .env.example
git commit -m "fix(client): load API keys from env vars, add .env.example"
```

---

## Task 10: TypeScript Full Check + Regression

**Objective:** Ensure all changes compile cleanly with 0 errors.

**Files:**
- (all modified files)

**Step 1: Run typecheck**

```bash
cd /Users/zhy/Desktop/ai_service/autobiographical_memory
npm run typecheck
```

**Step 2: Fix any type errors**

**Step 3: Run full test suite**

```bash
npm run test
```

**Step 4: Commit if any fixes made**

---

## Task 11: CLI Integration Test

**Objective:** Verify the full CLI works end-to-end with the changes.

**Files:**
- Modify: `bin/cli.ts` (if needed for API changes)

**Step 1: Test `/memory` command**

**Step 2: Test `/search <keyword>` command**

**Step 3: Test `/stats` command**

**Step 4: Test `/dream micro` command**

**Step 5: Commit any CLI fixes**

---

## Task 12: Final Integration Review

**Objective:** Final check that all pieces work together.

**Files:**
- (all)

**Step 1: Run full test suite**

```bash
npm run test
npm run typecheck
```

**Step 2: Build**

```bash
npm run build
```

**Step 3: Review all changes**

```bash
git diff --stat
```

**Step 4: Final commit**

```bash
git add -A
git commit -m "feat: autobiographical_memory v2 - vector index, RAG conversation, enhanced forgetting"
```
