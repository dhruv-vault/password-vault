import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCK_TIMES, EVERYDAY_CHOICES, IMPORTANT_CHOICES, importantHardLimitMs, parseLockTimes } from '../src/lock-times';

describe('auto-lock times chosen per device', () => {
  it('defaults to 5 minutes everyday and 1 minute Important', () => {
    expect(DEFAULT_LOCK_TIMES).toEqual({ everydayMs: 5 * 60_000, importantMs: 60_000 });
    expect(parseLockTimes(null)).toEqual(DEFAULT_LOCK_TIMES);
  });

  it('keeps a saved choice', () => {
    expect(parseLockTimes(JSON.stringify({ everydayMs: 30 * 60_000, importantMs: 30_000 }))).toEqual({ everydayMs: 30 * 60_000, importantMs: 30_000 });
  });

  it('refuses anything not on the list (never, huge, garbage) and uses the default instead', () => {
    expect(parseLockTimes(JSON.stringify({ everydayMs: 0, importantMs: 1e12 }))).toEqual(DEFAULT_LOCK_TIMES);
    expect(parseLockTimes(JSON.stringify({ everydayMs: '600000', importantMs: null }))).toEqual(DEFAULT_LOCK_TIMES);
    expect(parseLockTimes('not json')).toEqual(DEFAULT_LOCK_TIMES);
    expect(parseLockTimes('[1,2]')).toEqual(DEFAULT_LOCK_TIMES);
  });

  it('has no "never", tops out at an hour, and keeps Important short', () => {
    expect(Math.min(...EVERYDAY_CHOICES.map((c) => c.ms))).toBeGreaterThan(0);
    expect(Math.max(...EVERYDAY_CHOICES.map((c) => c.ms))).toBe(60 * 60_000);
    expect(Math.max(...IMPORTANT_CHOICES.map((c) => c.ms))).toBe(5 * 60_000);
  });

  it('Important still has a hard limit: 3 minutes, or 3x the idle time if longer', () => {
    expect(importantHardLimitMs(30_000)).toBe(3 * 60_000);
    expect(importantHardLimitMs(60_000)).toBe(3 * 60_000);
    expect(importantHardLimitMs(5 * 60_000)).toBe(15 * 60_000);
  });
});
