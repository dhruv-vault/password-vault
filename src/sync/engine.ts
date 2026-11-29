// Keeping this device's locked box and the Google Drive copy in step.
//
// One sync round:
//  1. Look at the Drive copy. If there is none, upload ours.
//  2. If Drive hasn't changed since our last sync and we have nothing new, stop.
//  3. Download it, check it's the same vault, and merge entry by entry for every
//     section we have open. A section we can't open right now (locked Important)
//     is never replaced from Drive unchecked: both copies are kept and merged
//     the next time it's unlocked.
//  4. Save the result here and, if Drive is missing anything, upload it. If
//     Drive changed again while we worked, start over (a few times at most).
//  5. Once a month, keep a dated backup copy in Drive and prune old ones.
//
// The state saved here (file id, last revision, unsent-changes flags) holds no secrets.

import type { Tier, VaultFile } from '../crypto/vault-file';
import { TIERS, compareLocks, parseVault, serializeVault } from '../crypto/vault-file';
import { KDF_LIMITS } from '../crypto/kdf';
import type { KdfLimits } from '../crypto/vault-file';
import type { VaultSession } from '../session';
import type { VaultStore } from '../storage/local-store';
import { ATTACHMENT_STATE_KEY, loadAttachmentState } from '../storage/attachments';
import { BIOMETRIC_KEY } from '../crypto/biometric';
import { BACKUP_PREFIX, type DriveApi, type DriveFileMeta } from './drive';
import { mergeDefs, mergeEntries } from './merge';

export const SYNC_STATE_KEY = 'sync-state';
export const BACKUPS_TO_KEEP = 12;
const MAX_ROUNDS = 4;

export interface SyncState {
  fileId: string | null;
  /** Drive revision we last saw and were fully in step with. */
  lastRevision: string | null;
  /** Sections changed here and not yet sent to Drive. */
  unsent: Record<Tier, boolean>;
  /** Sections that were locked during a sync, so Drive may hold changes we haven't merged yet. */
  behind: Record<Tier, boolean>;
  lastSyncedAt: number | null;
}

export function emptySyncState(): SyncState {
  return {
    fileId: null,
    lastRevision: null,
    unsent: { everyday: false, important: false },
    behind: { everyday: false, important: false },
    lastSyncedAt: null,
  };
}

export async function loadSyncState(store: VaultStore): Promise<SyncState> {
  const raw = await store.get(SYNC_STATE_KEY);
  if (!raw) return emptySyncState();
  try {
    const s = JSON.parse(raw) as Partial<SyncState>;
    return {
      fileId: typeof s.fileId === 'string' ? s.fileId : null,
      lastRevision: typeof s.lastRevision === 'string' ? s.lastRevision : null,
      unsent: { everyday: !!s.unsent?.everyday, important: !!s.unsent?.important },
      behind: { everyday: !!s.behind?.everyday, important: !!s.behind?.important },
      lastSyncedAt: typeof s.lastSyncedAt === 'number' ? s.lastSyncedAt : null,
    };
  } catch {
    return emptySyncState();
  }
}

export async function saveSyncState(store: VaultStore, state: SyncState): Promise<void> {
  await store.set(SYNC_STATE_KEY, JSON.stringify(state));
}

/** Call after every local save so the change is remembered even if we're offline. */
export async function markUnsent(store: VaultStore, tiers: Tier[]): Promise<void> {
  const state = await loadSyncState(store);
  for (const t of tiers) state.unsent[t] = true;
  await saveSyncState(store, state);
}

export class DifferentVaultError extends Error {
  constructor() {
    super(
      'The vault in your Google Drive is a different one from the vault on this device, so they can’t be combined. Nothing was changed. To use the Drive one here, lock the app and tap “Use the vault in Google Drive instead”.',
    );
    this.name = 'DifferentVaultError';
  }
}

export type SyncOutcome = 'created' | 'up-to-date' | 'pulled' | 'pushed' | 'merged';

export interface SyncOptions {
  now?: () => number;
  limits?: KdfLimits;
  keepBackups?: number;
}

