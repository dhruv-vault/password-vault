// Copy to the clipboard and wipe it again after a while.
//
// Browsers don't let a web page read the clipboard without asking, so we can't
// check whether the clipboard still holds our copy. We overwrite it with an
// empty string after the delay, and again whenever the vault locks.
// Limitation: if the app is in the background when the time is up, some
// browsers (notably iPhone Safari) refuse the write; we retry as soon as the
// app comes back to the front.

export interface ClipboardLike {
  writeText(text: string): Promise<void>;
}

export class AutoClearClipboard {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pendingClear = false;

  constructor(
    private readonly clipboard: ClipboardLike,
    private readonly clearAfterMs = 30_000,
  ) {}

  async copy(text: string): Promise<void> {
    await this.clipboard.writeText(text);
    this.pendingClear = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.clearNow(), this.clearAfterMs);
  }

  /** Wipes the clipboard if we put something there. Safe to call any time. */
  async clearNow(): Promise<void> {
    if (!this.pendingClear) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    try {
      await this.clipboard.writeText('');
      this.pendingClear = false;
    } catch {
      // Browser refused (app in background). Leave pendingClear set; retried on return.
    }
  }

  /** True if a wipe is still owed (e.g. it failed while in the background). */
  get owesClear(): boolean {
    return this.pendingClear && this.timer === null;
  }
}
