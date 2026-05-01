import { EpNodeData, AssoEdgeData, MetaConfig, ActivationLogEntry } from '../types/index';
import { MemoryGraph } from './memoryGraph';
import { ILlmAdapter } from '../adapters/llmAdapter';
import { spreadingActivation } from '../cognitive/spreadingActivation';
import { MetaRuleEngine } from '../cognitive/metaRuleEngine';
import { applyForgetting } from '../cognitive/forgetting';
import { ConversationWindow } from '../llm/conversation';
import { cosineSimilarity, clamp, uuid, randomEmbedding } from './utils';
import { getEmbeddings } from '../llm/client';

export interface IStorage {
  saveGraph(graph: MemoryGraph): void;
  loadGraph(graph: MemoryGraph): void;
}

export class MemoryEngine {
  graph: MemoryGraph;
  metaConfig: MetaConfig;
  activationLog: ActivationLogEntry[];
  llm: ILlmAdapter;
  private storage: IStorage | null = null;
  metaRuleEngine?: MetaRuleEngine;
  conversationWindows: Map<string, ConversationWindow> = new Map();
  private turnCount = 0;

  constructor(graph: MemoryGraph, llm: ILlmAdapter, storage?: IStorage) {
    this.graph = graph;
    this.llm = llm;
    this.storage = null;
    this.metaConfig = { causalBoost: 1.2, emotionBoost: 1.5 };
    this.activationLog = [];
  }

  private getConversationWindow(ownerId: string): ConversationWindow {
    let cw = this.conversationWindows.get(ownerId);
    if (!cw) {
      cw = new ConversationWindow(30);
      this.conversationWindows.set(ownerId, cw);
    }
    return cw;
  }

  setStorage(storage: IStorage): void {
    this.storage = storage;
  }

  save(): void {
    this.storage?.saveGraph(this.graph);
  }

  private autoSave(): void {
    this.storage?.saveGraph(this.graph);
  }