function monthLabel(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function backupName(t: number): string {
  return `${BACKUP_PREFIX}${monthLabel(t)}.pwvault`;
}

async function monthlyBackup(drive: DriveApi, fileId: string, now: number, keep: number): Promise<void> {
  const backups = await drive.listBackups();
  const name = backupName(now);
  if (!backups.some((b) => b.name === name)) {
    backups.push(await drive.copyAsBackup(fileId, name));
  }
  const sorted = backups
    .filter((b) => b.name.startsWith(BACKUP_PREFIX))
    .sort((a, b) => (a.name < b.name ? 1 : a.name > b.name ? -1 : 0));
  for (const old of sorted.slice(keep)) await drive.deleteFile(old.id);
}

export async function syncOnce(
  session: VaultSession,
  drive: DriveApi,
  store: VaultStore,
  options: SyncOptions = {},
): Promise<SyncOutcome> {
  const now = options.now ?? Date.now;
  const limits = options.limits ?? KDF_LIMITS;
  const state = await loadSyncState(store);

  for (let round = 0; round < MAX_ROUNDS; round++) {
    let meta: DriveFileMeta | null = state.fileId ? await drive.getMeta(state.fileId) : null;
    if (!meta) meta = await drive.findVault();

    if (!meta) {
      const created = await drive.createVault(serializeVault(session.vaultFile));
      Object.assign(state, {
        fileId: created.id,
        lastRevision: created.headRevisionId,
        unsent: { everyday: false, important: false },
        behind: { everyday: false, important: false },
        lastSyncedAt: now(),
      });
      await saveSyncState(store, state);
      await monthlyBackup(drive, created.id, now(), options.keepBackups ?? BACKUPS_TO_KEEP);
      return 'created';
    }

    const anyWork = TIERS.some((t) => state.unsent[t] || (state.behind[t] && session.isUnlocked(t)));
    if (meta.id === state.fileId && meta.headRevisionId === state.lastRevision && !anyWork) {
      state.lastSyncedAt = now();
      await saveSyncState(store, state);
      return 'up-to-date';
    }

    const remote: VaultFile = parseVault(await drive.download(meta.id), limits);
    if (!session.isSameVault(remote)) throw new DifferentVaultError();

    // The lock (master password, recovery questions) may have been changed on
    // another device. The newer lock wins; the tier keys inside never change, so
    // entries need no re-sealing. Same version but different contents means one
    // copy was tampered with.
    const lockOrder = compareLocks(session.vaultFile, remote);
    if (Number.isNaN(lockOrder)) throw new DifferentVaultError();
    let pulled = false;
    let needUpload = lockOrder > 0;
    if (lockOrder < 0) {
      await session.adoptLock(remote);
      pulled = true;
    }
    const stillUnsent: Record<Tier, boolean> = { ...state.unsent };
    const behind: Record<Tier, boolean> = { ...state.behind };
    const uploadSections: Partial<Record<Tier, VaultFile>> = {};

    for (const tier of TIERS) {
      if (session.isUnlocked(tier)) {
        const other = await session.readOtherSection(remote, tier);
        const { merged, localChanged, remoteChanged } = mergeEntries(session.rawEntries(tier)!, other.entries);
        // His categories and item types live in Everyday and merge the same way.
        const defs = tier === 'everyday' ? mergeDefs(session.rawDefs(), other.defs) : null;
        if (localChanged || defs?.localChanged) {
          await session.replaceTier(tier, merged, defs?.merged);
          pulled = true;
        }
        if (remoteChanged || defs?.remoteChanged) needUpload = true;
        stillUnsent[tier] = false;
        behind[tier] = false;
      } else {
        // Locked here: we can't open Drive's copy to check it, so we never replace
        // ours with it. Keep ours here, leave Drive's version of this section in
        // Drive, and merge entry by entry the next time it's unlocked.
        uploadSections[tier] = remote;
        behind[tier] = true;
      }
    }

    let newRevision = meta.headRevisionId;
    if (needUpload) {
      // Make sure nobody changed Drive while we were merging.
      const check = await drive.getMeta(meta.id);
      if (!check || check.headRevisionId !== meta.headRevisionId) continue; // start over
      let toSend = session.vaultFile;
      for (const tier of TIERS) {
        const from = uploadSections[tier];
        if (from) toSend = { ...toSend, sections: { ...toSend.sections, [tier]: from.sections[tier] } };
      }
      const updated = await drive.updateVault(meta.id, serializeVault(toSend));
      newRevision = updated.headRevisionId;
    }

    Object.assign(state, {
      fileId: meta.id,
      lastRevision: newRevision,
      unsent: stillUnsent,
      behind,
      lastSyncedAt: now(),
    });
    await saveSyncState(store, state);
    await monthlyBackup(drive, meta.id, now(), options.keepBackups ?? BACKUPS_TO_KEEP);
    return needUpload && pulled ? 'merged' : needUpload ? 'pushed' : pulled ? 'pulled' : 'up-to-date';
  }
  throw new Error('Google Drive kept changing while syncing. Will try again shortly.');
}

/**
 * For a second device: fetch the vault from Drive and store it locally (still locked).
 * Returns false if there is no vault in Drive.
 */
export async function downloadVaultToDevice(
  drive: DriveApi,
  store: VaultStore,
  vaultKey: string,
  limits: KdfLimits = KDF_LIMITS,
): Promise<boolean> {
  const meta = await drive.findVault();
  if (!meta) return false;
  const text = await drive.download(meta.id);
  parseVault(text, limits); // refuse anything that isn't a valid vault
  await store.set(vaultKey, text);
  await saveSyncState(store, {
    fileId: meta.id,
    lastRevision: meta.headRevisionId,
    unsent: { everyday: false, important: false },
    behind: { everyday: false, important: false },
    lastSyncedAt: Date.now(),
  });
  return true;
}

/**
 * A device that started its own vault before Drive was connected: swap it for
 * the one in Drive. Drive's copy is downloaded and checked first; only then is
 * this device's vault, its locked documents, its Face ID record and its sync
 * state removed. Returns false (changing nothing) if Drive has no vault.
 */
export async function replaceWithDriveVault(
  drive: DriveApi,
  store: VaultStore,
  vaultKey: string,
  limits: KdfLimits = KDF_LIMITS,
): Promise<boolean> {
  const meta = await drive.findVault();
  if (!meta) return false;
  const text = await drive.download(meta.id);
  parseVault(text, limits); // refuse anything that isn't a valid vault, before touching ours
  const docs = await loadAttachmentState(store);
  for (const id of docs.local) await store.delete(`att:${id}`);
  await store.delete(ATTACHMENT_STATE_KEY);
  await store.delete(BIOMETRIC_KEY);
  await store.set(vaultKey, text);
  await saveSyncState(store, {
    fileId: meta.id,
    lastRevision: meta.headRevisionId,
    unsent: { everyday: false, important: false },
    behind: { everyday: false, important: false },
    lastSyncedAt: Date.now(),
  });
  return true;
}
