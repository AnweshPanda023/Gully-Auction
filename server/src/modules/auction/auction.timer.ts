export interface Scheduler {
  schedule(key: string, atMs: number, fn: () => void): void;
  cancel(key: string): void;
  cancelAll(): void;
}

export class TimeoutScheduler implements Scheduler {
  private readonly timers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly now: () => number) {}

  schedule(key: string, atMs: number, fn: () => void): void {
    this.cancel(key);
    const delay = Math.max(0, atMs - this.now());
    const timer = setTimeout(() => {
      this.timers.delete(key);
      fn();
    }, delay);
    this.timers.set(key, timer);
  }

  cancel(key: string): void {
    const timer = this.timers.get(key);
    if (!timer) return;
    clearTimeout(timer);
    this.timers.delete(key);
  }

  cancelAll(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }
}

/** Deterministic scheduler for tests. Nothing runs until `runDue` is called. */
export class ManualScheduler implements Scheduler {
  readonly tasks = new Map<string, { at: number; fn: () => void }>();

  schedule(key: string, atMs: number, fn: () => void): void {
    this.tasks.set(key, { at: atMs, fn });
  }

  cancel(key: string): void {
    this.tasks.delete(key);
  }

  cancelAll(): void {
    this.tasks.clear();
  }

  runDue(now: number): void {
    const due = [...this.tasks.entries()].filter(([, task]) => task.at <= now);
    for (const [key] of due) this.tasks.delete(key);
    for (const [, task] of due) task.fn();
  }
}
