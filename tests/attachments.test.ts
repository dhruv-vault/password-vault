import { describe, expect, it } from 'vitest';
import { lockAttachment, unlockAttachment } from '../src/crypto/attachment';
import { TamperedVaultError } from '../src/crypto/errors';
import { MAX_ATTACHMENT_BYTES, liveAttachments } from '../src/model';
import { VaultSession } from '../src/session';
import { loadAttachmentState } from '../src/storage/attachments';
import { MemoryStore, VAULT_KEY } from '../src/storage/local-store';
import { syncAttachments } from '../src/sync/attachments';
import { downloadVaultToDevice, markUnsent, syncOnce } from '../src/sync/engine';
import { mergeEntries } from '../src/sync/merge';
import { FAST, MASTER, TEST_LIMITS, fields } from './helpers';
import { FakeDrive } from './sync/fake-drive';

// Fake document contents only (security rule 7).
const enc = (t: string) => new TextEncoder().encode(t) as Uint8Array<ArrayBuffer>;
const dec = (b: Uint8Array | null) => (b ? new TextDecoder().decode(b) : null);
const SCAN = enc('FAKE-PASSPORT-SCAN-0001 pretend image bytes');
const vaultId = crypto.getRandomValues(new Uint8Array(16));

describe('locking a document', () => {
  it('opens with its own key, and the locked text holds nothing readable', async () => {
    const locked = await lockAttachment(SCAN, vaultId, 'att-1');
    expect(locked.text).not.toContain('FAKE-PASSPORT');
    expect(dec(await unlockAttachment(locked.text, locked.key, vaultId, 'att-1'))).toBe(dec(SCAN));
  });

  it('every document gets a different key', async () => {
    const a = await lockAttachment(SCAN, vaultId, 'att-1');
    const b = await lockAttachment(SCAN, vaultId, 'att-1');
    expect(a.key).not.toBe(b.key);
    expect(a.text).not.toBe(b.text);
  });

  it('refuses the wrong key, a swapped id, another vault, or a damaged file', async () => {
    const locked = await lockAttachment(SCAN, vaultId, 'att-1');
    const other = await lockAttachment(SCAN, vaultId, 'att-2');
    await expect(unlockAttachment(locked.text, other.key, vaultId, 'att-1')).rejects.toBeInstanceOf(TamperedVaultError);
    await expect(unlockAttachment(locked.text, locked.key, vaultId, 'att-2')).rejects.toBeInstanceOf(TamperedVaultError);
    await expect(unlockAttachment(locked.text, locked.key, crypto.getRandomValues(new Uint8Array(16)), 'att-1')).rejects.toBeInstanceOf(TamperedVaultError);
    const r = JSON.parse(locked.text);
    r.data = (r.data[0] === 'A' ? 'B' : 'A') + r.data.slice(1);
    await expect(unlockAttachment(JSON.stringify(r), locked.key, vaultId, 'att-1')).rejects.toBeInstanceOf(TamperedVaultError);
    await expect(unlockAttachment('junk', locked.key, vaultId, 'att-1')).rejects.toBeInstanceOf(TamperedVaultError);
    await expect(unlockAttachment(locked.text, 'c2hvcnQ=', vaultId, 'att-1')).rejects.toBeInstanceOf(TamperedVaultError);
  });
});

