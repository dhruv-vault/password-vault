// How long each device waits before locking by itself. He picks these per device
// in Settings (a phone in a pocket and a laptop at home want different times).
// Saved in this device's localStorage: not secret, not in the vault, never synced.
// Only the listed choices are accepted, so a bad saved value falls back to the default.

import { EVERYDAY_LOCK_MS, IMPORTANT_LOCK_MS, IMPORTANT_MAX_OPEN_MS } from './settings';

export interface LockChoice {
  ms: number;
  label: string;
}

const MIN = 60_000;

/** Everyday: no "never" on purpose; an hour is the longest. */
export const EVERYDAY_CHOICES: readonly LockChoice[] = [
  { ms: 1 * MIN, label: '1 minute' },
  { ms: 2 * MIN, label: '2 minutes' },
  { ms: 5 * MIN, label: '5 minutes' },
  { ms: 10 * MIN, label: '10 minutes' },
  { ms: 15 * MIN, label: '15 minutes' },
  { ms: 30 * MIN, label: '30 minutes' },
  { ms: 60 * MIN, label: '1 hour' },
];

/** Important (bank, email…): kept short. */
export const IMPORTANT_CHOICES: readonly LockChoice[] = [
  { ms: 30_000, label: '30 seconds' },
  { ms: 1 * MIN, label: '1 minute' },
  { ms: 2 * MIN, label: '2 minutes' },
  { ms: 5 * MIN, label: '5 minutes' },
];

export interface LockTimes {
  everydayMs: number;
  importantMs: number;
}

export const DEFAULT_LOCK_TIMES: LockTimes = { everydayMs: EVERYDAY_LOCK_MS, importantMs: IMPORTANT_LOCK_MS };

const KEY = 'vault-lock-times';

function pick(choices: readonly LockChoice[], value: unknown, fallback: number): number {
  return choices.some((c) => c.ms === value) ? (value as number) : fallback;
}

/** Turns whatever was saved into valid times (defaults for anything unknown). */
export function parseLockTimes(raw: string | null | undefined): LockTimes {
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') data = parsed as Record<string, unknown>;
  } catch {
    /* unreadable: use the defaults */
  }
  return {
    everydayMs: pick(EVERYDAY_CHOICES, data.everydayMs, DEFAULT_LOCK_TIMES.everydayMs),
    importantMs: pick(IMPORTANT_CHOICES, data.importantMs, DEFAULT_LOCK_TIMES.importantMs),
  };
}

export function savedLockTimes(): LockTimes {
  try {
    return parseLockTimes(localStorage.getItem(KEY));
  } catch {
    return { ...DEFAULT_LOCK_TIMES };
  }
}

export function saveLockTimes(times: LockTimes): LockTimes {
  const clean = parseLockTimes(JSON.stringify(times));
  try {
    localStorage.setItem(KEY, JSON.stringify(clean));
  } catch {
    /* private browsing: the times just won't be remembered */
  }
  return clean;
}

/** Important also locks this long after opening, however busy he is: 3 minutes, or 3× his idle time if longer. */
export function importantHardLimitMs(importantMs: number): number {
  return Math.max(IMPORTANT_MAX_OPEN_MS, importantMs * 3);
}

export function choiceLabel(choices: readonly LockChoice[], ms: number): string {
  return choices.find((c) => c.ms === ms)?.label ?? `${Math.round(ms / 1000)} seconds`;
}
