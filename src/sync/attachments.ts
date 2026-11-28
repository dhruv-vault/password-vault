// Keeping documents in step with Google Drive. Runs after the vault itself has
// synced, so the vault's list of documents is already up to date.
//
//  1. Documents deleted here are removed from Drive.
//  2. Documents added here are copied to Drive (already locked).
//  3. Documents listed in an open section but missing here are fetched.
//  4. Documents deleted on another device are removed here.
//
// Drive only ever holds locked files named "Vault document (locked)"; the real
// names and the keys stay inside the locked vault.

import { TIERS } from '../crypto/vault-file';
import type { VaultSession } from '../session';
import {
  dropLockedFile,
  keepLockedFile,
  loadAttachmentState,
  markRemoved,
  markUploaded,
  readLockedFile,
} from '../storage/attachments';
import type { VaultStore } from '../storage/local-store';
import type { DriveApi } from './drive';

export interface AttachmentSyncResult {
  uploaded: number;
  downloaded: number;
  removed: number;
}

export async function syncAttachments(session: VaultSession, drive: DriveApi, store: VaultStore): Promise<AttachmentSyncResult> {
  const result: AttachmentSyncResult = { uploaded: 0, downloaded: 0, removed: 0 };
  const state = await loadAttachmentState(store);

  // What the open sections say should exist, and what was deleted.
  const live = new Set<string>();
  const dead = new Set<string>();
  const allOpen = TIERS.every((t) => session.isUnlocked(t));
  for (const tier of TIERS) {
    if (!session.isUnlocked(tier)) continue;
    for (const e of session.rawEntries(tier) ?? []) {
      for (const a of e.attachments) (e.deleted || a.deleted ? dead : live).add(a.id);
    }
  }

  const needsDrive = state.remove.length > 0 || state.upload.length > 0 || [...live].some((id) => !state.local.includes(id));
  if (!needsDrive && ![...dead].some((id) => state.local.includes(id)) && !allOpen) return result;

  const remote = needsDrive ? await drive.listAttachments() : [];

  for (const attId of state.remove) {
    for (const f of remote.filter((r) => r.attId === attId)) {
      await drive.deleteFile(f.id);
      result.removed++;
    }
    await markRemoved(store, attId);
  }
  const remaining = remote.filter((r) => !state.remove.includes(r.attId));

  for (const attId of state.upload) {
    const text = await readLockedFile(store, attId);
    if (text !== null && !remaining.some((r) => r.attId === attId)) {
      const created = await drive.createAttachment(attId, text);
      remaining.push({ id: created.id, attId });
      result.uploaded++;
    }
    await markUploaded(store, attId);
  }

  for (const attId of live) {
    if (state.local.includes(attId) || (await readLockedFile(store, attId)) !== null) continue;
    const f = remaining.find((r) => r.attId === attId);
    if (!f) continue; // not in Drive yet (the other device hasn't synced): try again later
    await keepLockedFile(store, attId, await drive.download(f.id), false);
    result.downloaded++;
  }

  // Deleted on another device (that device removes it from Drive), or left over
  // from an item that no longer exists (only judged when both sections are open).
  const after = await loadAttachmentState(store);
  for (const attId of after.local) {
    if (dead.has(attId) || (allOpen && !live.has(attId))) await dropLockedFile(store, attId, false);
  }
  return result;
}
