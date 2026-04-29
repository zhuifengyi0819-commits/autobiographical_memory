# SPEC: Testing Coverage Enhancement (测试覆盖率提升)

## 1. Concept & Vision

当前测试覆盖率严重不足（cognitive 模块 0 测试，engine 模块依赖外部 LLM 无法测试）。通过 mock 层和合理的依赖注入，使核心逻辑全部可测。

## 2. Design

### 2.1 当前测试状态

| 文件 | 状态 |
|------|------|
| `test/core.test.ts` | 55 行，覆盖 utils |
| `test/cognitive.test.ts` | 32 行，覆盖 semanticSearch（仅存根） |
| spreadingActivation | 无测试 |
| forgetting | 无测试 |
| memoryEngine | 无测试 |
| vectorIndex | 无测试 |

### 2.2 Mock 策略

```typescript
// 使用 vitest's built-in vi.fn() for mocking
const mockLlm = {
  extractClues: vi.fn().mockResolvedValue([{ phrase: 'test', vec: [0.1, 0.2] }]),
  createEpisodicNode: vi.fn().mockResolvedValue(null),
  createAssociativeEdges: vi.fn().mockResolvedValue([]),
  assembleContext: vi.fn().mockResolvedValue('[记忆上下文]'),
  generateDreamInsight: vi.fn().mockResolvedValue('这是一个洞察'),
  generateResponse: vi.fn().mockResolvedValue('AI 回复'),
  shouldCreateMemory: vi.fn().mockResolvedValue(false),
  buildRagPrompt: vi.fn().mockImplementation((u, m, h) => `Prompt: ${u}`),
};
```

### 2.3 可测试函数（不需要 mock）

- `cosineSimilarity` (纯函数)
- `topK` (纯函数)
- `clamp` (纯函数)
- `applyForgetting` (纯函数，只要传入 mock graph)
- `spreadingActivation` (纯函数，可直接测试)
- `BinningVectorIndex` (纯函数，无外部依赖)

## 3. Acceptance Criteria

- [ ] `spreadingActivation.test.ts` 覆盖 clue 融合/2-hop/侧抑制
- [ ] `forgetting.test.ts` 覆盖节点归档/边剪枝/双因子公式
- [ ] `engine.test.ts` 覆盖 processTurn（mock LLM）/microDream/deepDream
- [ ] `vectorIndex.test.ts` 覆盖 build/search/insert/remove/edge cases
- [ ] 所有测试通过 vitest
- [ ] 测试覆盖率 > 70%（新增行数/总行数）
