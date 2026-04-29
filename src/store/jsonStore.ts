import fs from 'fs';
import { MemoryGraph } from '../core/memoryGraph';
import { EpNodeData, AssoEdgeData } from '../types/index';

export class JSONStore {
  constructor(private filePath: string) {}

  saveGraph(graph: MemoryGraph): void {
    const data = {
      nodes: graph.getAllNodes(),
      edges: graph.getAllEdges(),
    };
    fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2), 'utf-8');
  }

  loadGraph(graph: MemoryGraph): void {
    if (!fs.existsSync(this.filePath)) return;
    const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
    for (const n of (raw.nodes || [])) {
      const node: EpNodeData = {
        id: n.id,
        type: n.type,
        narrative: n.narrative,
        timestamp: new Date(n.timestamp),
        emotionalTone: n.emotionalTone,
        selfRelevance: n.selfRelevance,
        stability: n.stability,
        sensory: n.sensory || [],
        embedding: n.embedding || [],
        groundingTags: n.groundingTags || [],
        activation: 0,
      };
      graph.addNode(node);
    }
    for (const e of (raw.edges || [])) {
      const edge: AssoEdgeData = {
        id: e.id,
        source: e.source,
        target: e.target,
        relation: e.relation,
        weight: e.weight,
        weightHistory: e.weightHistory || [],
        causalBeta: e.causalBeta || null,
        embedding: e.embedding || [],
        noiseScale: e.noiseScale ?? 0.2,
        dormancy: e.dormancy ?? false,
        createdTime: new Date(e.createdTime),
        lastActivated: new Date(e.lastActivated),
      };
      graph.addEdge(edge);
    }
  }
}
