import { describe, expect, it } from 'vitest';
import { allCategories, kindInfo, parseDefs, pickableKinds, starterFields, type Kind } from '../src/model';
import { VaultSession } from '../src/session';
import { MemoryStore, VAULT_KEY } from '../src/storage/local-store';
import { downloadVaultToDevice, markUnsent, syncOnce } from '../src/sync/engine';
import { mergeDefs } from '../src/sync/merge';
import { FAST, MASTER, TEST_LIMITS, fields } from './helpers';
import { FakeDrive } from './sync/fake-drive';

// Fake data only (security rule 7).
const boat = { name: 'Boat registration', login: false, starter: [{ label: 'Hull number', type: 'text' as const }, { label: 'Renewal', type: 'date' as const }] };

async function fresh() {
  const store = new MemoryStore();
  const s = await VaultSession.create(MASTER, store, FAST);
  return { store, s };
}

describe('his own categories', () => {
  it('adds, renames and removes a category; renaming moves items over', async () => {
    const { store, s } = await fresh();
    const cat = await s.addCategory('  Travel   rewards ');
    expect(cat.name).toBe('Travel rewards');
    expect(allCategories()).toContain('Travel rewards');
    const e = await s.add(fields({ name: 'Airline miles', category: 'Travel rewards' }));
    const other = await s.add(fields({ name: 'Bank', category: 'Money', tier: 'important' }));
    await s.renameCategory(cat.id, 'Travel');
    expect(s.get(e.id)!.category).toBe('Travel');
    expect(s.get(other.id)!.category).toBe('Money');
    await s.removeCategory(cat.id);
    expect(allCategories()).not.toContain('Travel');
    expect(s.get(e.id)!.category).toBe('Travel'); // items keep the name
    s.lock();
    const again = await VaultSession.open(MASTER, store, undefined, FAST);
    expect(again.listDefs('category')).toEqual([]);
    expect(again.get(e.id)!.category).toBe('Travel');
  });

  it('refuses empty and duplicate names, including the starting ones (capitals ignored)', async () => {
    const { s } = await fresh();
    await s.addCategory('Kids');
    await expect(s.addCategory('kids')).rejects.toThrow(/already/);
    await expect(s.addCategory('money')).rejects.toThrow(/already/);
    await expect(s.addCategory('   ')).rejects.toThrow(/name/);
  });

  it('is kept inside the locked vault, never readable in the saved file', async () => {
    const { store, s } = await fresh();
    await s.addCategory('Secret Hobby Club');
    expect(await store.get(VAULT_KEY)).not.toContain('Secret Hobby Club');
  });
});

describe('his own item types', () => {
  it('makes an item type that "+ Add" offers, with its own starting boxes', async () => {
    const { store, s } = await fresh();
    const def = await s.addKind(boat);
    expect(pickableKinds().map((k) => k.name)).toContain('Boat registration');
    expect(starterFields(def.id as Kind).map((f) => [f.label, f.type])).toEqual([['Hull number', 'text'], ['Renewal', 'date']]);
    const item = await s.add({ ...fields({ name: 'Sailboat', website: '', username: '', password: '' }), kind: def.id as Kind, fields: starterFields(def.id as Kind).map((f) => ({ ...f, value: f.label === 'Hull number' ? 'FAKE-HULL-1' : '' })) });
    s.lock();
    expect(kindInfo(def.id as Kind).name).toBe('Custom item'); // forgotten while locked
    const again = await VaultSession.open(MASTER, store, undefined, FAST);
    expect(again.get(item.id)!.kind).toBe(def.id);
    expect(kindInfo(def.id as Kind).name).toBe('Boat registration');
    expect(again.list('hull').map((e) => e.name)).toEqual(['Sailboat']);
  });

  it('can be changed or removed; items already made keep their boxes and type name', async () => {
    const { s } = await fresh();
    const def = await s.addKind(boat);
    const item = await s.add({ ...fields({ name: 'Sailboat' }), kind: def.id as Kind, fields: starterFields(def.id as Kind) });
    await s.updateKind(def.id, { name: 'Boat papers', login: true, starter: [{ label: 'Registration', type: 'hidden' }, { label: '  ', type: 'text' }] });
    expect(kindInfo(def.id as Kind)).toMatchObject({ name: 'Boat papers', login: true });
    expect(starterFields(def.id as Kind).map((f) => f.label)).toEqual(['Registration']);
    expect(s.get(item.id)!.fields.map((f) => f.label)).toEqual(['Hull number', 'Renewal']);
    await s.removeKind(def.id);
    expect(pickableKinds().map((k) => k.name)).not.toContain('Boat papers');
    expect(kindInfo(s.get(item.id)!.kind).name).toBe('Boat papers');
  });

  it('an item type made on a device that has not synced yet shows as "Custom item"', () => {
    expect(kindInfo('c-0000-unknown-type' as Kind)).toMatchObject({ name: 'Custom item', login: false, starter: [] });
  });

  it('reads saved definitions defensively', () => {
    const defs = parseDefs([
      { id: 'c-abcdef12', type: 'kind', name: 'Ok', starter: [{ label: 'A', type: 'weird' }, 5], updatedAt: 1 },
      { id: 'bad id!', type: 'category', name: 'Nope', updatedAt: 1 },
      { id: 'cat-123456', type: 'category', name: '', updatedAt: 1 },
      { id: 'cat-abcdef', type: 'other', name: 'Nope', updatedAt: 1 },
      'junk',
    ]);
    expect(defs).toEqual([{ id: 'c-abcdef12', type: 'kind', name: 'Ok', login: false, starter: [{ label: 'A', type: 'text' }], updatedAt: 1 }]);
    expect(parseDefs(undefined)).toEqual([]);
  });
});

