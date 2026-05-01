import { DatabaseSync } from 'node:sqlite';
import { MemoryGraph } from '../core/memoryGraph';
import { EpNodeData, AssoEdgeData } from '../types/index';

export class MemoryStore {
  private db: DatabaseSync;

  constructor(dbPath: string = ':memory:') {
    this.db = new DatabaseSync(dbPath);
    this.init();
  }

  private init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS nodes (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        narrative TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        emotional_tone TEXT,
        self_relevance REAL,
        stability TEXT,
        sensory TEXT,
        embedding BLOB,
        grounding_tags TEXT,
        activation REAL,
        activation_count INTEGER,
        owner_id TEXT
      );

      CREATE TABLE IF NOT EXISTS edges (
        id TEXT PRIMARY KEY,
        source TEXT NOT NULL,
        target TEXT NOT NULL,
        relation TEXT,
        weight REAL,
        weight_history TEXT,
        causal_alpha REAL,
        causal_beta REAL,
        embedding BLOB,
        noise_scale REAL,
        dormancy INTEGER,
        created_time TEXT,
        last_activated TEXT,
        owner_id TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_edges_source ON edges(source);
      CREATE INDEX IF NOT EXISTS idx_edges_target ON edges(target);
    `);
  }

  saveGraph(graph: MemoryGraph): void {
    // Synchronous SQLite — sequential inserts are fast enough for this use case
    const insertNode = this.db.prepare(`
      INSERT OR REPLACE INTO nodes (id, type, narrative, timestamp, emotional_tone,
        self_relevance, stability, sensory, embedding, grounding_tags, activation, activation_count, owner_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertEdge = this.db.prepare(`
      INSERT OR REPLACE INTO edges (id, source, target, relation, weight, weight_history,
        causal_alpha, causal_beta, embedding, noise_scale, dormancy, created_time, last_activated, owner_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const node of graph.getAllNodes()) {
      insertNode.run(
        node.id, node.type, node.narrative, node.timestamp.toISOString(),
        node.emotionalTone, node.selfRelevance, node.stability,
        JSON.stringify(node.sensory),
        node.embedding ? Buffer.from(new Float32Array(node.embedding).buffer) : null,
        JSON.stringify(node.groundingTags),
        node.activation ?? 0,
        node.activationCount ?? 0,
        node.ownerId ?? null
      );
    }

    for (const edge of graph.getAllEdges()) {
      insertEdge.run(
        edge.id, edge.source, edge.target, edge.relation,
        edge.weight, JSON.stringify(edge.weightHistory),
        edge.causalBeta ? edge.causalBeta[0] : null,
        edge.causalBeta ? edge.causalBeta[1] : null,
        edge.embedding ? Buffer.from(new Float32Array(edge.embedding).buffer) : null,
        edge.noiseScale, edge.dormancy ? 1 : 0,
        edge.createdTime.toISOString(), edge.lastActivated.toISOString(),
        edge.ownerId ?? null
      );
    }
  }

  loadGraph(graph: MemoryGraph): void {
    const rows = this.db.prepare(`SELECT * FROM nodes`).all() as Record<string, any>[];
    for (const row of rows) {
      const node: EpNodeData = {
        id: row.id,
        type: row.type,
        narrative: row.narrative,
        timestamp: new Date(row.timestamp),
        emotionalTone: row.emotional_tone,
        selfRelevance: row.self_relevance,
        stability: row.stability,
        sensory: JSON.parse(row.sensory || '[]'),
        embedding: row.embedding ? Array.from(new Float32Array(row.embedding.buffer)) : [],
        groundingTags: JSON.parse(row.grounding_tags || '[]'),
        activation: row.activation ?? 0,
        activationCount: row.activation_count ?? 0,
        ownerId: row.owner_id ?? undefined,
      };
      graph.addNode(node);
    }

    const edgeRows = this.db.prepare(`SELECT * FROM edges`).all() as Record<string, any>[];
    for (const row of edgeRows) {
      const edge: AssoEdgeData = {
        id: row.id,
        source: row.source,
        target: row.target,
        relation: row.relation,
        weight: row.weight,
        weightHistory: JSON.parse(row.weight_history || '[]'),
        causalBeta: (row.causal_alpha !== null) ? [row.causal_alpha, row.causal_beta] : null,
        embedding: row.embedding ? Array.from(new Float32Array(row.embedding.buffer)) : [],
        noiseScale: row.noise_scale,
        dormancy: row.dormancy === 1,
        createdTime: new Date(row.created_time),
        lastActivated: new Date(row.last_activated),
        ownerId: row.owner_id ?? undefined,
      };
      graph.addEdge(edge);
    }
  }

  close(): void {
    this.db.close();
  }
}
