// Locks the vault after a period of no use. Works off timestamps rather than a
// single timer, so time spent with the app in the background still counts
// (phones pause timers for background apps).

export interface AutoLockOptions {
  /** Milliseconds of no use before locking. */
  timeoutMs: number;
  onLock: () => void;
  now?: () => number;
  /** How often to check, in ms. */
  checkEveryMs?: number;
}

export class AutoLock {
  private last: number;
  private interval: ReturnType<typeof setInterval> | null = null;
  private readonly now: () => number;
  private stopped = false;

  constructor(private readonly options: AutoLockOptions) {
    this.now = options.now ?? Date.now;
    this.last = this.now();
  }

  start(): void {
    this.interval = setInterval(() => this.check(), this.options.checkEveryMs ?? 5_000);
  }

  /** Call on any tap, click, key press or scroll. */
  touch(): void {
    if (!this.stopped) this.last = this.now();
  }

  /** Locks if the time is up. Returns true if it locked. */
  check(): boolean {
    if (this.stopped) return false;
    if (this.now() - this.last >= this.options.timeoutMs) {
      this.stop();
      this.options.onLock();
      return true;
    }
    return false;
  }

  stop(): void {
    this.stopped = true;
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
  }

  msLeft(): number {
    return Math.max(0, this.options.timeoutMs - (this.now() - this.last));
  }
}
