# SPEC: Vector Index System (向量索引系统)

## 1. Concept & Vision

引入内存向量索引层，将 embedding 暴力扫描 O(N) 降为 O(log N) 或 O(1) 均摊。API 设计为可插拔，未来可无缝替换为 FAISS/Qdrant 等专业向量数据库，当前阶段先用简化 binning + HNSW 近似。

## 2. Design

### 2.1 Interface

```typescript
// src/cognitive/vectorIndex.ts

export interface VectorIndex {
  /** 构建索引（批量插入） */
  build(nodes: Array<{ id: string; embedding: number[] }>): void;
  /** 插入单条 */
  insert(id: string, embedding: number[]): void;
  /** 删除 */
  remove(id: string): void;
  /** 近似最近邻查询，返回 topK 个 id */
  search(query: number[], topK: number): Array<{ id: string; score: number }>;
  /** 清空 */
  clear(): void;
}
```

### 2.2 实现策略

**Phase 1（当前）**：简化 Binning — 将向量空间划分子空间，每 bucket 用粗糙量化中心点过滤，bucket 内暴力扫描。延迟 HNSW 实现。

```typescript
// src/cognitive/vectorIndex.ts
export class BinningVectorIndex implements VectorIndex {
  private dim: number;
  private nBins: number;
  private centroids: Map<string, { centroid: number[]; ids: Set<string> }>;
  private vectors: Map<string, number[]>;

  constructor(dim: number = 1024, nBins: number = 64) {
    this.dim = dim;
    this.nBins = nBins;
    this.centroids = new Map();
    this.vectors = new Map();
  }
  // ... 实现见 design.md
}
```

### 2.3 与现有代码集成

- `semanticSearch.ts` → 使用 `VectorIndex.search()` 替代全表扫描
- `spreadingActivation.ts` → 0-hop 阶段用 `VectorIndex.search()` 加速
- `MemoryEngine.processTurn()` → 每次新增节点后调用 `vectorIndex.insert()`

## 3. Acceptance Criteria

- [ ] `VectorIndex` 接口存在且可实例化
- [ ] `BinningVectorIndex.build()` 可处理 1000 节点
- [ ] `BinningVectorIndex.search()` 返回 topK 结果
- [ ] `semanticSearch()` 集成后返回结果与原逻辑一致（回归测试）
- [ ] 1000 节点下 search 延迟 < 100ms
- [ ] 节点增删后索引同步更新

## 4. Edge Cases

- 空索引 search → 返回空数组
- 插入重复 id → 覆盖旧向量
- 删除不存在的 id → 静默跳过
- 维度不匹配 → 抛出明确错误
