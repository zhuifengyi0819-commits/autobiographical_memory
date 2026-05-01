import { EpNodeData, AssoEdgeData } from '../types/index';

export class MemoryGraph {
  nodes: Map<string, EpNodeData>;
  edges: Map<string, AssoEdgeData>;
  outEdges: Map<string, AssoEdgeData[]>;
  inEdges: Map<string, AssoEdgeData[]>;
  private workingMemorySet: Set<string> = new Set();

  constructor() {
    this.nodes = new Map();
    this.edges = new Map();
    this.outEdges = new Map();
    this.inEdges = new Map();
  }

  addNode(node: EpNodeData): void {
    this.nodes.set(node.id, node);
    if (!this.outEdges.has(node.id)) this.outEdges.set(node.id, []);
    if (!this.inEdges.has(node.id)) this.inEdges.set(node.id, []);
    // Auto-add to WM if not archived
    if (node.stability !== 'archived') {
      this.workingMemorySet.add(node.id);
    }
  }

  addEdge(edge: AssoEdgeData): void {
    this.edges.set(edge.id, edge);
    this.outEdges.get(edge.source)?.push(edge);
    this.inEdges.get(edge.target)?.push(edge);
  }

  getNode(id: string): EpNodeData | undefined {
    return this.nodes.get(id);
  }

  getOutEdges(nodeId: string): AssoEdgeData[] {
    return this.outEdges.get(nodeId) ?? [];
  }

  getInEdges(nodeId: string): AssoEdgeData[] {
    return this.inEdges.get(nodeId) ?? [];
  }

  removeEdge(edgeId: string): boolean {
    const edge = this.edges.get(edgeId);
    if (!edge) return false;
    this.edges.delete(edgeId);
    const outList = this.outEdges.get(edge.source);
    if (outList) {
      const idx = outList.findIndex(e => e.id === edgeId);
      if (idx >= 0) outList.splice(idx, 1);
    }
    const inList = this.inEdges.get(edge.target);
    if (inList) {
      const idx = inList.findIndex(e => e.id === edgeId);
      if (idx >= 0) inList.splice(idx, 1);
    }
    return true;
  }

  getAllNodes(ownerId?: string): EpNodeData[] {
    const nodes = Array.from(this.nodes.values());
    if (ownerId) return nodes.filter(n => n.ownerId === ownerId);
    return nodes;
  }

  getAllEdges(ownerId?: string): AssoEdgeData[] {
    const edges = Array.from(this.edges.values());
    if (ownerId) return edges.filter(e => e.ownerId === ownerId);
    return edges;
  }

  // ─── Working Memory / Long-Term Memory tiering ───────────────────────────

  getWorkingMemoryNodes(): EpNodeData[] {
    return Array.from(this.workingMemorySet)
      .map(id => this.nodes.get(id))
      .filter((n): n is EpNodeData => n !== undefined);
  }

  getLTMNodes(): EpNodeData[] {
    return Array.from(this.nodes.values()).filter(
      n => !this.workingMemorySet.has(n.id)
    );
  }

  getWorkingMemorySize(): number {
    return this.workingMemorySet.size;
  }

  promoteToWM(nodeId: string): void {
    this.workingMemorySet.add(nodeId);
  }

  demoteToLTM(nodeId: string): void {
    this.workingMemorySet.delete(nodeId);
  }

  isInWorkingMemory(nodeId: string): boolean {
    return this.workingMemorySet.has(nodeId);
  }

  toJSON(): object {
    return {
      nodes: Array.from(this.nodes.values()),
      edges: Array.from(this.edges.values()),
    };
  }

  static fromJSON(data: { nodes: EpNodeData[]; edges: AssoEdgeData[] }): MemoryGraph {
    const g = new MemoryGraph();
    // addNode auto-adds non-archived nodes to WM
    for (const n of data.nodes) g.addNode(n);
    for (const e of data.edges) g.addEdge(e);
    return g;
  }
}
