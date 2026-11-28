import { afterEach, describe, expect, it, vi } from 'vitest';
import { AutoLock } from '../src/autolock';
import { AutoClearClipboard } from '../src/clipboard';

afterEach(() => vi.useRealTimers());

describe('auto-lock', () => {
  it('locks after the time with no use, counting time spent in the background', () => {
    let t = 0;
    let locked = 0;
    const lock = new AutoLock({ timeoutMs: 5 * 60_000, onLock: () => locked++, now: () => t });
    t = 4 * 60_000;
    expect(lock.check()).toBe(false);
    lock.touch();
    t += 4 * 60_000;
    expect(lock.check()).toBe(false);
    t += 61_000; // e.g. phone was asleep; no timer fired
    expect(lock.check()).toBe(true);
    expect(locked).toBe(1);
    expect(lock.check()).toBe(false); // only once
  });

  it('checks on its own every few seconds', () => {
    vi.useFakeTimers();
    let locked = false;
    const lock = new AutoLock({ timeoutMs: 10_000, onLock: () => (locked = true), checkEveryMs: 1000 });
    lock.start();
    vi.advanceTimersByTime(9_000);
    expect(locked).toBe(false);
    vi.advanceTimersByTime(2_000);
    expect(locked).toBe(true);
  });
});

describe('clipboard', () => {
  function fakeClipboard() {
    const writes: string[] = [];
    let fail = false;
    return {
      writes,
      setFail: (f: boolean) => (fail = f),
      writeText: async (t: string) => {
        if (fail) throw new Error('denied');
        writes.push(t);
      },
    };
  }

  it('wipes the clipboard 30 seconds after copying', async () => {
    vi.useFakeTimers();
    const cb = fakeClipboard();
    const c = new AutoClearClipboard(cb, 30_000);
    await c.copy('Fake-Pass');
    await vi.advanceTimersByTimeAsync(29_000);
    expect(cb.writes).toEqual(['Fake-Pass']);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(cb.writes).toEqual(['Fake-Pass', '']);
  });

  it('a second copy restarts the countdown', async () => {
    vi.useFakeTimers();
    const cb = fakeClipboard();
    const c = new AutoClearClipboard(cb, 30_000);
    await c.copy('a');
    await vi.advanceTimersByTimeAsync(20_000);
    await c.copy('b');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(cb.writes).toEqual(['a', 'b']);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(cb.writes).toEqual(['a', 'b', '']);
  });

  it('remembers to wipe later if the browser refused (app in background)', async () => {
    vi.useFakeTimers();
    const cb = fakeClipboard();
    const c = new AutoClearClipboard(cb, 1_000);
    await c.copy('a');
    cb.setFail(true);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(c.owesClear).toBe(true);
    cb.setFail(false);
    await c.clearNow();
    expect(cb.writes).toEqual(['a', '']);
    expect(c.owesClear).toBe(false);
  });

  it('clearNow does nothing if we never copied', async () => {
    const cb = fakeClipboard();
    await new AutoClearClipboard(cb).clearNow();
    expect(cb.writes).toEqual([]);
  });
});
