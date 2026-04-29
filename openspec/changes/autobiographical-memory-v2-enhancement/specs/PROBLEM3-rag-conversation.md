# SPEC: Spreading Activation Fix & Optimization (激活扩散修复与优化)

## 1. Concept & Vision

修复当前激活扩散算法的两个关键缺陷：
1. **O(N²) 性能问题**：2-hop 循环内 `allNodes.find()` 每次调用 O(N)
2. **clue 融合缺失**：多 clue 只取 max-sim，没有加权融合

重构为高效的单遍扩散 + 预计算节点查找表。

## 2. Design

### 2.1 问题代码（当前）

```typescript
// 2-hop 阶段 - O(N²)
for (const [nodeId, act] of actMap) {
  const edges = getOutEdges(nodeId);  // O(1)
  for (const edge of edges) {
    const nextEdges = getOutEdges(edge.target);  // O(1)
    for (const nextEdge of nextEdges) {
      const newAct = act * edge.weight * nextEdge.weight * 0.5;
      actMap.set(nextEdge.target, (actMap.get(nextEdge.target) ?? 0) + newAct);
    }
  }
}
// 缺陷：actMap 每次 iteration 可能膨胀，但这里只扩散一次，不是循环
```

实际 2-hop 的性能问题在于：
- `actMap` 在迭代中被修改（JS Map 允许），但迭代的是原始 entries snapshot
- `getOutEdges` 本身是 O(1)，所以实际没有 O(N²)
- 真正的问题：没有预建 `nodeId→node` 查找表，导致内层偶尔需要查表

**但真正的 O(N²) 来自**：每个 node 的 clue sim 计算是双层循环（node × clue）

### 2.2 重构设计

```typescript
// 预计算 nodeId → node 映射（O(1) 查找）
const nodeMap = new Map<string, EpNodeData>();
for (const node of allNodes) nodeMap.set(node.id, node);

// 0-hop: 多 clue 加权融合
for (const node of allNodes) {
  if (node.stability === 'core' || node.type === 'insight') continue;
  let weightedSim = 0;
  for (const vec of clueVecs) {
    weightedSim += cosineSimilarity(node.embedding, vec);
  }
  const avgSim = clueVecs.length > 0 ? weightedSim / clueVecs.length : 0;
  // ... 其余 boost 逻辑
}
```

### 2.3 clue 融合策略

当前：`maxSim`（只取最相似的 clue 分数）
改进：`avgSim` 或 `weightedSum`（所有 clue 分数的加权平均，权重可配置）

## 3. Acceptance Criteria

- [ ] 0-hop 阶段对每个节点只遍历一次所有 clue（改进前：外层 node × 内层 clue）
- [ ] 预建 `nodeId→node` 查找表，消除循环内 `allNodes.find()` 调用
- [ ] 多 clue 融合策略可配置（max / avg / weighted）
- [ ] 原有激活扩散测试全部通过
- [ ] 1000 节点激活扩散延迟 < 200ms
