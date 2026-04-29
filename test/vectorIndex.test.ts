import { describe, it, expect } from 'vitest';
import { VectorIndex, BinningVectorIndex } from '../src/cognitive/vectorIndex';

function randomEmbedding(dim: number = 128): number[] {
  return Array.from({ length: dim }, () => Math.random() * 2 - 1);
}

describe('VectorIndex Interface', () => {
  it('should be implemented by BinningVectorIndex', () => {
    const index = new BinningVectorIndex(128, 64);
    expect(typeof index.build).toBe('function');
    expect(typeof index.insert).toBe('function');
    expect(typeof index.remove).toBe('function');
    expect(typeof index.search).toBe('function');
    expect(typeof index.clear).toBe('function');
  });
});

describe('BinningVectorIndex', () => {
  it('should build index and search for top-K', () => {
    const index = new BinningVectorIndex(128, 64);
    const nodes = [
      { id: 'a', embedding: randomEmbedding(128) },
      { id: 'b', embedding: randomEmbedding(128) },
      { id: 'c', embedding: randomEmbedding(128) },
    ];
    index.build(nodes);
    const results = index.search(nodes[0].embedding, 2);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].id).toBe('a'); // self should be highest
  });

  it('should insert and search new node', () => {
    const index = new BinningVectorIndex(128, 64);
    const emb = randomEmbedding(128);
    index.insert('x', emb);
    const results = index.search(emb, 1);
    expect(results[0].id).toBe('x');
  });

  it('should remove node', () => {
    const index = new BinningVectorIndex(128, 64);
    const emb = randomEmbedding(128);
    index.insert('y', emb);
    index.remove('y');
    const results = index.search(emb, 1);
    expect(results.find(r => r.id === 'y')).toBeUndefined();
  });

  it('should throw on dimension mismatch', () => {
    const index = new BinningVectorIndex(128, 64);
    expect(() => index.insert('z', randomEmbedding(64))).toThrow('Embedding dim mismatch');
  });

  it('should handle empty index search', () => {
    const index = new BinningVectorIndex(128, 64);
    const results = index.search(randomEmbedding(128), 5);
    expect(results).toEqual([]);
  });

  it('should overwrite on duplicate insert', () => {
    const index = new BinningVectorIndex(128, 64);
    const emb1 = randomEmbedding(128);
    const emb2 = randomEmbedding(128);
    index.insert('dup', emb1);
    index.insert('dup', emb2); // overwrite
    const results = index.search(emb2, 1);
    expect(results[0].id).toBe('dup');
    expect(results[0].score).toBeGreaterThan(0.99); // ~1.0 for exact match
  });

  it('should clear all data', () => {
    const index = new BinningVectorIndex(128, 64);
    index.insert('a', randomEmbedding(128));
    index.insert('b', randomEmbedding(128));
    index.clear();
    const results = index.search(randomEmbedding(128), 5);
    expect(results).toEqual([]);
  });
});
