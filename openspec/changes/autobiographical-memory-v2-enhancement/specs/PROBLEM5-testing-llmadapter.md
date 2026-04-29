# SPEC: Enhanced Forgetting Mechanism (增强遗忘机制)

## 1. Concept & Vision

当前遗忘机制只看时间和激活强度，忽视共激活频率。增强版将：
1. **节点遗忘**：激活频率缓冲 + 时间衰减双因子
2. **边遗忘**：共激活频率与权重历史结合，自动识别弱边
3. **遗忘反悔**：被归档节点的残余连接可以被"唤醒"

## 2. Design

### 2.1 当前问题

```typescript
// 当前 forgetting.ts
const vitality = Math.max(0.01, (node.activation ?? 0) + 0.1) * Math.exp(-baseDecay * daysSinceActive);
```

问题：`node.activation` 只保留最后一次扩散的值，没有累计共激活频率。

### 2.2 改进公式

```typescript
// 节点遗忘
interface NodeVitality {
  activationSum: number;    // 累计激活强度（从 activationLog 统计）
  activationCount: number; // 激活次数
  lastActivated: Date;
  daysSinceActive: number;
}

function computeNodeVitality(node: EpNodeData, activationLog: ActivationLogEntry[]): number {
  const recentActivations = activationLog.filter(log =>
    log.activatedNodeIds.includes(node.id)
  );
  const activationCount = recentActivations.length;
  const avgActivation = recentActivations.reduce((sum, log) => {
    const entry = log.activatedNodeIds.find(id => id === node.id);
    return sum + (entry ? 1 : 0);
  }, 0) / Math.max(1, recentActivations.length);

  const frequencyBonus = Math.log2(1 + activationCount) * 0.1;
  const decay = Math.exp(-baseDecay * daysSinceActive);
  return Math.max(0.01, (avgActivation + frequencyBonus + 0.1) * decay);
}
```

### 2.3 边遗忘改进

```typescript
// 共激活频率 × 权重双因子
interface EdgeVitality {
  coactivationFreq: number;  // coAct / srcActTotal
  weight: number;
  weightVariance: number;   // weightHistory 的方差
}

function computeEdgeVitality(edge: AssoEdgeData): number {
  const recentCoact = edge.weightHistory.slice(-10);
  const avgWeight = recentCoact.reduce((a, b) => a + b, 0) / Math.max(1, recentCoact.length);
  const variance = recentCoact.reduce((sum, w) => sum + Math.pow(w - avgWeight, 2), 0) / Math.max(1, recentCoact.length);

  // 高方差 + 低权重 = 不稳定边 → 优先遗忘
  const stabilityScore = avgWeight * (1 - Math.sqrt(variance));
  return Math.max(0, stabilityScore);
}
```

### 2.4 遗忘调度分离

- `applyNodeForgetting()`: 仅处理节点
- `applyEdgeForgetting()`: 仅处理边
- `dreamCycle()` 中分别调用，可独立配置触发条件

## 3. Acceptance Criteria

- [ ] `computeNodeVitality()` 返回值范围 [0, 1]
- [ ] 30天未激活且未被共激活的节点被归档
- [ ] 高共激活频率的边即使权重低也不被优先遗忘
- [ ] `applyForgetting()` 返回 `{ archivedNodes, prunedEdges }`
- [ ] 回归测试：原有关于 forgetting 的测试全部通过
