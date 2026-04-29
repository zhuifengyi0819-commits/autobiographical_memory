import { cosineSimilarity } from '../core/utils';

export interface VectorIndex {
  build(nodes: Array<{ id: string; embedding: number[] }>): void;
  insert(id: string, embedding: number[]): void;
  remove(id: string): void;
  search(query: number[], topK: number): Array<{ id: string; score: number }>;
  clear(): void;
}

interface VectorEntry {
  id: string;
  embedding: number[];
}

function topK<T>(arr: T[], keyFunc: (x: T) => number, k: number): T[] {
  return arr.sort((a, b) => keyFunc(b) - keyFunc(a)).slice(0, k);
}

export class BinningVectorIndex implements VectorIndex {
  private dimension: number;
  private nBins: number;
  private entries: Map<string, VectorEntry> = new Map();
  private bins: Map<string, string[]> = new Map(); // binKey -> entry ids

  constructor(dimension: number = 1024, nBins: number = 64) {
    this.dimension = dimension;
    this.nBins = nBins;
  }

  private getBinKey(embedding: number[]): string {
    // Hash first 16 dimensions to create bin key
    const first16 = embedding.slice(0, 16);
    let hash = 0;
    for (let i = 0; i < first16.length; i++) {
      hash = ((hash << 5) - hash + first16[i]) | 0;
    }
    const binIdx = Math.abs(hash) % this.nBins;
    return `bin_${binIdx}`;
  }

  private getNeighborBins(binKey: string): string[] {
    // Get neighboring bins for approximate search
    const binNum = parseInt(binKey.split('_')[1], 10);
    const neighbors: string[] = [];
    // Include the bin itself and adjacent bins
    for (let offset = -1; offset <= 1; offset++) {
      let neighbor = (binNum + offset + this.nBins) % this.nBins;
      neighbors.push(`bin_${neighbor}`);
    }
    return neighbors;
  }

  build(nodes: Array<{ id: string; embedding: number[] }>): void {
    this.clear();
    for (const node of nodes) {
      this.insert(node.id, node.embedding);
    }
  }

  insert(id: string, embedding: number[]): void {
    if (embedding.length !== this.dimension) {
      throw new Error('Embedding dim mismatch');
    }

    // Remove old entry if exists (for overwrite case)
    if (this.entries.has(id)) {
      this.remove(id);
    }

    const entry: VectorEntry = { id, embedding };
    this.entries.set(id, entry);

    const binKey = this.getBinKey(embedding);
    if (!this.bins.has(binKey)) {
      this.bins.set(binKey, []);
    }
    this.bins.get(binKey)!.push(id);
  }

  remove(id: string): void {
    const entry = this.entries.get(id);
    if (!entry) return;

    const binKey = this.getBinKey(entry.embedding);
    const binEntries = this.bins.get(binKey);
    if (binEntries) {
      const idx = binEntries.indexOf(id);
      if (idx !== -1) {
        binEntries.splice(idx, 1);
      }
    }
    this.entries.delete(id);
  }

  search(query: number[], topKCount: number): Array<{ id: string; score: number }> {
    if (this.entries.size === 0) return [];

    const queryBinKey = this.getBinKey(query);
    const neighborBins = this.getNeighborBins(queryBinKey);

    // Collect candidates from neighboring bins
    const candidateIds: string[] = [];
    for (const binKey of neighborBins) {
      const binEntries = this.bins.get(binKey);
      if (binEntries) {
        for (let i = 0; i < binEntries.length; i++) {
          candidateIds.push(binEntries[i]);
        }
      }
    }

    // Score all candidates
    const scored: Array<{ id: string; score: number }> = [];
    for (let i = 0; i < candidateIds.length; i++) {
      const id = candidateIds[i];
      const entry = this.entries.get(id);
      if (entry) {
        const score = cosineSimilarity(query, entry.embedding);
        scored.push({ id, score });
      }
    }

    // If not enough candidates, fall back to global brute-force
    if (scored.length < topKCount) {
      const allIds = Array.from(this.entries.keys());
      for (let i = 0; i < allIds.length; i++) {
        const id = allIds[i];
        if (candidateIds.indexOf(id) === -1) {
          const entry = this.entries.get(id);
          if (entry) {
            const score = cosineSimilarity(query, entry.embedding);
            scored.push({ id, score });
          }
        }
      }
    }

    // Get topK results
    const topResults = topK(scored, (x) => x.score, topKCount);
    return topResults;
  }

  clear(): void {
    this.entries.clear();
    this.bins.clear();
  }
}
