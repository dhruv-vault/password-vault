import { describe, expect, it } from 'vitest';
import { type Entry, KINDS, cleanFields, newField, parseSection, searchEntries, starterFields } from '../src/model';
import { VaultSession } from '../src/session';
import { MemoryStore, VAULT_KEY } from '../src/storage/local-store';
import { mergeEntries } from '../src/sync/merge';
import { FAST, MASTER, fields } from './helpers';

// Fake data only (security rule 7).
const tsa = () => ({
  ...fields({ name: 'TSA PreCheck', website: '', username: '', password: '', category: 'Other' }),
  kind: 'card' as const,
  fields: [
    { ...newField('Known Traveler Number', 'text'), value: 'KT0000FAKE' },
    { ...newField('Expires', 'date'), value: '2030-05-01' },
    { ...newField('Application link', 'link'), value: 'tsa.example/precheck' },
  ],
});

describe('item kinds and extra fields', () => {
  it('every kind has a name and its starting boxes', () => {
    expect(KINDS.map((k) => k.id)).toEqual(['login', 'card', 'license', 'apikey', 'id', 'note']);
    expect(starterFields('license').map((f) => [f.label, f.type])).toContainEqual(['License key', 'hidden']);
    expect(starterFields('login')).toEqual([]);
    const ids = starterFields('card').map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('older saved entries read back as logins with no extra boxes', () => {
    const [e] = parseSection({ v: 1, entries: [{ id: 'a', name: 'Old', password: 'Fake-1', updatedAt: 5 }] }, 'everyday');
    expect(e.kind).toBe('login');
    expect(e.fields).toEqual([]);
  });

  it('damaged extra boxes are dropped or tidied, never crash', () => {
    const [e] = parseSection(
      { v: 1, entries: [{ id: 'a', name: 'X', kind: 'spaceship', fields: [null, { id: 'f1', label: 'L', value: 'v', type: 'weird' }, { id: 'f1', label: 'dup' }, { label: 'no id' }] }] },
      'everyday',
    );
    expect(e.kind).toBe('login');
    expect(e.fields).toEqual([{ id: 'f1', label: 'L', value: 'v', type: 'text' }]);
  });

  it('blank boxes are dropped; named empty ones stay for later; a value with no name gets one', () => {
    const clean = cleanFields({ ...tsa(), fields: [newField('Number'), newField(''), { ...newField('', 'text'), value: '123' }, { ...newField('  Note  '), value: ' hi ' }] });
    expect(clean.fields.map((f) => [f.label, f.value])).toEqual([['Number', ''], ['Field', '123'], ['Note', 'hi']]);
  });

  it('saves, reopens, and stays locked in the saved file', async () => {
    const store = new MemoryStore();
    const s = await VaultSession.create(MASTER, store, FAST);
    const added = await s.add(tsa());
    expect(store.data.get(VAULT_KEY)).not.toContain('KT0000FAKE');
    const again = await VaultSession.open(MASTER, store, undefined, FAST);
    const e = again.get(added.id)!;
    expect(e.kind).toBe('card');
    expect(e.fields.map((f) => f.value)).toEqual(['KT0000FAKE', '2030-05-01', 'tsa.example/precheck']);
  });

  it('editing with the plain form keeps the kind and extra boxes', async () => {
    const s = await VaultSession.create(MASTER, new MemoryStore(), FAST);
    const added = await s.add(tsa());
    const updated = await s.update(added.id, fields({ name: 'TSA PreCheck (Pat)', website: '', username: '', password: '' }));
    expect(updated.kind).toBe('card');
    expect(updated.fields).toHaveLength(3);
  });

  it('search finds text and link boxes, but never the contents of hidden ones', () => {
    const list: Entry[] = parseSection(
      {
        v: 1,
        entries: [
          { id: '1', name: 'TSA PreCheck', kind: 'card', fields: [{ id: 'f', label: 'Known Traveler Number', value: 'KT0000FAKE', type: 'text' }] },
          { id: '2', name: 'Photo editor', kind: 'license', fields: [{ id: 'g', label: 'License key', value: 'SECRET-KEY-ZZZ', type: 'hidden' }] },
        ],
      },
      'everyday',
    );
    expect(searchEntries(list, 'kt0000').map((e) => e.id)).toEqual(['1']);
    expect(searchEntries(list, 'license key').map((e) => e.id)).toEqual(['2']);
    expect(searchEntries(list, 'secret-key')).toEqual([]);
    expect(searchEntries(list, 'software license').map((e) => e.id)).toEqual(['2']);
  });

  it('a change to an extra box syncs: the newer version wins', () => {
    const [old] = parseSection({ v: 1, entries: [{ id: '1', name: 'TSA', kind: 'card', updatedAt: 1, fields: [{ id: 'f', label: 'Number', value: 'A', type: 'text' }] }] }, 'everyday');
    const newer: Entry = { ...old, updatedAt: 2, fields: [{ ...old.fields[0], value: 'B' }] };
    const r = mergeEntries([old], [newer]);
    expect(r.merged[0].fields[0].value).toBe('B');
    expect(r.localChanged).toBe(true);
  });
});