  async processTurn(userInput: string, ownerId: string = 'default'): Promise<string> {
    this.turnCount++;
    const clues = await this.llm.extractClues(userInput);
    const clueVecs = clues.map(c => c.vec);

    const { activatedNodes, logs } = spreadingActivation(
      this.graph.getWorkingMemoryNodes(),
      clueVecs,
      (id) => this.graph.getOutEdges(id),
      this.metaConfig,
      this.activationLog,
    );
    this.activationLog = logs;

    // Write activation values back to nodes so forgetting can read them
    for (const node of activatedNodes) {
      const graphNode = this.graph.getNode(node.id);
      if (graphNode) {
        graphNode.activation = node.activation;
        graphNode.activationCount = node.activationCount ?? graphNode.activationCount ?? 0;
      }
    }

    const context = await this.llm.assembleContext(activatedNodes);
    const cw = this.getConversationWindow(ownerId);
    const ragPrompt = cw.buildRagPrompt(ownerId, userInput, context);
    const aiResponse = await this.llm.generateResponse(ragPrompt, ownerId);

    // Record the turn in conversation history
    cw.add(ownerId, 'user', userInput);
    cw.add(ownerId, 'assistant', aiResponse);

    // Incremental Hebbian update after each turn: strengthen edges between co-activated nodes
    if (activatedNodes.length >= 2) {
      const lr = 0.03;
      for (let i = 0; i < activatedNodes.length; i++) {
        for (let j = i + 1; j < activatedNodes.length; j++) {
          const a = activatedNodes[i], b = activatedNodes[j];
          const edgesA = this.graph.getOutEdges(a.id);
          const edgeAB = edgesA.find(e => e.target === b.id);
          if (edgeAB) {
            const newWeight = edgeAB.weight + lr * (1 - edgeAB.weight);
            edgeAB.weight = clamp(newWeight, 0.01, 1.0);
            edgeAB.weightHistory.push(edgeAB.weight);
          }
        }
      }
    }

    console.log(`[激活] clueVecs=${clueVecs.length} activated=${activatedNodes.length} ids=${activatedNodes.map(n => n.id + '(' + n.narrative.slice(0,15) + ')').join(',')}`);
    // Only create memory node when the interaction has sufficient novelty
    const shouldRemember = await this.llm.shouldCreateMemory(userInput, aiResponse, activatedNodes);
    if (shouldRemember) {
      const newNode = await this.llm.createEpisodicNode(userInput, aiResponse, activatedNodes);
      if (newNode) {
        // De-duplication: check if a near-duplicate node already exists (similarity > 0.97)
        // NOTE: 0.97 allows fine-grained episodic memories; use string-based exact match if still too aggressive
        const existing = this.graph.getAllNodes().find(
          n => n.ownerId === ownerId && cosineSimilarity(n.embedding, newNode.embedding) > 0.97
        );
        if (!existing) {
          newNode.ownerId = ownerId;
          this.graph.addNode(newNode);
          const edgeData = await this.llm.createAssociativeEdges(newNode, activatedNodes);
          for (const e of edgeData) {
            this.graph.addEdge({
              id: uuid(),
              source: e.source,
              target: e.target,
              relation: e.relation,
              weight: e.weight,
              weightHistory: [e.weight],
              causalBeta: e.causal ? [1, 1] : null,
              embedding: e.embedding,
              noiseScale: 0.2,
              dormancy: false,
              createdTime: new Date(),
              lastActivated: new Date(),
              ownerId: ownerId,
            });
          }
          // Bridge edges: connect new node to top-K(20) most similar WM nodes only
          // (avoids O(n²) edges — LTM nodes don't need dense connectivity)
          const wmNodes = this.graph.getWorkingMemoryNodes()
            .filter(n => n.id !== newNode.id);

          const KNearest = 20;
          const similarities = wmNodes
            .map(n => ({ node: n, sim: cosineSimilarity(newNode.embedding, n.embedding) as number }))
            .sort((a, b) => b.sim - a.sim)
            .slice(0, KNearest);

          for (const entry of similarities) {
            const sim = entry.sim;
            const existing = entry.node;
            const bridgeWeight = sim > 0.5 ? 0.3 + sim * 0.5 : 0.3;
            this.graph.addEdge({
              id: uuid(),
              source: newNode.id,
              target: existing.id,
              relation: '关联',
              weight: bridgeWeight,
              weightHistory: [bridgeWeight],
              causalBeta: null,
              embedding: randomEmbedding(),
              noiseScale: 0.2,
              dormancy: false,
              createdTime: new Date(),
              lastActivated: new Date(),
              ownerId: ownerId,
            });
            this.graph.addEdge({
              id: uuid(),
              source: existing.id,
              target: newNode.id,
              relation: '关联',
              weight: bridgeWeight,
              weightHistory: [bridgeWeight],
              causalBeta: null,
              embedding: randomEmbedding(),
              noiseScale: 0.2,
              dormancy: false,
              createdTime: new Date(),
              lastActivated: new Date(),
              ownerId: ownerId,
            });
          }
          console.log(`[新记忆] 创建节点 ${newNode.id}: ${newNode.narrative}`);
        }
      }
    }

    // Tier maintenance every 50 turns
    if (this.turnCount % 50 === 0) {
      this.tierMaintenance();
    }

    this.autoSave();
    return aiResponse;
  }