describe('syncing categories and item types', () => {
  const OPTS = { limits: TEST_LIMITS, now: () => Date.UTC(2026, 10, 29) };
  const dev = (store: MemoryStore) => VaultSession.open(MASTER, store, undefined, { ...FAST, onSaved: (t) => markUnsent(store, t) });
  const sync = (s: VaultSession, d: FakeDrive, st: MemoryStore) => s.exclusive(() => syncOnce(s, d, st, OPTS));

  it('ones made on each device end up on both; removals and renames sync too', async () => {
    const drive = new FakeDrive();
    const macStore = new MemoryStore();
    (await VaultSession.create(MASTER, macStore, FAST)).lock();
    const mac = await dev(macStore);
    await sync(mac, drive, macStore);
    const phoneStore = new MemoryStore();
    await downloadVaultToDevice(drive, phoneStore, VAULT_KEY, TEST_LIMITS);
    const phone = await dev(phoneStore);

    const cat = await mac.addCategory('Garden');
    const kind = await phone.addKind(boat);
    await phone.add({ ...fields({ name: 'Sailboat' }), kind: kind.id as Kind, fields: starterFields(kind.id as Kind) });
    await sync(mac, drive, macStore);
    await sync(phone, drive, phoneStore);
    await sync(mac, drive, macStore);
    expect(mac.listDefs('category').map((d) => d.name)).toEqual(['Garden']);
    expect(phone.listDefs('category').map((d) => d.name)).toEqual(['Garden']);
    expect(mac.listDefs('kind').map((d) => d.name)).toEqual(['Boat registration']);
    expect(mac.list().map((e) => e.name)).toEqual(['Sailboat']);

    await phone.renameCategory(cat.id, 'Garden and yard');
    await mac.removeKind(kind.id);
    await sync(phone, drive, phoneStore);
    await sync(mac, drive, macStore);
    await sync(phone, drive, phoneStore);
    expect(mac.listDefs('category').map((d) => d.name)).toEqual(['Garden and yard']);
    expect(phone.listDefs('kind')).toEqual([]);
    // The item made with the removed type is still there on both.
    expect(phone.list().map((e) => e.name)).toEqual(['Sailboat']);
  });

  it('merging is the same on both sides, and a removal at the same moment wins', () => {
    const a = { id: 'cat-aaaaaa', type: 'category' as const, name: 'A', updatedAt: 5 };
    const gone = { ...a, name: '', deleted: true as const };
    const b = { id: 'cat-bbbbbb', type: 'category' as const, name: 'B', updatedAt: 3 };
    const one = mergeDefs([a, b], [gone]);
    const two = mergeDefs([gone], [a, b]);
    expect(one.merged).toEqual(two.merged);
    expect(one.merged.find((d) => d.id === a.id)!.deleted).toBe(true);
    expect(one.localChanged && one.remoteChanged).toBe(true);
    expect(mergeDefs([a], [a])).toMatchObject({ localChanged: false, remoteChanged: false });
  });
});

