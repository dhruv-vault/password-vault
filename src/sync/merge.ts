// Merging two copies of the same section entry by entry, so nothing is lost.
//
// For each entry (matched by id) the most recently changed version wins.
// Deletions are markers with their own time, so a deletion beats an older edit
// and a newer edit beats an older deletion. Entries only one side has are kept.
//
// Notes inside an entry are merged one by one in the same way, so a note added
// on the Mac and another added on the phone are both kept. Documents attached
// to an entry are merged the same way.

import type { Attachment, Def, Entry, Note } from '../model';

function attachmentsKey(list: readonly Attachment[]): string {
  return JSON.stringify([...list].sort(byId).map((a) => [a.id, a.updatedAt, a.deleted ? 1 : 0, a.name, a.mime, a.size, a.key, a.addedAt]));
}

function pickNewerAttachment(a: Attachment, b: Attachment): Attachment {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  if (!!a.deleted !== !!b.deleted) return a.deleted ? a : b;
  return attachmentsKey([a]) >= attachmentsKey([b]) ? a : b;
}

/** Every document from both versions; where both have the same one, the newer change wins. */
export function mergeAttachments(a: readonly Attachment[], b: readonly Attachment[]): Attachment[] {
  const byAtt = new Map<string, Attachment>();
  for (const x of [...a, ...b]) byAtt.set(x.id, byAtt.has(x.id) ? pickNewerAttachment(byAtt.get(x.id)!, x) : x);
  return [...byAtt.values()].sort((x, y) => x.addedAt - y.addedAt || byId(x, y));
}

function notesKey(notes: readonly Note[]): string {
  return JSON.stringify([...notes].sort(byId).map((n) => [n.id, n.updatedAt, n.deleted ? 1 : 0, n.text, n.createdAt]));
}

function fingerprint(e: Entry): string {
  return JSON.stringify([e.updatedAt, e.deleted ? 1 : 0, e.name, e.website, e.username, e.password, notesKey(e.notes), e.category, e.kind, e.fields, attachmentsKey(e.attachments), e.archivedAt ?? 0]);
}

function byId(x: { id: string }, y: { id: string }): number {
  return x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
}

function pickNewerNote(a: Note, b: Note): Note {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  if (!!a.deleted !== !!b.deleted) return a.deleted ? a : b;
  return JSON.stringify([a.text, a.createdAt]) >= JSON.stringify([b.text, b.createdAt]) ? a : b;
}

/** Every note from both versions; where both have the same note, the newer change wins. */
export function mergeNotes(a: readonly Note[], b: readonly Note[]): Note[] {
  const byNote = new Map<string, Note>();
  for (const n of [...a, ...b]) byNote.set(n.id, byNote.has(n.id) ? pickNewerNote(byNote.get(n.id)!, n) : n);
  return [...byNote.values()].sort((x, y) => x.createdAt - y.createdAt || byId(x, y));
}

function pickWinner(a: Entry, b: Entry): Entry {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  if (!!a.deleted !== !!b.deleted) return a.deleted ? a : b; // same moment: deletion wins
  return fingerprint(a) >= fingerprint(b) ? a : b; // identical time: stable tie-break
}

/** Picks the winner between two versions of the same entry. Same answer on every device. */
export function pickNewer(a: Entry, b: Entry): Entry {
  const winner = pickWinner(a, b);
  if (winner.deleted || a.deleted || b.deleted) return winner;
  const notes = mergeNotes(a.notes, b.notes);
  const attachments = mergeAttachments(a.attachments, b.attachments);
  const sameNotes = notesKey(notes) === notesKey(winner.notes);
  const sameAtts = attachmentsKey(attachments) === attachmentsKey(winner.attachments);
  return sameNotes && sameAtts ? winner : { ...winner, notes, attachments };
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

// His own categories and item types: the same rule, one by one.

function defKey(d: Def): string {
  return JSON.stringify([d.id, d.updatedAt, d.deleted ? 1 : 0, d.type, d.name, d.login ? 1 : 0, d.starter ?? []]);
}

function pickNewerDef(a: Def, b: Def): Def {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  if (!!a.deleted !== !!b.deleted) return a.deleted ? a : b;
  return defKey(a) >= defKey(b) ? a : b;
}

export interface DefsMergeResult {
  merged: Def[];
  localChanged: boolean;
  remoteChanged: boolean;
}

/** Every category and item type from both copies; where both have the same one, the newer change wins. */
export function mergeDefs(local: readonly Def[], remote: readonly Def[]): DefsMergeResult {
  const collect = (list: readonly Def[], into = new Map<string, Def>()) => {
    for (const d of list) into.set(d.id, into.has(d.id) ? pickNewerDef(into.get(d.id)!, d) : d);
    return into;
  };
  const localMap = collect(local);
  const remoteMap = collect(remote);
  const all = collect(remote, new Map(localMap));
  const merged = [...all.values()].sort(byId);
  const key = (m: Iterable<Def>) => [...m].sort(byId).map(defKey).join('\n');
  const mk = key(merged);
  return { merged, localChanged: mk !== key(localMap.values()), remoteChanged: mk !== key(remoteMap.values()) };
}
