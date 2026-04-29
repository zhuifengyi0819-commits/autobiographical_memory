import * as crypto from 'crypto';

export function uuid(): string {
  return crypto.randomBytes(4).toString('hex');
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function randomEmbedding(dim = 128): number[] {
  return Array.from({ length: dim }, () => Math.random() * 2 - 1);
}

export function topK<T>(arr: T[], keyFunc: (x: T) => number, k: number): T[] {
  return arr.sort((a, b) => keyFunc(b) - keyFunc(a)).slice(0, k);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}