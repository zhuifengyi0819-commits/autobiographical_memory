import { MemoryGraph } from '../core/memoryGraph';
import { EpNodeData } from '../types/index';

export interface ForgettingConfig {
  /** Minimum vitality threshold below which nodes get archived */
  threshold?: number;
  /** Half-life in days for episodic nodes (time factor: e^(-ageDays/halfLife)) */
  episodicHalfLife?: number;
  /** Half-life in days for fleeting nodes */
  fleetingHalfLife?: number;
  /** Exponent for the frequency factor (default 0.5: sqrt(frequency)) */
  frequencyExponent?: number;
}

export interface ForgettingResult {
  archived: number;
  total: number;
  details: Array<{ nodeId: string; vitality: number; reason: string }>;
}

const DEFAULT_HALF_LIFE_EPISODIC = 60;   // ~60 days half-life
const DEFAULT_HALF_LIFE_FLEETING = 7;    // ~7 days half-life
const DEFAULT_FREQUENCY_EXP = 0.5;       // sqrt(frequency)
const DEFAULT_THRESHOLD = 0.05;

/**
 * Apply dual-factor forgetting to all non-core, non-archived nodes.
 *
 * Dual-factor formula: vitality = frequency^freqExp × e^(-ageDays/halfLife)
 *
 * - frequency: cumulative activation count (proxy for access/importance)
 * - ageDays: days since node creation
 * - halfLife: configurable per node stability type
 *
 * Nodes whose vitality drops below threshold are archived.
 */
export function applyForgetting(
  graph: MemoryGraph,
  config: ForgettingConfig = {},
): ForgettingResult {
  const halfLifeEpi = config.episodicHalfLife ?? DEFAULT_HALF_LIFE_EPISODIC;
  const halfLifeFlee = config.fleetingHalfLife ?? DEFAULT_HALF_LIFE_FLEETING;
  const freqExp = config.frequencyExponent ?? DEFAULT_FREQUENCY_EXP;
  const threshold = config.threshold ?? DEFAULT_THRESHOLD;
  const now = Date.now();

  let archived = 0;
  const details: ForgettingResult['details'] = [];

  for (const node of graph.getAllNodes()) {
    if (node.stability === 'core' || node.stability === 'archived') continue;

    // Frequency factor: use cumulative activation count as a proxy for access frequency
    // Add 1 to avoid sqrt(0) = 0 when node has never been activated
    const frequency = (node.activationCount ?? 0) + 1;
    const freqFactor = Math.pow(frequency, freqExp);

    // Time factor: exponential decay with configurable half-life
    const halfLife = node.stability === 'fleeting' ? halfLifeFlee : halfLifeEpi;
    const ageDays = (now - node.timestamp.getTime()) / (1000 * 60 * 60 * 24);
    const timeFactor = Math.exp(-ageDays / halfLife);

    // Dual-factor vitality
    const vitality = freqFactor * timeFactor;

    if (vitality < threshold) {
      node.stability = 'archived';
      archived++;
      details.push({ nodeId: node.id, vitality, reason: 'below_threshold' });
    } else {
      details.push({ nodeId: node.id, vitality, reason: 'active' });
    }
  }

  return {
    archived,
    total: graph.getAllNodes().length,
    details,
  };
}
