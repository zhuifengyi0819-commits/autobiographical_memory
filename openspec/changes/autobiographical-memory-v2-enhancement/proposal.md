# Proposal: autobiographical_memory V2 功能增强

> **Status:** Draft
> **Created:** 2026-04-29
> **Author:** Hermes Agent

## 1. 背景与目标

当前 autobiographical_memory V1 已实现核心功能：激活扩散、赫布巩固、梦境抽象、SQLite 持久化。但存在以下关键缺陷：

### 现存问题

| # | 问题 | 影响 |
|---|------|------|
| 1 | **embedding 暴力扫描** | 激活扩散和语义搜索都是 O(N) 全表 cosine 扫描，节点数量上规模后性能严重劣化 |
| 2 | **向量检索无 ANN** | SQLite BLOB 存储 embedding，无法做近似最近邻检索 |
| 3 | **激活扩散算法不完整** | 2-hop 扩散中 `allNodes.find()` 在循环内部导致 O(N²) 性能问题；clue Vec 只用了 max-sim 没有多 clue 融合 |
| 4 | **没有 RAG 对话能力** | `processTurn` 只是硬编码返回"收到，我会处理"，没有真正调用 LLM 生成回复 |
| 5 | **遗忘机制单薄** | 只按时间衰减，没有与共激活频率结合；边和节点遗忘各自独立 |
| 6 | **多轮对话上下文丢失** | `assembleContext` 只是简单拼接激活节点，没有多轮会话窗口概念 |
| 7 | **embedding 模型混用** | `client.ts` 用硅基流动做 embedding，但 `autobiographical_memory_core.original.ts` 用阿里 qwen-text-embedding-v3，模型不一致 |
| 8 | **LLM Adapter 接口不完整** | `ILlmAdapter` 接口定义了方法但没有完整实现，特别是 `extractClues` 返回类型和实现不一致 |
| 9 | **测试覆盖率低** | 只有 2 个测试文件，cognitive 模块完全没有测试 |

### 目标

在不改变核心神经记忆理论框架的前提下，解决以上 9 个技术债务问题，使系统具备生产级别的性能和可扩展性。

---

## 2. 决策

### 2.1 向量检索方案

**方案 A（选）**：引入 `vectordb` 轻量封装，当前使用内存刑向量索引（类似 FAISS 的简化实现），未来可替换为真实向量数据库。

**方案 B**：直接引入 FAISS 或 Qdrant — 引入额外依赖，增加部署复杂度，当前阶段过度设计。

**方案 C**：继续用 SQLite — 无法支持 ANN，不考虑。

**最终选择**：方案 A，自建简化版 HNSW 或直接用内存 Map 索引。

### 2.2 RAG 对话能力

`processTurn` 需要改造为真正的 RAG 流程：
1. 用户输入 → 激活扩散召回记忆
2. 组装上下文 → 调用 MiniMax M2.7 生成回复
3. 生成记忆节点（可选）

### 2.3 测试框架

当前用 `vitest`，继续沿用。补充 cognitive 模块和 engine 模块的测试。

---

## 3. 范围

### 纳入范围

- 向量索引层（ANN 近似最近邻）
- 激活扩散算法修复 + 性能优化
- RAG 对话流程完善
- 遗忘机制增强
- LLM Adapter 接口统一
- 测试覆盖率提升（cognitive + engine）
- embedding 模型统一（统一用 SiliconFlow BAAI/bge-m3）

### 不纳入范围

- 更换存储层（继续用 SQLite）
- Web 可视化重构
- 多语言支持
- 分布式部署

---

## 4. 风险

| 风险 | 概率 | 影响 | 缓解 |
|------|------|------|------|
| HNSW 实现复杂度高 | 中 | 高 | 先用简化版 binning暴力 + 缓存，延迟 HNSW |
| LLM 调用延迟影响体验 | 低 | 中 | 添加异步队列，本地缓存响应 |
| 测试破坏现有行为 | 中 | 中 | 每个 task 独立测试，REVIEW 前先跑全量测试 |

---

## 5. 成功标准

- [ ] vitest 全量测试通过
- [ ] 1000 节点规模下，semanticSearch 和 activation 扩散延迟 < 500ms
- [ ] `/search <关键词>` 命令在 CLI 中返回正确结果
- [ ] `/memory` 显示的节点数量和内容正确
- [ ] TypeScript 编译 0 错误
