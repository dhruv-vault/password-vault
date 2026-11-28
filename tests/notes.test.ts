import { describe, expect, it } from 'vitest';
import { type Entry, type Note, liveNotes, parseSection, searchEntries } from '../src/model';
import { VaultSession } from '../src/session';
import { MemoryStore, VAULT_KEY } from '../src/storage/local-store';
import { mergeEntries } from '../src/sync/merge';
import { FAST, MASTER, fields } from './helpers';

const note = (id: string, createdAt: number, updatedAt = createdAt, over: Partial<Note> = {}): Note => ({ id, text: `note ${id}`, createdAt, updatedAt, ...over });
const entry = (updatedAt: number, notes: Note[], over: Partial<Entry> = {}): Entry => ({
  id: 'e1', kind: 'login', fields: [], attachments: [], name: 'Prairie Bank', website: '', username: 'pat.k', password: 'Fake-Bank-1', notes,
  category: '', tier: 'everyday', createdAt: 1, updatedAt, ...over,
});

describe('dated notes: reading saved files', () => {
  it('turns an old single block of notes into one dated note, the same way on every device', () => {
    const [a] = parseSection({ v: 1, entries: [{ id: 'x', name: 'Bank', notes: 'joint account', updatedAt: 500 }] }, 'everyday');
    expect(a.notes).toEqual([{ id: 'n-legacy', text: 'joint account', createdAt: 500, updatedAt: 500 }]);
    const [b] = parseSection({ v: 1, entries: [{ id: 'x', name: 'Bank', notes: '   ', updatedAt: 500 }] }, 'everyday');
    expect(b.notes).toEqual([]);
  });

  it('reads note lists defensively (drops junk, duplicates, and wipes deleted notes)', () => {
    const [a] = parseSection({
      v: 1,
      entries: [{ id: 'x', name: 'Bank', updatedAt: 9, notes: [note('1', 2), note('1', 3), null, { id: '', text: 'no id' }, { id: '2', text: 'secret', deleted: true, createdAt: 4, updatedAt: 5 }] }],
    }, 'everyday');
    expect(a.notes.map((n) => n.id)).toEqual(['1', '2']);
    expect(a.notes[1]).toEqual({ id: '2', text: '', createdAt: 4, updatedAt: 5, deleted: true });
  });

  it('search looks in notes, but not deleted ones; newest note is shown first', () => {
    const e = entry(9, [note('1', 2, 2, { text: 'branch on Main St' }), note('2', 5, 5, { text: 'old pin', deleted: true }), note('3', 7)]);
    expect(searchEntries([e], 'main st')).toHaveLength(1);
    expect(searchEntries([e], 'old pin')).toHaveLength(0);
    expect(liveNotes(e).map((n) => n.id)).toEqual(['3', '1']);
  });
});

describe('dated notes: adding, editing, deleting', () => {
  it('each note gets its own time; editing keeps the original time; deleting hides it', async () => {
    let t = 1_000_000;
    const store = new MemoryStore();
    const s = await VaultSession.create(MASTER, store, { ...FAST, now: () => (t += 1000) });
    const a = await s.add(fields());
    const one = await s.addNote(a.id, 'Called the bank about the card');
    const two = await s.addNote(a.id, 'New card arrives Friday');
    expect(two.notes).toHaveLength(2);
    expect(two.notes[1].createdAt).toBeGreaterThan(two.notes[0].createdAt);
    expect(two.updatedAt).toBeGreaterThan(one.updatedAt);

    const first = two.notes[0];
    const edited = await s.editNote(a.id, first.id, 'Called the bank: card cancelled');
    const ed = edited.notes.find((n) => n.id === first.id)!;
    expect(ed.text).toBe('Called the bank: card cancelled');
    expect(ed.createdAt).toBe(first.createdAt);
    expect(ed.updatedAt).toBeGreaterThan(first.createdAt);

    const after = await s.deleteNote(a.id, two.notes[1].id);
    expect(liveNotes(after).map((n) => n.text)).toEqual(['Called the bank: card cancelled']);
    expect(after.notes.find((n) => n.deleted)?.text).toBe('');

    // Saved encrypted and still there after locking and opening again.
    const raw = (await store.get(VAULT_KEY))!;
    expect(raw).not.toContain('card cancelled');
    const again = await VaultSession.open(MASTER, store, undefined, FAST);
    expect(liveNotes(again.get(a.id)!).map((n) => n.text)).toEqual(['Called the bank: card cancelled']);
  });

  it('refuses an empty note and notes on entries that are gone', async () => {
    const s = await VaultSession.create(MASTER, new MemoryStore(), FAST);
    const a = await s.add(fields());
    await expect(s.addNote(a.id, '   \n ')).rejects.toThrow(/empty/);
    await s.remove(a.id);
    await expect(s.addNote(a.id, 'hello')).rejects.toThrow(/no longer exists/);
  });

  it('editing the entry itself keeps its notes, and moving it to Important takes them along', async () => {
    const s = await VaultSession.create(MASTER, new MemoryStore(), FAST);
    const a = await s.add(fields());
    await s.addNote(a.id, 'keep me');
    const b = await s.update(a.id, fields({ username: 'someone-else' }));
    expect(liveNotes(b).map((n) => n.text)).toEqual(['keep me']);
    const moved = await s.update(a.id, fields({ tier: 'important' }));
    expect(liveNotes(moved).map((n) => n.text)).toEqual(['keep me']);
  });
});

describe('dated notes: merging two devices', () => {
  it('a note added on each device: both are kept, on both sides', () => {
    const base = note('base', 1);
    const mac = entry(10, [base, note('mac', 10)]);
    const phone = entry(12, [base, note('phone', 12)]);
    const r1 = mergeEntries([mac], [phone]);
    const r2 = mergeEntries([phone], [mac]);
    expect(r1.merged[0].notes.map((n) => n.id)).toEqual(['base', 'mac', 'phone']);
    expect(r2.merged).toEqual(r1.merged);
    expect(r1.localChanged).toBe(true);
    expect(r1.remoteChanged).toBe(true);
  });

  it('the same note edited on one side and deleted on the other: the later change wins', () => {
    const edit = entry(20, [note('n', 1, 20, { text: 'edited' })]);
    const del = entry(15, [note('n', 1, 15, { text: '', deleted: true })]);
    expect(mergeEntries([edit], [del]).merged[0].notes[0].text).toBe('edited');
    const laterDel = entry(25, [note('n', 1, 25, { text: '', deleted: true })]);
    expect(mergeEntries([edit], [laterDel]).merged[0].notes[0].deleted).toBe(true);
  });

  it('a deleted entry stays deleted (its notes go with it)', () => {
    const live = entry(5, [note('n', 5)]);
    const gone = entry(9, [], { deleted: true, name: '', username: '', password: '' });
    expect(mergeEntries([live], [gone]).merged[0].deleted).toBe(true);
  });

  it('nothing changes when both sides already match', () => {
    const e = entry(5, [note('a', 2), note('b', 3)]);
    const r = mergeEntries([e], [{ ...e, notes: [...e.notes].reverse() }]);
    expect(r.localChanged).toBe(false);
    expect(r.remoteChanged).toBe(false);
  });
});
