# 自传神经记忆系统

基于激活扩散、赫布巩固和梦境抽象的神经记忆图，支持真实 LLM 调用、SQLite 持久化、多用户命名空间和 Web 可视化。

## 快速开始

```bash
npm install
npm run dev      # CLI REPL 交互界面
npm run server   # REST API 服务 (port 3000)
```

## 核心概念

### 记忆节点 (EpNodeData)

| 字段 | 说明 |
|------|------|
| `type` | `ground` \| `self_belief` \| `event` \| `insight` \| `emotion` \| `goal` \| `code` |
| `stability` | `core` \| `episodic` \| `fleeting` \| `archived` |
| `emotionalTone` | `neutral` \| `frustrated` \| `excited` \| `curious` \| `satisfied` \| `concerned` \| `calm` |
| `emotionalVec` | VAD 情感向量 { valence, arousal, dominance } |
| `ownerId` | 多用户命名空间隔离 |
| `challenged` | 是否被用户纠偏 |
| `mergedInto` | 是否已合并到其他节点 |
| `codeBlock` | 代码片段内容（`code` 类型节点） |

### 联想边 (AssoEdgeData)

- `weight`: 赫布权重 [0.01, 1.0]
- `causalBeta`: 贝塔分布因果置信度 [alpha, beta]
- `noiseScale`: 噪声尺度（随边年龄衰减）
- `dormancy`: 休眠标记（30天低权重边）
- `ownerId`: 多用户命名空间隔离

### 三阶段扩散激活

1. **0-hop**: 向量相似度匹配 + 情感共鸣 boost + VAD 情感加成
2. **1-hop**: 沿有向边扩散，因果边 boost，因果增强
3. **2-hop**: 二阶扩散（权重衰减 50%）
4. **侧抑制**: Top-10 初选 → Top-8 抑制弱邻居

### 梦境分级

| 级别 | 触发条件 | 效果 |
|------|----------|------|
| `micro` | 每 10 轮对话自动 | 快速赫布更新（LR=0.05），不生成洞察 |
| `deep` | 每日凌晨3点（默认） | 完整抽象 + Hebb 更新 + 遗忘 + 元规则评估 |
| `grand` | 每周或手动 `/dream grand` | 跨月全局模式挖掘 + 洞察生成 |

### 元规则自进化

`MetaRuleEngine` 在每次 `deepDream` 后评估激活命中率，若 5 周期下降 >10%，自动将 `causalBoost` 或 `emotionBoost` 乘以 1.2（上限 3.0）。

## CLI 命令

```
/memory              查看所有记忆节点
/memory filter type=insight   按字段过滤
/edges               查看所有联想边
/search <关键词>      语义搜索（向量相似度）
/inspect <id>        查看节点详情
/timeline            按时间顺序查看
/dream [micro|deep|grand]  触发梦境
/prune               清理休眠边
/forget <id>         归档节点
/challenge <id> <纠正内容>  标记记忆被纠偏
/merge <id1> <id2>   合并两个节点
/ingest <filepath>      从文件摄取记忆
/stats               系统统计
/scheduler [start|stop]  启停调度器
/user <userId>       切换用户
/graph export [<filepath>]  导出 DOT 图
/viz                 启动 Web 可视化 (http://localhost:8080)
/help                显示帮助
/quit                退出
```

## REST API

```
POST /chat          对话（自动创建记忆）
GET  /memory/nodes  所有记忆节点
GET  /memory/edges  所有联想边
GET  /memory/stats  系统统计
POST /dream         触发梦境
```

## 项目结构

```
src/
  core/
    memoryGraph.ts      # 图结构（节点/边 Map，含 ownerId 过滤）
    memoryEngine.ts     # 引擎：processTurn / dreamCycle / microDream / deepDream / grandDream
    utils.ts           # uuid / cosineSimilarity / topK / clamp
  cognitive/
    spreadingActivation.ts   # 激活扩散算法（含 VAD 情感加成）
    semanticSearch.ts        # 语义搜索（向量相似度）
    forgetting.ts            # 遗忘曲线（活跃度衰减归档）
    metaRuleEngine.ts       # 元规则引擎（命中率追踪 + 自调参）
    documentIngester.ts      # 文档摄取（支持代码/文本，500字符分块）
  llm/
    client.ts           # MiniMax-M2.7 chat + 硅基流动 embedding
    clueExtractor.ts    # 线索提取
    episodicNode.ts     # 记忆节点创建
    associativeEdges.ts # 联想边生成
    contextAssembler.ts # 上下文叙事组装
    dreamWeaver.ts     # 梦境洞察生成
  adapters/
    llmAdapter.ts      # ILlmAdapter 接口
    siliconFlowAdapter.ts  # SiliconFlow 实现
  store/
    memoryStore.ts     # SQLite 持久化（better-sqlite3，Float32 BLOB 向量）
    jsonStore.ts       # JSON 文件兜底存储
  scheduler/
    dreamScheduler.ts   # node-cron 定时梦境调度器
  types/
    index.ts           # 所有类型定义
  export/
    graphExporter.ts   # DOT (Graphviz) 导出
bin/
  cli.ts              # CLI REPL 入口
  server.ts           # Express REST API 入口
web/
  viz.html             # D3.js 力导向图 Web 可视化
  serve.js            # 静态文件服务器 (port 8080)
```

## 环境变量

```bash
MINIMAX_API_KEY=...       # MiniMax M2.7 API Key
SILICONFLOW_API_KEY=...   # 硅基流动 Embedding API Key
PORT=3000                 # API 服务端口（默认 3000）
```

## 记忆类型颜色（DOT 导出 / Web 可视化）

```
ground      #e74c3c   地面锚定事实
self_belief #3498db   自我信念
event       #2ecc71   情景记忆
insight     #9b59b6   洞察节点
emotion     #f39c12   情感记忆
goal        #1abc9c   目标节点
code        #95a5a6   代码片段
archived    #bdc3c7   已归档
```
