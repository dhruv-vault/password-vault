import { describe, expect, it } from 'vitest';
import { type Entry, isArchived, parseSection, searchEntries } from '../src/model';
import { VaultSession } from '../src/session';
import { MemoryStore, VAULT_KEY } from '../src/storage/local-store';
import { mergeEntries } from '../src/sync/merge';
import { FAST, MASTER, fields } from './helpers';

const entry = (id: string, name: string, over: Partial<Entry> = {}): Entry => ({
  id, kind: 'login', fields: [], attachments: [], notes: [], name, website: '', username: 'pat.k', password: 'Fake-Pass-1',
  category: 'Other', tier: 'everyday', createdAt: 1, updatedAt: 10, ...over,
});

describe('archive: reading and searching', () => {
  it('keeps the archive time when reading a saved section, and ignores junk values', () => {
    const list = parseSection({
      v: 1,
      entries: [
        { id: 'a', name: 'Old Bank', archivedAt: 500, updatedAt: 500 },
        { id: 'b', name: 'Shop', archivedAt: 'yes', updatedAt: 5 },
        { id: 'c', name: 'Forum', archivedAt: -3, updatedAt: 5 },
        { id: 'd', name: 'Gone', archivedAt: 500, updatedAt: 600, deleted: true },
      ],
    }, 'everyday');
    expect(list.map((e) => isArchived(e))).toEqual([true, false, false, false]);
    expect(list[0].archivedAt).toBe(500);
    expect(list[3].archivedAt).toBeUndefined();
  });

  it('leaves archived items out of the main list and search, and lists only them when asked', () => {
    const list = [entry('1', 'Streamflix'), entry('2', 'Old Streamflix', { archivedAt: 9 }), entry('3', 'Prairie Bank')];
    expect(searchEntries(list, '').map((e) => e.id)).toEqual(['3', '1']);
    expect(searchEntries(list, 'streamflix').map((e) => e.id)).toEqual(['1']);
    expect(searchEntries(list, '', true).map((e) => e.id)).toEqual(['2']);
    expect(searchEntries(list, 'bank', true)).toEqual([]);
  });
});

describe('archive: archiving and bringing back', () => {
  it('archives and unarchives, saves it locked, and keeps every detail', async () => {
    let t = 1_000_000;
    const store = new MemoryStore();
    const s = await VaultSession.create(MASTER, store, { ...FAST, now: () => (t += 1000) });
    const a = await s.add(fields());
    await s.addNote(a.id, 'Cancelled the plan in March');
    const archived = await s.setArchived(a.id, true);
    expect(isArchived(archived)).toBe(true);
    expect(archived.updatedAt).toBeGreaterThan(a.updatedAt);
    expect(s.list('')).toEqual([]);
    expect(s.list('', true).map((e) => e.id)).toEqual([a.id]);

    // Nothing readable in the saved file; still archived after locking and opening again.
    const saved = JSON.stringify(await store.get(VAULT_KEY));
    expect(saved).not.toContain('Streamflix');
    expect(saved).not.toContain('archivedAt');
    s.lock();
    const again = await VaultSession.open(MASTER, store, undefined, FAST);
    const back = again.get(a.id)!;
    expect(isArchived(back)).toBe(true);
    expect(back.password).toBe('Fake-Stream-Pass-111');
    expect(back.notes).toHaveLength(1);

    const restored = await again.setArchived(a.id, false);
    expect(isArchived(restored)).toBe(false);
    expect(restored.archivedAt).toBeUndefined();
    expect(again.list('stream').map((e) => e.id)).toEqual([a.id]);
  });

  it('editing an archived item keeps it archived', async () => {
    let t = 1_000_000;
    const s = await VaultSession.create(MASTER, new MemoryStore(), { ...FAST, now: () => (t += 1000) });
    const a = await s.add(fields());
    await s.setArchived(a.id, true);
    const edited = await s.update(a.id, fields({ username: 'pat.new@example.com' }));
    expect(isArchived(edited)).toBe(true);
    expect(s.list('')).toEqual([]);
  });

  it('archiving twice changes nothing the second time', async () => {
    let t = 1_000_000;
    const s = await VaultSession.create(MASTER, new MemoryStore(), { ...FAST, now: () => (t += 1000) });
    const a = await s.add(fields());
    const first = await s.setArchived(a.id, true);
    const second = await s.setArchived(a.id, true);
    expect(second.updatedAt).toBe(first.updatedAt);
  });

  it('archived Important items need Important open', async () => {
    let t = 1_000_000;
    const s = await VaultSession.create(MASTER, new MemoryStore(), { ...FAST, now: () => (t += 1000) });
    const a = await s.add(fields({ name: 'Prairie Bank', tier: 'important' }));
    await s.setArchived(a.id, true);
    expect(s.list('', true).map((e) => e.name)).toEqual(['Prairie Bank']);
    s.lockTier('important');
    expect(s.list('', true)).toEqual([]);
  });
});

describe('archive: syncing between devices', () => {
  it('the newer change wins: archive on one device beats an older edit on another', () => {
    const mac = entry('1', 'Streamflix', { archivedAt: 20, updatedAt: 20 });
    const phone = entry('1', 'Streamflix', { username: 'older.edit', updatedAt: 15 });
    const r = mergeEntries([mac], [phone]);
    expect(isArchived(r.merged[0])).toBe(true);
    expect(r.remoteChanged).toBe(true);
    expect(r.localChanged).toBe(false);
  });

  it('unarchiving later on another device brings it back', () => {
    const mac = entry('1', 'Streamflix', { archivedAt: 20, updatedAt: 20 });
    const phone = entry('1', 'Streamflix', { updatedAt: 30 });
    const r = mergeEntries([mac], [phone]);
    expect(isArchived(r.merged[0])).toBe(false);
    expect(r.localChanged).toBe(true);
  });

  it('a copy that differs only in archive state at the same moment is still settled the same way on both sides', () => {
    const a = entry('1', 'Streamflix', { archivedAt: 20, updatedAt: 20 });
    const b = entry('1', 'Streamflix', { updatedAt: 20 });
    expect(mergeEntries([a], [b]).merged[0]).toEqual(mergeEntries([b], [a]).merged[0]);
  });
});
