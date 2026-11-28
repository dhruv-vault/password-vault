// Where locked documents are kept on this device, and the to-do lists that keep
// them in step with Google Drive. Everything here is either a locked file or a
// document id: nothing readable.

import type { VaultStore } from './local-store';

export const ATTACHMENT_STATE_KEY = 'attachment-state';
const blobKey = (id: string) => `att:${id}`;

export interface AttachmentState {
  /** Locked files on this device. */
  local: string[];
  /** Added here, not yet copied to Drive. */
  upload: string[];
  /** Deleted here, still to be removed from Drive. */
  remove: string[];
}

const empty = (): AttachmentState => ({ local: [], upload: [], remove: [] });
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export async function loadAttachmentState(store: VaultStore): Promise<AttachmentState> {
  const raw = await store.get(ATTACHMENT_STATE_KEY);
  if (!raw) return empty();
  try {
    const s = JSON.parse(raw) as Partial<AttachmentState>;
    return { local: ids(s.local), upload: ids(s.upload), remove: ids(s.remove) };
  } catch {
    return empty();
  }
}

async function saveState(store: VaultStore, state: AttachmentState): Promise<void> {
  const uniq = (list: string[]) => [...new Set(list)];
  await store.set(ATTACHMENT_STATE_KEY, JSON.stringify({ local: uniq(state.local), upload: uniq(state.upload), remove: uniq(state.remove) }));
}

// One change at a time, so a sync and an edit can't overwrite each other's to-do lists.
let queue: Promise<unknown> = Promise.resolve();

function change(store: VaultStore, fn: (s: AttachmentState) => void): Promise<void> {
  const run = queue.then(async () => {
    const state = await loadAttachmentState(store);
    fn(state);
    await saveState(store, state);
  });
  queue = run.catch(() => {});
  return run;
}

export function readLockedFile(store: VaultStore, id: string): Promise<string | null> {
  return store.get(blobKey(id));
}

/** Keeps a locked file on this device. `upload` marks it to be copied to Drive. */
export async function keepLockedFile(store: VaultStore, id: string, text: string, upload: boolean): Promise<void> {
  await store.set(blobKey(id), text);
  await change(store, (s) => {
    s.local.push(id);
    if (upload) s.upload.push(id);
  });
}

/** Deletes a locked file from this device and marks it to be removed from Drive. */
export async function dropLockedFile(store: VaultStore, id: string, fromDrive = true): Promise<void> {
  await store.delete(blobKey(id));
  await change(store, (s) => {
    s.local = s.local.filter((x) => x !== id);
    s.upload = s.upload.filter((x) => x !== id);
    if (fromDrive) s.remove.push(id);
  });
}

export async function markUploaded(store: VaultStore, id: string): Promise<void> {
  await change(store, (s) => {
    s.upload = s.upload.filter((x) => x !== id);
  });
}

export async function markRemoved(store: VaultStore, id: string): Promise<void> {
  await change(store, (s) => {
    s.remove = s.remove.filter((x) => x !== id);
  });
}
