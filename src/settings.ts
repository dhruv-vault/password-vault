// App-wide settings. Defaults follow the recommendations in CLAUDE.md §6.

export const APP_NAME = 'Vault';

/** Everyday auto-lock after no use. */
export const EVERYDAY_LOCK_MS = 5 * 60_000;

/** Important entries re-lock after this long (Phase 5). */
export const IMPORTANT_LOCK_MS = 60_000;

/** Important entries lock this long after unlocking, however busy he is. */
export const IMPORTANT_MAX_OPEN_MS = 3 * 60_000;

/** Clipboard wipe delay. */
export const CLIPBOARD_CLEAR_MS = 30_000;

/** Minimum master password length accepted at setup. */
export const MIN_MASTER_LENGTH = 12;
