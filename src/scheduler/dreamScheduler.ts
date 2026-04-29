import * as cron from 'node-cron';
import { MemoryEngine } from '../core/memoryEngine';

export interface DreamSchedulerConfig {
  /** Cron expression, default: "0 3 * * *" (3am daily) */
  schedule?: string;
  /** Enable on init, default: false */
  autoStart?: boolean;
  /** Dream type: micro | deep | grand, default: deep */
  dreamType?: 'micro' | 'deep' | 'grand';
}

export class DreamScheduler {
  private engine: MemoryEngine;
  private task: cron.ScheduledTask | null = null;
  private schedule: string;
  private enabled: boolean = false;
  private lastRun: Date | null = null;
  private nextRun: Date | null = null;
  private onDream?: () => void;
  private dreamType: 'micro' | 'deep' | 'grand' = 'deep';

  constructor(engine: MemoryEngine, config: DreamSchedulerConfig = {}) {
    this.engine = engine;
    this.schedule = config.schedule ?? '0 3 * * *';
    this.dreamType = config.dreamType ?? 'deep';
    if (config.autoStart) this.start();
  }

  start(): void {
    if (this.task) {
      console.log('[调度器] 已在运行');
      return;
    }
    this.enabled = true;
    this.task = cron.schedule(this.schedule, async () => {
      console.log('[调度器] 触发梦境巩固...');
      try {
        const type = this.dreamType ?? 'deep';
        switch (type) {
          case 'micro':
            await this.engine.microDream();
            break;
          case 'deep':
            await this.engine.deepDream();
            break;
          case 'grand':
            await this.engine.grandDream();
            break;
        }
        this.lastRun = new Date();
        this.onDream?.();
        console.log('[调度器] 梦境完成');
      } catch (err) {
        console.error('[调度器] 梦境出错:', err);
      }
    });
    this.nextRun = this.getNextRunDate();
    console.log(`[调度器] 已启动 (cron: ${this.schedule}, 类型: ${this.dreamType})`);
  }

  stop(): void {
    this.task?.stop();
    this.task = null;
    this.enabled = false;
    this.nextRun = null;
    console.log('[调度器] 已停止');
  }

  status(): { enabled: boolean; schedule: string; lastRun: Date | null; nextRun: Date | null } {
    return {
      enabled: this.enabled,
      schedule: this.schedule,
      lastRun: this.lastRun,
      nextRun: this.nextRun,
    };
  }

  trigger(): Promise<void> {
    return this.engine.dreamCycle();
  }

  setDreamType(type: 'micro' | 'deep' | 'grand'): void {
    this.dreamType = type;
    console.log(`[调度器] 梦境类型已设为: ${type}`);
  }

  setCallback(cb: () => void): void {
    this.onDream = cb;
  }

  private getNextRunDate(): Date | null {
    const parts = this.schedule.split(' ');
    if (parts.length !== 5) return null;
    const [minute, hour] = [parts[0], parts[1]].map(Number);
    const now = new Date();
    const next = new Date();
    next.setHours(hour, minute, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    return next;
  }
}