  async dreamCycle(): Promise<void> {
    console.log("\n--- 梦境开始 ---");
    const recentNodes = this.graph.getAllNodes().filter(n => {
      const days = (Date.now() - n.timestamp.getTime()) / (1000 * 60 * 60 * 24);
      return days <= 3 && n.stability !== 'core';
    });
    if (recentNodes.length < 2) {
      console.log("无足够新记忆，跳过梦境。");
      return;
    }

      const narratives = recentNodes.map(n => n.narrative);
      const insightNarrative = await this.llm.generateDreamInsight(narratives);
      const [insightEmbedding] = await getEmbeddings([insightNarrative]);
      const insightNode: EpNodeData = {
        id: uuid(),
        type: 'insight',
        narrative: insightNarrative,
        timestamp: new Date(),
        emotionalTone: 'neutral',
        selfRelevance: 0.9,
        stability: 'core',
        sensory: [],
        embedding: insightEmbedding,
        groundingTags: [],
        activation: 0,
      };
      this.graph.addNode(insightNode);
      for (const node of recentNodes.slice(0, 3)) {
        // Bidirectional edges so spreading activation can reach insight from episodic AND vice versa
        for (const [src, tgt, rel] of [
          [insightNode, node, '是...的体现'],
          [node, insightNode, '启发了'],
        ] as [EpNodeData, EpNodeData, string][]) {
          this.graph.addEdge({
            id: uuid(),
            source: src.id,
            target: tgt.id,
            relation: rel,
            weight: 0.7,
            weightHistory: [0.7],
            causalBeta: null,
            embedding: insightEmbedding,
            noiseScale: 0.2,
            dormancy: false,
            createdTime: new Date(),
            lastActivated: new Date(),
          });
        }
      }
    console.log(`[梦境] 生成洞察节点 ${insightNode.id}: ${insightNarrative}`);

    for (const edge of this.graph.getAllEdges()) {
      let coAct = 0, srcActTotal = 0;
      for (const log of this.activationLog) {
        if (log.activatedNodeIds.includes(edge.source)) {
          srcActTotal++;
          if (log.activatedNodeIds.includes(edge.target)) coAct++;
        }
      }
      if (srcActTotal > 0) {
        const lr = 0.1;
        const newWeight = edge.weight + lr * (coAct / srcActTotal - 0.5);
        edge.weight = clamp(newWeight, 0.01, 1.0);
        edge.weightHistory.push(edge.weight);
        const ageDays = (Date.now() - edge.createdTime.getTime()) / (1000 * 60 * 60 * 24);
        edge.noiseScale = Math.max(0.05, 0.3 * Math.exp(-ageDays / 30));
        if (edge.weight < 0.05 && ageDays > 30) edge.dormancy = true;
      }
    }

    for (const edge of this.graph.getAllEdges()) {
      if (edge.causalBeta) {
        const [alpha, beta] = edge.causalBeta;
        if (Math.random() < 0.3) {
          edge.causalBeta = [alpha + 1, beta];
        } else {
          edge.causalBeta = [alpha, beta + 1];
        }
        edge.weight = edge.causalBeta[0] / (edge.causalBeta[0] + edge.causalBeta[1]);
      }
    }

    const forgetResult = applyForgetting(this.graph);
    if (forgetResult.archived > 0) {
      console.log(`[遗忘] 已归档 ${forgetResult.archived} 个低活力节点。`);
    }

    if (this.metaRuleEngine) {
      const relevantIds = this.graph.getAllNodes()
        .filter(n => n.stability !== 'core' && n.stability !== 'archived')
        .map(n => n.id);
      const hitRate = this.metaRuleEngine.computeHitRate(this.activationLog, relevantIds);
      this.metaRuleEngine.evaluateMetrics({
        hitRate,
        missRate: 1 - hitRate,
        falseAlarmRate: 0,
        totalActivations: this.activationLog.length,
        totalMisses: relevantIds.length - Math.floor(hitRate * relevantIds.length),
      });
      const proposal = this.metaRuleEngine.proposeRule();
      if (proposal) {
        console.log(`[元规则] 建议调整 ${proposal.param} -> ${proposal.value.toFixed(2)}`);
        this.metaRuleEngine.applyRule(proposal.param, proposal.value);
        if (proposal.param === 'causalBoost') this.metaConfig.causalBoost = proposal.value;
        if (proposal.param === 'emotionBoost') this.metaConfig.emotionBoost = proposal.value;
      }
    }

    this.tierMaintenance();
    this.autoSave();
    console.log("--- 梦境结束 ---\n");
  }

  async microDream(): Promise<void> {
    console.log("\n--- 微梦开始 (快速赫布更新) ---");
    // Only do Hebbian weight update, no insight generation
    for (const edge of this.graph.getAllEdges()) {
      let coAct = 0, srcActTotal = 0;
      for (const log of this.activationLog) {
        if (log.activatedNodeIds.includes(edge.source)) {
          srcActTotal++;
          if (log.activatedNodeIds.includes(edge.target)) coAct++;
        }
      }
      if (srcActTotal > 0) {
        const lr = 0.05; // smaller LR for micro
        const newWeight = edge.weight + lr * (coAct / srcActTotal - 0.5);
        edge.weight = clamp(newWeight, 0.01, 1.0);
        edge.weightHistory.push(edge.weight);
      }
    }
    this.autoSave();
    console.log("--- 微梦结束 ---\n");
  }