describe('documents on an item', () => {
  async function setup() {
    const store = new MemoryStore();
    const s = await VaultSession.create(MASTER, store, FAST);
    const item = await s.add(fields({ name: 'Passport', website: '', username: '', password: '' }));
    return { store, s, item };
  }

  it('adds, opens and survives reopening; nothing readable is stored', async () => {
    const { store, s, item } = await setup();
    const updated = await s.addAttachment(item.id, { name: 'passport-scan.pdf', mime: 'application/pdf', bytes: SCAN });
    const [att] = liveAttachments(updated);
    expect(att).toMatchObject({ name: 'passport-scan.pdf', mime: 'application/pdf', size: SCAN.length });
    for (const v of store.data.values()) {
      expect(v).not.toContain('FAKE-PASSPORT');
      expect(v).not.toContain('passport-scan.pdf');
      expect(v).not.toContain(att.key);
    }
    const again = await VaultSession.open(MASTER, store, undefined, FAST);
    expect(dec(await again.openAttachment(item.id, att.id))).toBe(dec(SCAN));
    expect((await loadAttachmentState(store)).upload).toEqual([att.id]);
  });

  it('refuses a file that is too big', async () => {
    const { s, item } = await setup();
    const big = new Uint8Array(MAX_ATTACHMENT_BYTES + 1) as Uint8Array<ArrayBuffer>;
    await expect(s.addAttachment(item.id, { name: 'huge.bin', mime: '', bytes: big })).rejects.toThrow(/too big/);
  });

  it('deleting a document removes its locked file and marks it for removal from Drive', async () => {
    const { store, s, item } = await setup();
    const [att] = liveAttachments(await s.addAttachment(item.id, { name: 'a.pdf', mime: 'application/pdf', bytes: SCAN }));
    const after = await s.deleteAttachment(item.id, att.id);
    expect(liveAttachments(after)).toEqual([]);
    expect(after.attachments[0].deleted).toBe(true);
    expect(after.attachments[0].key).toBe('');
    expect(await s.hasAttachmentFile(att.id)).toBe(false);
    expect((await loadAttachmentState(store)).remove).toEqual([att.id]);
  });

  it('deleting the item removes its documents too', async () => {
    const { store, s, item } = await setup();
    const [att] = liveAttachments(await s.addAttachment(item.id, { name: 'a.pdf', mime: '', bytes: SCAN }));
    await s.remove(item.id);
    expect(await s.hasAttachmentFile(att.id)).toBe(false);
    expect((await loadAttachmentState(store)).remove).toContain(att.id);
  });

  it('moving the item to Important keeps its documents openable', async () => {
    const { s, item } = await setup();
    const [att] = liveAttachments(await s.addAttachment(item.id, { name: 'a.pdf', mime: '', bytes: SCAN }));
    const moved = await s.update(item.id, fields({ name: 'Passport', website: '', username: '', password: '', tier: 'important' }));
    expect(dec(await s.openAttachment(moved.id, att.id))).toBe(dec(SCAN));
  });

  it('documents added on two devices are both kept when merging', async () => {
    const { s, item } = await setup();
    const one = await s.addAttachment(item.id, { name: 'front.jpg', mime: 'image/jpeg', bytes: SCAN });
    const fromMac = { ...one };
    const two = await s.addAttachment(item.id, { name: 'back.jpg', mime: 'image/jpeg', bytes: SCAN });
    const fromPhone = { ...two, attachments: [two.attachments[1]], updatedAt: two.updatedAt + 5 };
    const { merged } = mergeEntries([fromMac], [fromPhone]);
    expect(liveAttachments(merged[0]).map((a) => a.name).sort()).toEqual(['back.jpg', 'front.jpg']);
  });
});

describe('documents through Google Drive', () => {
  const OPTS = { limits: TEST_LIMITS, now: () => Date.UTC(2026, 10, 28) };
  const device = (store: MemoryStore) => VaultSession.open(MASTER, store, undefined, { ...FAST, onSaved: (t) => markUnsent(store, t) });
  const fullSync = async (s: VaultSession, d: FakeDrive, st: MemoryStore) => {
    await s.exclusive(() => syncOnce(s, d, st, OPTS));
    return syncAttachments(s, d, st);
  };

  it('a document added on the Mac reaches the phone, locked all the way, and its deletion follows', async () => {
    const drive = new FakeDrive();
    const macStore = new MemoryStore();
    (await VaultSession.create(MASTER, macStore, FAST)).lock();
    const mac = await device(macStore);
    await mac.exclusive(() => syncOnce(mac, drive, macStore, OPTS));
    const phoneStore = new MemoryStore();
    await downloadVaultToDevice(drive, phoneStore, VAULT_KEY, TEST_LIMITS);
    const phone = await device(phoneStore);

    const item = await mac.add(fields({ name: 'TSA PreCheck', website: '', username: '', password: '' }));
    const [att] = liveAttachments(await mac.addAttachment(item.id, { name: 'approval-letter.pdf', mime: 'application/pdf', bytes: SCAN }));
    expect((await fullSync(mac, drive, macStore)).uploaded).toBe(1);
    const files = drive.attachmentFiles();
    expect(files).toHaveLength(1);
    expect(files[0].name).toBe('Vault document (locked).pwdoc');
    expect(files[0].content).not.toContain('FAKE-PASSPORT');
    expect(drive.vault()!.content).not.toContain('approval-letter');

    expect((await fullSync(phone, drive, phoneStore)).downloaded).toBe(1);
    expect(dec(await phone.openAttachment(item.id, att.id))).toBe(dec(SCAN));

    await phone.deleteAttachment(item.id, att.id);
    expect((await fullSync(phone, drive, phoneStore)).removed).toBe(1);
    expect(drive.attachmentFiles()).toHaveLength(0);
    await fullSync(mac, drive, macStore);
    expect(await mac.hasAttachmentFile(att.id)).toBe(false);
    expect(liveAttachments(mac.get(item.id)!)).toEqual([]);
  });

  it('a document not in Drive yet is simply tried again later', async () => {
    const drive = new FakeDrive();
    const store = new MemoryStore();
    const s = await VaultSession.create(MASTER, store, FAST);
    const item = await s.add(fields({ name: 'X' }));
    const updated = await s.addAttachment(item.id, { name: 'a.pdf', mime: '', bytes: SCAN });
    // Pretend this device lost the file and Drive never got it.
    store.data.delete(`att:${updated.attachments[0].id}`);
    store.data.delete('attachment-state');
    await expect(syncAttachments(s, drive, store)).resolves.toMatchObject({ downloaded: 0 });
    expect(await s.openAttachment(item.id, updated.attachments[0].id)).toBeNull();
  });
});
