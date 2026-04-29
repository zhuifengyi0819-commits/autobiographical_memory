import { ActivationLogEntry, MetaConfig } from '../types/index';

export interface ActivationMetrics {
  hitRate: number;      // fraction of relevant nodes that were activated
  missRate: number;     // fraction of relevant nodes that were NOT activated
  falseAlarmRate: number; // fraction of activated nodes that were irrelevant
  totalActivations: number;
  totalMisses: number;
}

export interface MetaRule {
  name: string;
  param: string;
  value: number;
  hitRateHistory: number[];
  active: boolean;
}

export class MetaRuleEngine {
  private rules: Map<string, MetaRule> = new Map();
  private metricsHistory: ActivationMetrics[] = [];

  constructor(initialRules?: Array<{ name: string; param: keyof MetaConfig; value: number }>) {
    if (initialRules) {
      for (const r of initialRules) {
        this.rules.set(String(r.param), {
          name: r.name,
          param: String(r.param),
          value: r.value,
          hitRateHistory: [],
          active: true,
        });
      }
    }
  }

  evaluateMetrics(metrics: ActivationMetrics): void {
    this.metricsHistory.push(metrics);
    if (this.metricsHistory.length > 30) this.metricsHistory.shift();
    for (const rule of this.rules.values()) {
      if (rule.active) {
        rule.hitRateHistory.push(metrics.hitRate);
        if (rule.hitRateHistory.length > 10) rule.hitRateHistory.shift();
      }
    }
  }

  computeHitRate(logs: ActivationLogEntry[], allRelevantIds: string[]): number {
    if (allRelevantIds.length === 0) return 0;
    const recentLogs = logs.slice(-20);
    const activated = new Set<string>();
    for (const log of recentLogs) {
      for (const id of log.activatedNodeIds) activated.add(id);
    }
    const hits = allRelevantIds.filter(id => activated.has(id)).length;
    return hits / allRelevantIds.length;
  }

  getRules(): MetaRule[] {
    return [...this.rules.values()];
  }

  getMetrics(): ActivationMetrics[] {
    return [...this.metricsHistory];
  }

  proposeRule(): { param: string; value: number } | null {
    // Simple strategy: if hit rate is declining, propose boosting a rule
    if (this.metricsHistory.length < 5) return null;
    const recent = this.metricsHistory.slice(-5);
    const trend = recent[recent.length - 1].hitRate - recent[0].hitRate;
    if (trend < -0.1) {
      // Find the rule with worst recent performance
      let worst: MetaRule | null = null;
      let worstAvg = 1.0;
      for (const rule of this.rules.values()) {
        if (rule.hitRateHistory.length > 0) {
          const avg = rule.hitRateHistory.reduce((a, b) => a + b, 0) / rule.hitRateHistory.length;
          if (avg < worstAvg) {
            worstAvg = avg;
            worst = rule;
          }
        }
      }
      if (worst && worst.value < 3.0) {
        return { param: worst.param, value: worst.value * 1.2 };
      }
    }
    return null;
  }

  applyRule(param: string, value: number): void {
    const rule = this.rules.get(param);
    if (rule) {
      rule.value = value;
    }
  }
}