describe('his saved login IDs', () => {
  const OPTS = { limits: TEST_LIMITS, now: () => Date.UTC(2026, 11, 1) };
  const dev = (store: MemoryStore) => VaultSession.open(MASTER, store, undefined, { ...FAST, onSaved: (t) => markUnsent(store, t) });
  const sync = (s: VaultSession, d: FakeDrive, st: MemoryStore) => s.exclusive(() => syncOnce(s, d, st, OPTS));

  it('adds, edits and removes login IDs; items that use one keep it', async () => {
    const { store, s } = await fresh();
    const a = await s.addLoginId('  pat.kowalski@example.com ');
    expect(a.name).toBe('pat.kowalski@example.com');
    await s.addLoginId('patk77');
    expect(s.listDefs('login').map((d) => d.name)).toEqual(['pat.kowalski@example.com', 'patk77']);
    const e = await s.add(fields({ name: 'Streaming', username: 'pat.kowalski@example.com' }));
    await s.editLoginId(a.id, 'pat.k@example.net');
    expect(s.get(e.id)!.username).toBe('pat.kowalski@example.com');
    await s.removeLoginId(a.id);
    expect(s.listDefs('login').map((d) => d.name)).toEqual(['patk77']);
    // They don't show up as categories or item types.
    expect(s.listDefs('category')).toEqual([]);
    expect(allCategories()).not.toContain('patk77');
    s.lock();
    const again = await VaultSession.open(MASTER, store, undefined, FAST);
    expect(again.listDefs('login').map((d) => d.name)).toEqual(['patk77']);
  });

  it('refuses empty and duplicate IDs (capitals ignored) and allows a long email', async () => {
    const { s } = await fresh();
    await s.addLoginId('Pat.K@example.com');
    await expect(s.addLoginId('pat.k@EXAMPLE.com')).rejects.toThrow(/already saved/);
    await expect(s.addLoginId('   ')).rejects.toThrow(/username or email/);
    const long = `${'a'.repeat(80)}@example.com`;
    expect((await s.addLoginId(long)).name).toBe(long);
  });

  it('is kept inside the locked vault, never readable in the saved file', async () => {
    const { store, s } = await fresh();
    await s.addLoginId('hidden.handle.fake@example.org');
    expect(await store.get(VAULT_KEY)).not.toContain('hidden.handle.fake');
  });

  it('reads back from a saved file and drops broken ones', () => {
    const defs = parseDefs([
      { id: 'lid-123456', type: 'login', name: 'pat@example.com', updatedAt: 1 },
      { id: 'lid-abcdef', type: 'login', name: '', updatedAt: 1 },
      { id: 'lid-gone00', type: 'login', name: '', updatedAt: 2, deleted: true },
    ]);
    expect(defs.map((d) => [d.id, d.type, d.name, d.deleted ?? false])).toEqual([
      ['lid-123456', 'login', 'pat@example.com', false],
      ['lid-gone00', 'login', '', true],
    ]);
  });

  it('syncs between two devices, including removals, without losing one', async () => {
    const drive = new FakeDrive();
    const macStore = new MemoryStore();
    (await VaultSession.create(MASTER, macStore, FAST)).lock();
    const mac = await dev(macStore);
    await sync(mac, drive, macStore);
    const phoneStore = new MemoryStore();
    await downloadVaultToDevice(drive, phoneStore, VAULT_KEY, TEST_LIMITS);
    const phone = await dev(phoneStore);

    const work = await mac.addLoginId('pat@work.example.com');
    await phone.addLoginId('patk77');
    await sync(mac, drive, macStore);
    await sync(phone, drive, phoneStore);
    await sync(mac, drive, macStore);
    expect(mac.listDefs('login').map((d) => d.name)).toEqual(['pat@work.example.com', 'patk77']);
    expect(phone.listDefs('login').map((d) => d.name)).toEqual(['pat@work.example.com', 'patk77']);

    await phone.removeLoginId(work.id);
    await sync(phone, drive, phoneStore);
    await sync(mac, drive, macStore);
    expect(mac.listDefs('login').map((d) => d.name)).toEqual(['patk77']);
  });
});
