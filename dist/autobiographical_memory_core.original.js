"use strict";
// autobiographical_memory_core.ts
// 自传神经记忆系统 - 可运行内核 (Node.js + TypeScript)
// 运行方式: npx ts-node autobiographical_memory_core.ts
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const crypto = __importStar(require("crypto"));
const openai_1 = __importDefault(require("openai"));
// ========== LLM 配置（MiniMax M2.7 via 硅基流动） ==========
const LLM = new openai_1.default({
    apiKey: process.env.SILICONFLOW_API_KEY ?? process.env.OPENAI_API_KEY ?? '',
    baseURL: 'https://api.siliconflow.cn/v1',
});
const CHAT_MODEL = 'minimax/m2.7-20260402';
const EMBED_MODEL = 'alibaba/qwen-text-embedding-v3'; // 支持中文embedding
async function getEmbeddings(texts) {
    if (texts.length === 0)
        return [];
    const resp = await LLM.embeddings.create({ model: EMBED_MODEL, input: texts });
    return resp.data.map(d => d.embedding);
}
// ========== 工具函数 ==========
function uuid() {
    return crypto.randomBytes(4).toString('hex');
}
function cosineSimilarity(a, b) {
    if (a.length !== b.length)
        return 0;
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    if (normA === 0 || normB === 0)
        return 0;
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
function randomEmbedding(dim = 128) {
    return Array.from({ length: dim }, () => Math.random() * 2 - 1);
}
function topK(arr, keyFunc, k) {
    return arr.sort((a, b) => keyFunc(b) - keyFunc(a)).slice(0, k);
}
function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}
// ========== 核心数据结构 ==========
class EpNode {
    constructor(narrative, type = 'event', emotionalTone = 'neutral', selfRelevance = 0.5, stability = 'episodic', sensory = [], embedding, groundingTags = []) {
        this.id = uuid();
        this.type = type;
        this.narrative = narrative;
        this.timestamp = new Date();
        this.emotionalTone = emotionalTone;
        this.selfRelevance = selfRelevance;
        this.stability = stability;
        this.sensory = sensory;
        this.embedding = embedding ?? randomEmbedding();
        this.groundingTags = groundingTags;
        this.activation = 0.0;
    }
}
class AssoEdge {
    constructor(source, target, relation, weight = 0.5, causal = false, embedding) {
        this.id = uuid();
        this.source = source;
        this.target = target;
        this.relation = relation;
        this.weight = weight;
        this.weightHistory = [weight];
        this.causalBeta = causal ? [1, 1] : null;
        this.embedding = embedding ?? randomEmbedding();
        this.noiseScale = 0.2;
        this.dormancy = false;
        this.createdTime = new Date();
        this.lastActivated = new Date();
    }
}
// ========== 记忆图 ==========
class MemoryGraph {
    constructor() {
        this.nodes = new Map();
        this.edges = new Map();
        this.outEdges = new Map();
        this.inEdges = new Map();
    }
    addNode(node) {
        this.nodes.set(node.id, node);
        if (!this.outEdges.has(node.id))
            this.outEdges.set(node.id, []);
        if (!this.inEdges.has(node.id))
            this.inEdges.set(node.id, []);
    }
    addEdge(edge) {
        this.edges.set(edge.id, edge);
        this.outEdges.get(edge.source)?.push(edge);
        this.inEdges.get(edge.target)?.push(edge);
    }
    getNode(id) {
        return this.nodes.get(id);
    }
    getOutEdges(nodeId) {
        return this.outEdges.get(nodeId) ?? [];
    }
    getAllNodes() {
        return Array.from(this.nodes.values());
    }
    getAllEdges() {
        return Array.from(this.edges.values());
    }
}
// ========== 驱动器：激活扩散 + 记忆创建 + 梦境 ==========
class MemoryEngine {
    constructor(graph) {
        this.graph = graph;
        this.metaConfig = { causalBoost: 1.2, emotionBoost: 1.5 };
        this.activationLog = [];
    }
    // 1. 从用户输入提取线索短语并生成向量
    async extractClues(userInput) {
        const prompt = `你是自传记忆系统的线索提取器。
从用户的消息中提取 1~4 条关键短语，作为回忆线索。
这些线索必须是简短、具体的名词短语或动词短语，不得包含完整句子。
以 JSON 对象格式输出：{"clues": ["短语1", "短语2", ...]}

用户消息: "${userInput}"
线索:`;
        const completion = await LLM.chat.completions.create({
            model: CHAT_MODEL,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.2,
        });
        const content = completion.choices[0].message.content ?? '{"clues":[]}';
        let phrases;
        try {
            const parsed = JSON.parse(content);
            phrases = Array.isArray(parsed) ? parsed : (parsed.clues ?? []);
        }
        catch {
            phrases = [userInput.slice(0, 20)];
        }
        if (phrases.length === 0)
            phrases = [userInput.slice(0, 20)];
        const vecs = await getEmbeddings(phrases);
        return phrases.map((phrase, i) => ({ phrase, vec: vecs[i] }));
    }
    // 2. 从当前输入与激活的记忆中生成新情景素（记忆创建）
    async createEpisodicNode(userInput, aiResponse, activatedNodes) {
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
        const completion = await LLM.chat.completions.create({
            model: CHAT_MODEL,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.7,
        });
        let json = {};
        try {
            json = JSON.parse(completion.choices[0].message.content ?? '{}');
        }
        catch {
            return null;
        }
        if (!json.create)
            return null;
        const embedding = (await getEmbeddings([json.narrative]))[0];
        return new EpNode(json.narrative, 'event', json.emotional_tone ?? 'neutral', json.self_relevance ?? 0.5, json.stability ?? 'episodic', json.sensory ?? [], embedding);
    }
    // 3. 为新节点生成联想边
    async createAssociativeEdges(newNode, activatedNodes) {
        if (activatedNodes.length === 0)
            return [];
        const candidates = activatedNodes.slice(0, 3).map((n, i) => `${i}: ${n.narrative}`).join('\n');
        const prompt = `你是一个联想网络构建者。一个新记忆节点需要与已激活的记忆建立联想边。
新节点叙事: "${newNode.narrative}"
已激活记忆:
${candidates}

请为每个候选记忆判断是否应该建立边，并描述关系。用 JSON 数组输出：
[{"candidate_index": 0, "relation": "自然语言关系描述", "causal": false, "weight": 0.5~0.9}]`;
        const completion = await LLM.chat.completions.create({
            model: CHAT_MODEL,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.6,
        });
        let suggestions = [];
        try {
            const parsed = JSON.parse(completion.choices[0].message.content ?? '[]');
            suggestions = Array.isArray(parsed) ? parsed : (parsed.edges ?? []);
        }
        catch { /* ignore */ }
        const edges = [];
        for (const s of suggestions) {
            const targetNode = activatedNodes[s.candidate_index];
            if (!targetNode || targetNode.id === newNode.id)
                continue;
            const edge = new AssoEdge(newNode.id, targetNode.id, s.relation ?? '相关', s.weight ?? 0.5, s.causal ?? false);
            const embedText = `关系: ${s.relation ?? '相关'}，源: ${newNode.narrative}，目标: ${targetNode.narrative}`;
            edge.embedding = (await getEmbeddings([embedText]))[0];
            edges.push(edge);
        }
        return edges;
    }
    // 4. 激活扩散核心算法
    activationSpread(clueVecs) {
        const nodes = this.graph.getAllNodes();
        // 重置所有激活值
        for (const node of nodes)
            node.activation = 0.0;
        // 第0跳：直接相似度
        for (const node of nodes) {
            const sims = clueVecs.map(v => cosineSimilarity(v, node.embedding));
            const maxSim = Math.max(...sims);
            node.activation = maxSim * node.selfRelevance;
        }
        // 应用元规则：情感加成
        const emotionBoost = this.metaConfig.emotionBoost || 1.0;
        for (const node of nodes) {
            if (node.emotionalTone !== 'neutral') {
                node.activation *= emotionBoost;
            }
        }
        const activeNodes = nodes.filter(n => n.activation > 0.15);
        if (activeNodes.length === 0)
            return [];
        // 第1跳扩散
        const newAct = new Map();
        for (const src of activeNodes) {
            const srcAct = src.activation;
            const outEdges = this.graph.getOutEdges(src.id);
            for (const edge of outEdges) {
                if (edge.dormancy)
                    continue;
                // 噪声：Beta分布采样模拟
                const noise = (() => {
                    const a = 2, b = 2;
                    let u = Math.random(), v = Math.random();
                    return Math.pow(u, a - 1) * Math.pow(v, b - 1) * edge.noiseScale;
                })();
                const edgeWeight = clamp(edge.weight + noise, -0.5, 1.5); // 允许小幅波动
                const relevance = Math.max(...clueVecs.map(v => cosineSimilarity(v, edge.embedding)));
                const causalBoost = edge.causalBeta ? (this.metaConfig.causalBoost || 1.0) : 1.0;
                const strength = srcAct * edgeWeight * relevance * causalBoost;
                newAct.set(edge.target, (newAct.get(edge.target) || 0) + strength);
            }
        }
        // 汇聚并更新激活值
        for (const [nodeId, actSum] of newAct.entries()) {
            const node = this.graph.getNode(nodeId);
            if (node)
                node.activation += actSum;
        }
        // 侧抑制：只保留 Top-10
        const updatedNodes = this.graph.getAllNodes();
        const topNodes = topK(updatedNodes, n => n.activation, 10);
        for (const node of updatedNodes) {
            if (!topNodes.includes(node))
                node.activation = 0;
        }
        // 第2跳 (重复类似逻辑，但基于更新后的激活)
        const secondActive = topNodes.filter(n => n.activation > 0.2);
        const newAct2 = new Map();
        for (const src of secondActive) {
            const outEdges = this.graph.getOutEdges(src.id);
            for (const edge of outEdges) {
                if (edge.dormancy)
                    continue;
                const noise = (() => {
                    const u = Math.random(), v = Math.random();
                    return Math.pow(u, 1) * Math.pow(v, 1) * edge.noiseScale;
                })();
                const edgeWeight = clamp(edge.weight + noise, -0.5, 1.5);
                const relevance = Math.max(...clueVecs.map(v => cosineSimilarity(v, edge.embedding)));
                const causalBoost = edge.causalBeta ? (this.metaConfig.causalBoost || 1.0) : 1.0;
                const strength = src.activation * edgeWeight * relevance * causalBoost;
                newAct2.set(edge.target, (newAct2.get(edge.target) || 0) + strength);
            }
        }
        for (const [nodeId, actSum] of newAct2.entries()) {
            const node = this.graph.getNode(nodeId);
            if (node)
                node.activation += actSum;
        }
        // 最终抑制：Top-8
        const finalNodes = this.graph.getAllNodes();
        const finalTop = topK(finalNodes, n => n.activation, 8);
        // 记录激活日志
        this.activationLog.push({
            timestamp: new Date(),
            activatedNodeIds: finalTop.map(n => n.id),
        });
        return finalTop;
    }
    // 5. 组装上下文（LLM 生成凝练的自传体叙事）
    async assembleContext(activatedNodes) {
        if (activatedNodes.length === 0)
            return '';
        const nodeList = activatedNodes.map(n => `[${n.type} | ${n.emotionalTone}] ${n.narrative}`).join('\n');
        const prompt = `你是自传记忆的叙述者。以下是一组被当前对话激活的个人记忆片段。请将它们融合成一段连贯的第一人称叙事，只保留最相关的信息，语气自然。长度不超过 200 字。

记忆片段:
${nodeList}

融合后的叙事:`;
        const completion = await LLM.chat.completions.create({
            model: CHAT_MODEL,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.5,
        });
        return `[你的自传记忆]\n${completion.choices[0].message.content ?? ''}\n`;
    }
    // 6. 对话回合
    async processTurn(userInput) {
        // 抽取线索
        const clues = await this.extractClues(userInput);
        const clueVecs = clues.map(c => c.vec);
        // 激活扩散
        const activated = this.activationSpread(clueVecs);
        // 生成上下文并注入（演示用）
        const context = await this.assembleContext(activated);
        // 模拟 AI 回复（实际会调用 LLM 生成答复，这里 mock）
        const aiResponse = `收到，关于"${userInput}"我会处理。`;
        // 记忆创建
        const newNode = await this.createEpisodicNode(userInput, aiResponse, activated);
        if (newNode) {
            // 去重检查（简化: 如果存在相似度>0.9的叙事则跳过）
            const existing = this.graph.getAllNodes().find(n => cosineSimilarity(n.embedding, newNode.embedding) > 0.9);
            if (!existing) {
                this.graph.addNode(newNode);
                const newEdges = await this.createAssociativeEdges(newNode, activated);
                for (const edge of newEdges)
                    this.graph.addEdge(edge);
                console.log(`[新记忆] 创建节点 ${newNode.id}: ${newNode.narrative}`);
            }
        }
        return aiResponse;
    }
    // 7. 梦境：赫布巩固 + 抽象 + 因果更新
    async dreamCycle() {
        console.log("\n--- 梦境开始 ---");
        const recentNodes = this.graph.getAllNodes().filter(n => {
            const days = (Date.now() - n.timestamp.getTime()) / (1000 * 60 * 60 * 24);
            return days <= 3 && n.stability !== 'ground';
        });
        if (recentNodes.length < 2) {
            console.log("无足够新记忆，跳过梦境。");
            return;
        }
        // 7.1 抽象 (LLM 生成洞察节点)
        const recentNarratives = recentNodes.slice(0, 5).map(n => `- ${n.narrative}`).join('\n');
        const insightPrompt = `你是自传记忆的分析师。以下是一些最近产生的记忆片段，请总结出一个高层洞察（一段话，第一人称），描述用户行为模式或系统自身的发现。

${recentNarratives}

洞察:`;
        const insightResp = await LLM.chat.completions.create({
            model: CHAT_MODEL,
            messages: [{ role: 'user', content: insightPrompt }],
            temperature: 0.7,
        });
        const insightNarrative = insightResp.choices[0].message.content?.trim() ?? '暂无洞察。';
        const insightNode = new EpNode(insightNarrative, 'insight', 'neutral', 0.9, 'core');
        this.graph.addNode(insightNode);
        // 建立边
        for (const node of recentNodes.slice(0, 3)) {
            const edge = new AssoEdge(insightNode.id, node.id, '是...的体现', 0.7);
            this.graph.addEdge(edge);
        }
        console.log(`[梦境] 生成洞察节点 ${insightNode.id}: ${insightNarrative}`);
        // 7.2 赫布权重更新
        for (const edge of this.graph.getAllEdges()) {
            // 统计最近共激活次数（基于日志）
            let coAct = 0;
            let srcActTotal = 0;
            for (const log of this.activationLog) {
                if (log.activatedNodeIds.includes(edge.source)) {
                    srcActTotal++;
                    if (log.activatedNodeIds.includes(edge.target))
                        coAct++;
                }
            }
            if (srcActTotal > 0) {
                const targetRatio = coAct / srcActTotal;
                const lr = 0.1;
                const newWeight = edge.weight + lr * (targetRatio - 0.5);
                edge.weight = clamp(newWeight, 0.01, 1.0);
                edge.weightHistory.push(edge.weight);
                // 更新噪声尺度（年龄越大噪声越低）
                const ageDays = (Date.now() - edge.createdTime.getTime()) / (1000 * 60 * 60 * 24);
                edge.noiseScale = Math.max(0.05, 0.3 * Math.exp(-ageDays / 30));
                // 休眠判定
                if (edge.weight < 0.05 && ageDays > 30)
                    edge.dormancy = true;
            }
        }
        // 7.3 因果边贝塔更新 (模拟)
        for (const edge of this.graph.getAllEdges()) {
            if (edge.causalBeta) {
                const [alpha, beta] = edge.causalBeta;
                if (Math.random() < 0.3) { // 假想部分证据累积
                    edge.causalBeta = [alpha + 1, beta];
                }
                else {
                    edge.causalBeta = [alpha, beta + 1];
                }
                edge.weight = edge.causalBeta[0] / (edge.causalBeta[0] + edge.causalBeta[1]);
            }
        }
        console.log("--- 梦境结束 ---\n");
    }
}
// ========== 演示主程序 ==========
async function main() {
    console.log("=== 自传神经记忆系统 - 原型演示 ===\n");
    const graph = new MemoryGraph();
    const engine = new MemoryEngine(graph);
    // 1. 初始化：地面节点 + 核心自传节点
    const groundNode = new EpNode("用户叫陈明，量化交易员。", "ground", "neutral", 1.0, "core");
    graph.addNode(groundNode);
    const selfNode = new EpNode("我是助手，目标是深度理解陈明的交易系统需求。", "self_belief", "neutral", 1.0, "core");
    graph.addNode(selfNode);
    // 添加一条初始元规则(存在图里但实际引擎用metaConfig表示, 这里仅概念性)
    console.log("初始化完成，地面节点和自传信念已建立。\n");
    // 2. 模拟几轮对话
    const conversations = [
        "我用的Tushare，但数据延迟有2秒，受不了。",
        "我换了数据源，现在延迟降下来了，但回测变慢了。",
        "有没有本地化的回测框架推荐？不要SaaS。",
    ];
    for (const userMsg of conversations) {
        console.log(`[用户] ${userMsg}`);
        const reply = await engine.processTurn(userMsg);
        console.log(`[助手] ${reply}\n`);
    }
    // 3. 执行一次梦境
    await engine.dreamCycle();
    // 4. 再来一次对话，体现长程记忆
    const newMsg = "上次说的回测慢，有没有什么加速方法？";
    console.log(`[用户] ${newMsg}`);
    const clues = await engine.extractClues(newMsg);
    const activated = engine.activationSpread(clues.map(c => c.vec));
    const context = await engine.assembleContext(activated);
    console.log(`[检索到的自传记忆上下文]:\n${context}`);
    console.log("[助手] 基于记忆回复... (mock)");
}
main().catch(console.error);
//# sourceMappingURL=autobiographical_memory_core.original.js.map