  async deepDream(): Promise<void> {
    // Alias for full dreamCycle
    await this.dreamCycle();
  }

  async grandDream(): Promise<void> {
    console.log("\n--- 大梦开始 (跨时段全局模式挖掘) ---");
    // Get all nodes and look for cross-time patterns
    const allNodes = this.graph.getAllNodes().filter(n => n.stability !== 'archived');
    if (allNodes.length < 5) {
      console.log("记忆不足，跳过大梦。");
      return;
    }
    // Group by approximate time buckets (week/month)
    const byTime = new Map<string, EpNodeData[]>();
    for (const node of allNodes) {
      const key = node.timestamp.toISOString().slice(0, 7); // YYYY-MM
      if (!byTime.has(key)) byTime.set(key, []);
      byTime.get(key)!.push(node);
    }
    // Generate a cross-time insight if multiple time buckets exist
    if (byTime.size >= 2) {
      const buckets = [...byTime.entries()];
      const summary = buckets.map(([period, nodes]) =>
        `${period}: ${nodes.length}条记忆`
      ).join('; ');
      const prompt = `以下是自传记忆的跨时段分析。请总结一个高层洞察，描述用户行为模式或兴趣变化。

时段分布: ${summary}

洞察:`;
      // Use the LLM adapter if available
      try {
        const insightNarrative = await this.llm.generateDreamInsight(
          buckets.flatMap(([, nodes]) => nodes.map(n => n.narrative))
        );
        const [insightEmbedding] = await getEmbeddings([insightNarrative]);
        const insightNode: EpNodeData = {
          id: uuid(),
          type: 'insight',
          narrative: `[大梦洞察] ${insightNarrative}`,
          timestamp: new Date(),
          emotionalTone: 'neutral',
          selfRelevance: 1.0,
          stability: 'core',
          sensory: [],
          embedding: insightEmbedding,
          groundingTags: ['大梦', '跨时段'],
          activation: 0,
        };
        this.graph.addNode(insightNode);
        console.log(`[大梦] 生成跨时段洞察: ${insightNarrative}`);
      } catch (err) {
        console.warn('[大梦] LLM 调用失败:', err);
      }
    }
    // Also run basic forgetting
    applyForgetting(this.graph);
    this.autoSave();
    console.log("--- 大梦结束 ---\n");
  }

  async challengeMemory(nodeId: string, correction: string): Promise<void> {
    const node = this.graph.getNode(nodeId);
    if (!node) return;
    if (node.stability === 'core' || node.stability === 'archived') {
      console.log('[挑战] 核心或已归档节点不可被挑战。');
      return;
    }
    node.challenged = true;
    node.challengeNote = correction;
    const correctionNode: EpNodeData = {
      id: uuid(),
      type: 'event',
      narrative: correction,
      timestamp: new Date(),
      emotionalTone: 'frustrated',
      selfRelevance: node.selfRelevance * 0.5,
      stability: 'episodic',
      sensory: [],
      embedding: randomEmbedding(),
      groundingTags: [],
      activation: 0,
    };
    this.graph.addNode(correctionNode);
    this.graph.addEdge({
      id: uuid(),
      source: correctionNode.id,
      target: nodeId,
      relation: '纠正',
      weight: 0.9,
      weightHistory: [0.9],
      causalBeta: null,
      embedding: randomEmbedding(),
      noiseScale: 0.1,
      dormancy: false,
      createdTime: new Date(),
      lastActivated: new Date(),
    });
    this.autoSave();
    console.log(`[挑战] 节点 ${nodeId} 已被标记为被挑战，并创建了纠正节点 ${correctionNode.id}`);
  }

  async mergeNodes(sourceId: string, targetId: string): Promise<void> {
    const source = this.graph.getNode(sourceId);
    const target = this.graph.getNode(targetId);
    if (!source || !target) {
      console.log('[合并] 源节点或目标节点不存在。');
      return;
    }
    if (source.stability === 'core' || target.stability === 'core') {
      console.log('[合并] 核心节点不能被合并。');
      return;
    }
    if (sourceId === targetId) {
      console.log('[合并] 不能合并到自身。');
      return;
    }
    source.mergedInto = targetId;
    source.stability = 'archived';
    source.narrative = `[已合并到 ${targetId}] ${source.narrative}`;
    this.autoSave();
    console.log(`[合并] 节点 ${sourceId} 已合并到 ${targetId}。`);
  }

