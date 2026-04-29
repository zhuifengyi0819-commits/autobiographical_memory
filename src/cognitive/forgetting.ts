import { MemoryGraph } from '../core/memoryGraph';
import { EpNodeData } from '../types/index';

export interface ForgettingConfig {
  /** Minimum vitality threshold below which nodes get archived */
  threshold?: number;
  /** Base decay rate per day for episodic nodes */
  episodicDecayRate?: number;
  /** Base decay rate per day for fleeting nodes */
  fleetingDecayRate?: number;
}

export function applyForgetting(
  graph: MemoryGraph,
  config: ForgettingConfig = {}
): { archived: number; total: number } {
  const threshold = config.threshold ?? 0.1;
  const episodicDecay = config.episodicDecayRate ?? 0.03;
  const fleetingDecay = config.fleetingDecayRate ?? 0.08;
  const now = Date.now();
  let archived = 0;

  for (const node of graph.getAllNodes()) {
    if (node.stability === 'core' || node.stability === 'archived') continue;
    const daysSinceActive = (now - node.timestamp.getTime()) / (1000 * 60 * 60 * 24);
    const baseDecay = node.stability === 'fleeting' ? fleetingDecay : episodicDecay;
    // Vitality = activation * exp(-decay * days), minimum baseline
    const vitality = Math.max(0.01, (node.activation ?? 0) + 0.1) * Math.exp(-baseDecay * daysSinceActive);
    if (vitality < threshold) {
      node.stability = 'archived';
      archived++;
    }
  }

  return { archived, total: graph.getAllNodes().length };
}
