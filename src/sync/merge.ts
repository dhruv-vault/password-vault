// Merging two copies of the same section entry by entry, so nothing is lost.
//
// For each entry (matched by id) the most recently changed version wins.
// Deletions are markers with their own time, so a deletion beats an older edit
// and a newer edit beats an older deletion. Entries only one side has are kept.

import type { Entry } from '../model';

function fingerprint(e: Entry): string {
  return JSON.stringify([e.updatedAt, e.deleted ? 1 : 0, e.name, e.website, e.username, e.password, e.notes, e.category]);
}

/** Picks the winner between two versions of the same entry. Same answer on every device. */
export function pickNewer(a: Entry, b: Entry): Entry {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  if (!!a.deleted !== !!b.deleted) return a.deleted ? a : b; // same moment: deletion wins
  return fingerprint(a) >= fingerprint(b) ? a : b; // identical time: stable tie-break
}

export interface MergeResult {
  merged: Entry[];
  /** True if the result differs from what this device had. */
  localChanged: boolean;
  /** True if the result differs from the Drive copy. */
  remoteChanged: boolean;
}

function sameSet(a: Entry[], b: Map<string, Entry>): boolean {
  if (a.length !== b.size) return false;
  return a.every((e) => {
    const other = b.get(e.id);
    return other !== undefined && fingerprint(other) === fingerprint(e);
  });
}

export function mergeEntries(local: readonly Entry[], remote: readonly Entry[]): MergeResult {
  const byId = new Map<string, Entry>();
  for (const e of local) byId.set(e.id, byId.has(e.id) ? pickNewer(byId.get(e.id)!, e) : e);
  const localMap = new Map(byId);
  for (const e of remote) byId.set(e.id, byId.has(e.id) ? pickNewer(byId.get(e.id)!, e) : e);
  const remoteMap = new Map<string, Entry>();
  for (const e of remote) remoteMap.set(e.id, remoteMap.has(e.id) ? pickNewer(remoteMap.get(e.id)!, e) : e);

  const merged = [...byId.values()].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  return {
    merged,
    localChanged: !sameSet(merged, localMap),
    remoteChanged: !sameSet(merged, remoteMap),
  };
}