  // ─── Working Memory / Long-Term Memory tiering ─────────────────────────────

  private computeVitality(node: EpNodeData): number {
    const frequency = (node.activationCount ?? 0) + 1;
    const freqExp = 0.5;
    const halfLifeDays = node.stability === 'fleeting' ? 7 : node.stability === 'episodic' ? 60 : 999999;
    const ageMs = Date.now() - node.timestamp.getTime();
    const ageDays = ageMs / (1000 * 60 * 60 * 24);
    return Math.pow(frequency, freqExp) * Math.exp(-ageDays / halfLifeDays);
  }

  /**
   * tierMaintenance — called every 50 processTurn calls and after each dream cycle.
   * 1. Demote WM → LTM: low vitality OR WM over capacity
   * 2. Promote LTM → WM: recently activated (activationCount >= 3)
   * LTM Bridge Edges (WM → LTM, isLTMBridge=true) are created on demotion.
   */
  private tierMaintenance(): void {
    const WM_MAX = 100;

    // 1. Demote: WM → LTM
    const wmNodes = this.graph.getWorkingMemoryNodes();
    // Sort by vitality ascending (lowest first), excluding core nodes
    const wmSortable = wmNodes
      .filter(n => n.stability !== 'core')
      .map(n => ({ node: n, vitality: this.computeVitality(n) }))
      .sort((a, b) => a.vitality - b.vitality);

    for (const { node } of wmSortable) {
      // Compute days since last activation from activationLog
      let lastActTime = node.timestamp.getTime();
      for (let i = this.activationLog.length - 1; i >= 0; i--) {
        if (this.activationLog[i].activatedNodeIds.includes(node.id)) {
          lastActTime = this.activationLog[i].timestamp.getTime();
          break;
        }
      }
      const daysSinceActivated = (Date.now() - lastActTime) / (1000 * 60 * 60 * 24);
      const vitality = this.computeVitality(node);

      const overCapacity = this.graph.getWorkingMemorySize() > WM_MAX;
      const lowVitality = vitality < 0.1 && daysSinceActivated > 30;

      if (overCapacity || lowVitality) {
        this.graph.demoteToLTM(node.id);
        // Create LTM Bridge Edges: WM neighbors → this LTM node
        const wmNeighbors = this.graph.getOutEdges(node.id)
          .map(e => this.graph.getNode(e.target))
          .filter((n): n is EpNodeData => n !== undefined && this.graph.isInWorkingMemory(n.id))
          .slice(0, 5);
        for (const neighbor of wmNeighbors) {
          const sim = cosineSimilarity(node.embedding, neighbor.embedding);
          this.graph.addEdge({
            id: uuid(),
            source: neighbor.id,       // WM → LTM (isLTMBridge = sink)
            target: node.id,
            relation: '跨域关联',
            weight: sim > 0.5 ? sim * 0.5 : 0.3,
            weightHistory: [sim > 0.5 ? sim * 0.5 : 0.3],
            causalBeta: null,
            embedding: randomEmbedding(),
            noiseScale: 0.2,
            dormancy: false,
            isLTMBridge: true,
            createdTime: new Date(),
            lastActivated: new Date(),
          });
        }
      }
    }

    // 2. Promote: LTM → WM (recent activation growth)
    const ltmNodes = this.graph.getLTMNodes();
    for (const node of ltmNodes) {
      if (node.stability === 'core' || node.stability === 'archived') continue;
      if ((node.activationCount ?? 0) >= 3) {
        this.graph.promoteToWM(node.id);
        // Remove LTM Bridge Edges pointing to this node (it's now in WM)
        const inEdges = this.graph.getInEdges(node.id);
        for (const edge of inEdges) {
          if (edge.isLTMBridge) {
            this.graph.removeEdge(edge.id);
          }
        }
      }
    }
  }
}
