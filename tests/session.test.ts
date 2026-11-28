import { describe, expect, it } from 'vitest';
import { WrongAnswersError, WrongPasswordError } from '../src/crypto/errors';
import { VaultSession } from '../src/session';
import { MemoryStore, VAULT_KEY } from '../src/storage/local-store';
import { FAST, MASTER, fields } from './helpers';

describe('vault session', () => {
  it('creates a vault, saves it locked on the device, and reopens it', async () => {
    const store = new MemoryStore();
    expect(await VaultSession.exists(store)).toBe(false);
    const s = await VaultSession.create(MASTER, store, FAST);
    await s.add(fields());
    await s.add(fields({ name: 'Prairie Bank', tier: 'important', password: 'Fake-Bank-Pass-999', category: 'Money' }));
    expect(await VaultSession.exists(store)).toBe(true);

    const saved = store.data.get(VAULT_KEY)!;
    expect(saved).not.toContain('Fake-Stream-Pass-111');
    expect(saved).not.toContain('Prairie Bank');

    const again = await VaultSession.open(MASTER, store, undefined, FAST);
    expect(again.list().map((e) => e.name)).toEqual(['Prairie Bank', 'Streamflix']);
  });

  it('refuses the wrong master password', async () => {
    const store = new MemoryStore();
    await VaultSession.create(MASTER, store, FAST);
    await expect(VaultSession.open('wrong one', store, undefined, FAST)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('edits and deletes, and the changes survive reopening', async () => {
    const store = new MemoryStore();
    const s = await VaultSession.create(MASTER, store, FAST);
    const a = await s.add(fields());
    const b = await s.add(fields({ name: 'Garden Forum' }));
    await s.update(a.id, fields({ password: 'Fake-New-Pass-222' }));
    await s.remove(b.id);
    const again = await VaultSession.open(MASTER, store, undefined, FAST);
    expect(again.list()).toHaveLength(1);
    expect(again.get(a.id)?.password).toBe('Fake-New-Pass-222');
    expect(again.get(b.id)).toBeUndefined();
    // Deletion is kept as an empty marker so it can sync.
    const marker = again.rawEntries('everyday')!.find((e) => e.id === b.id)!;
    expect(marker.deleted).toBe(true);
    expect(marker.name).toBe('');
    expect(marker.password).toBe('');
  });

  it('bumps updatedAt on every change, even within the same millisecond', async () => {
    const store = new MemoryStore();
    const s = await VaultSession.create(MASTER, store, { ...FAST, now: () => 1000 });
    const a = await s.add(fields());
    const b = await s.update(a.id, fields({ website: 'x.example' }));
    expect(b.updatedAt).toBeGreaterThan(a.updatedAt);
  });

  it('moving an entry between Everyday and Important leaves a deletion marker behind', async () => {
    const store = new MemoryStore();
    const s = await VaultSession.create(MASTER, store, FAST);
    const a = await s.add(fields());
    const moved = await s.update(a.id, fields({ tier: 'important' }));
    expect(moved.tier).toBe('important');
    expect(s.list()).toHaveLength(1);
    expect(s.rawEntries('everyday')!.find((e) => e.id === a.id)?.deleted).toBe(true);
    expect(s.rawEntries('important')!.map((e) => e.id)).toContain(moved.id);
  });

  it('rejects an entry with no name', async () => {
    const s = await VaultSession.create(MASTER, new MemoryStore(), FAST);
    await expect(s.add(fields({ name: '   ' }))).rejects.toThrow(/name/);
  });

  it('can open just Everyday, and cannot change Important until it is unlocked', async () => {
    const store = new MemoryStore();
    const s = await VaultSession.create(MASTER, store, FAST);
    await s.add(fields({ name: 'Prairie Bank', tier: 'important' }));
    const partial = await VaultSession.open(MASTER, store, ['everyday'], FAST);
    expect(partial.isUnlocked('important')).toBe(false);
    expect(partial.list()).toHaveLength(0);
    await expect(partial.add(fields({ tier: 'important' }))).rejects.toThrow(/locked/);
    await partial.unlockTier(MASTER, 'important');
    expect(partial.list()).toHaveLength(1);
    partial.lockTier('important');
    expect(partial.list()).toHaveLength(0);
  });

  it('lock() forgets every entry', async () => {
    const s = await VaultSession.create(MASTER, new MemoryStore(), FAST);
    await s.add(fields());
    s.lock();
    expect(s.list()).toEqual([]);
    expect(s.isUnlocked('everyday')).toBe(false);
  });

  it('tells the app after each save which section changed', async () => {
    const saved: string[][] = [];
    const s = await VaultSession.create(MASTER, new MemoryStore(), { ...FAST, onSaved: (t) => { saved.push(t); } });
    await s.add(fields());
    expect(saved).toEqual([['everyday']]);
  });
});

describe('recovery questions and changing the master password', () => {
  const QUESTIONS = Array.from({ length: 10 }, (_, i) => `Fake question number ${i + 1}?`);
  const ANSWERS = Array.from({ length: 10 }, (_, i) => `Fake Answer ${i + 1}`);
  const NEW = 'Barn-Pickup-Maple-Harbor-42';

  async function withQuestions() {
    const store = new MemoryStore();
    const s = await VaultSession.create(MASTER, store, FAST);
    await s.add(fields());
    await s.add(fields({ name: 'Prairie Bank', tier: 'important' }));
    await s.setRecovery(MASTER, QUESTIONS, ANSWERS);
    s.lock();
    return store;
  }

  it('shows the questions before unlocking, and opens everything with 8 right answers', async () => {
    const store = await withQuestions();
    expect(await VaultSession.recoveryQuestions(store, FAST.limits)).toEqual(QUESTIONS);
    const answers = ANSWERS.map((a, i) => (i < 2 ? 'wrong' : a.toLowerCase()));
    const s = await VaultSession.openWithAnswers(answers, store, FAST);
    expect(s.isUnlocked('important')).toBe(true);
    expect(s.list().map((e) => e.name)).toEqual(['Prairie Bank', 'Streamflix']);
    expect(s.openedWithAnswers).toBe(true);
  });

  it('7 right answers are refused', async () => {
    const store = await withQuestions();
    const answers = ANSWERS.map((a, i) => (i < 3 ? 'wrong' : a));
    await expect(VaultSession.openWithAnswers(answers, store, FAST)).rejects.toBeInstanceOf(WrongAnswersError);
  });

  it('after the answers, a new master password can be set without the old one', async () => {
    const store = await withQuestions();
    const s = await VaultSession.openWithAnswers(ANSWERS, store, FAST);
    await s.setNewMasterPassword(null, NEW);
    expect(s.openedWithAnswers).toBe(false);
    await s.add(fields({ name: 'After reset' }));
    s.lock();
    await expect(VaultSession.open(MASTER, store, undefined, FAST)).rejects.toBeInstanceOf(WrongPasswordError);
    const again = await VaultSession.open(NEW, store, undefined, FAST);
    expect(again.list()).toHaveLength(3);
    // The questions still work too.
    await expect(VaultSession.openWithAnswers(ANSWERS, store, FAST)).resolves.toBeDefined();
  });

  it('changing the password normally needs the current one', async () => {
    const store = await withQuestions();
    const s = await VaultSession.open(MASTER, store, ['everyday'], FAST);
    await expect(s.setNewMasterPassword(null, NEW)).rejects.toThrow(/current master password/);
    await expect(s.setNewMasterPassword('wrong', NEW)).rejects.toBeInstanceOf(WrongPasswordError);
    await s.setNewMasterPassword(MASTER, NEW);
    expect(s.isUnlocked('everyday')).toBe(true);
    expect(s.isUnlocked('important')).toBe(false);
    await s.unlockTier(NEW, 'important');
    expect(s.list()).toHaveLength(2);
  });

  it('setting questions needs the master password and tells sync', async () => {
    const store = new MemoryStore();
    const saved: string[][] = [];
    const s = await VaultSession.create(MASTER, store, { ...FAST, onSaved: (t) => { saved.push(t); } });
    await expect(s.setRecovery('wrong', QUESTIONS, ANSWERS)).rejects.toBeInstanceOf(WrongPasswordError);
    expect(s.hasRecoveryQuestions).toBe(false);
    await s.setRecovery(MASTER, QUESTIONS, ANSWERS);
    expect(s.hasRecoveryQuestions).toBe(true);
    expect(saved).toEqual([['everyday']]);
  });

  it('locking forgets that it was opened with the answers', async () => {
    const store = await withQuestions();
    const s = await VaultSession.openWithAnswers(ANSWERS, store, FAST);
    s.lock();
    expect(s.openedWithAnswers).toBe(false);
  });
});
