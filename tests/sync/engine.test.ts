import { describe, expect, it } from 'vitest';
import { serializeVault } from '../../src/crypto/vault-file';
import { VaultSession } from '../../src/session';
import { MemoryStore, VAULT_KEY } from '../../src/storage/local-store';
import {
  DifferentVaultError,
  downloadVaultToDevice,
  loadSyncState,
  markUnsent,
  replaceWithDriveVault,
  syncOnce,
} from '../../src/sync/engine';
import { ATTACHMENT_STATE_KEY, keepLockedFile } from '../../src/storage/attachments';
import { BIOMETRIC_KEY } from '../../src/crypto/biometric';
import { FAST, MASTER, TEST_LIMITS, fields } from '../helpers';
import { FakeDrive } from './fake-drive';

const OPTS = { limits: TEST_LIMITS, now: () => Date.UTC(2026, 10, 28) };

/** A device: its own storage and session that records unsent changes like the real app. */
async function device(store: MemoryStore, tiers?: ('everyday' | 'important')[]) {
  return VaultSession.open(MASTER, store, tiers, { ...FAST, onSaved: (t) => markUnsent(store, t) });
}

async function twoDevices() {
  const drive = new FakeDrive();
  const macStore = new MemoryStore();
  const created = await VaultSession.create(MASTER, macStore, FAST);
  created.lock();
  const mac = await device(macStore);
  expect(await syncOnce(mac, drive, macStore, OPTS)).toBe('created');

  const phoneStore = new MemoryStore();
  expect(await downloadVaultToDevice(drive, phoneStore, VAULT_KEY, TEST_LIMITS)).toBe(true);
  const phone = await device(phoneStore);
  return { drive, mac, macStore, phone, phoneStore };
}

const sync = (s: VaultSession, d: FakeDrive, st: MemoryStore) => s.exclusive(() => syncOnce(s, d, st, OPTS));
const names = (s: VaultSession) => s.list().map((e) => e.name);

describe('sync between two devices', () => {
  it('first sync uploads the vault; Drive only ever holds the locked box', async () => {
    const { drive, mac, macStore } = await twoDevices();
    await mac.add(fields({ name: 'Streamflix' }));
    await sync(mac, drive, macStore);
    const content = drive.vault()!.content;
    expect(content).not.toContain('Streamflix');
    expect(content).not.toContain('Fake-Stream-Pass-111');
    expect(content).not.toContain(MASTER);
  });

  it('a second device can download the vault and open it with the same password', async () => {
    const { phone } = await twoDevices();
    expect(phone.list()).toEqual([]);
    expect(phone.isUnlocked('everyday')).toBe(true);
  });

  it('changes on each device end up on both, without losing anything', async () => {
    const { drive, mac, macStore, phone, phoneStore } = await twoDevices();
    await mac.add(fields({ name: 'Mac entry' }));
    await phone.add(fields({ name: 'Phone entry' }));
    expect(await sync(mac, drive, macStore)).toBe('pushed');
    expect(await sync(phone, drive, phoneStore)).toBe('merged');
    expect(await sync(mac, drive, macStore)).toBe('pulled');
    expect(names(mac)).toEqual(['Mac entry', 'Phone entry']);
    expect(names(phone)).toEqual(['Mac entry', 'Phone entry']);
    expect(await sync(phone, drive, phoneStore)).toBe('up-to-date');
  });

  it('a deletion on one device removes the entry on the other', async () => {
    const { drive, mac, macStore, phone, phoneStore } = await twoDevices();
    const a = await mac.add(fields({ name: 'Old forum' }));
    await sync(mac, drive, macStore);
    await sync(phone, drive, phoneStore);
    expect(names(phone)).toEqual(['Old forum']);
    await phone.remove(a.id);
    await sync(phone, drive, phoneStore);
    await sync(mac, drive, macStore);
    expect(names(mac)).toEqual([]);
  });

  it('when both edit the same entry, the later edit wins on both', async () => {
    let t = Date.now() + 60_000;
    const { drive, mac, macStore, phone, phoneStore } = await twoDevices();
    const a = await mac.add(fields({ name: 'Bank' }));
    await sync(mac, drive, macStore);
    await sync(phone, drive, phoneStore);
    const macS = await VaultSession.open(MASTER, macStore, undefined, { ...FAST, now: () => (t += 10), onSaved: (x) => markUnsent(macStore, x) });
    const phoneS = await VaultSession.open(MASTER, phoneStore, undefined, { ...FAST, now: () => (t += 10), onSaved: (x) => markUnsent(phoneStore, x) });
    void mac; void phone;
    await macS.update(a.id, fields({ name: 'Bank', username: 'older' }));
    await phoneS.update(a.id, fields({ name: 'Bank', username: 'newer' }));
    await sync(macS, drive, macStore);
    await sync(phoneS, drive, phoneStore);
    await sync(macS, drive, macStore);
    expect(macS.get(a.id)?.username).toBe('newer');
    expect(phoneS.get(a.id)?.username).toBe('newer');
  });

  it('offline: changes are remembered and sent once back online', async () => {
    const { drive, mac, macStore, phone, phoneStore } = await twoDevices();
    drive.offline = true;
    await mac.add(fields({ name: 'Added offline' }));
    await expect(sync(mac, drive, macStore)).rejects.toThrow();
    expect((await loadSyncState(macStore)).unsent.everyday).toBe(true);
    // App restarted while still offline: change is still saved locally.
    mac.lock();
    const macAgain = await device(macStore);
    drive.offline = false;
    expect(await sync(macAgain, drive, macStore)).toBe('pushed');
    await sync(phone, drive, phoneStore);
    expect(names(phone)).toEqual(['Added offline']);
  });

  it('if Drive changes while we are merging, it starts over and loses nothing', async () => {
    const { drive, mac, macStore, phone, phoneStore } = await twoDevices();
    await phone.add(fields({ name: 'Phone entry' }));
    await mac.add(fields({ name: 'Mac entry' }));
    // Phone uploads in the middle of the Mac's sync.
    let phoneUploaded = false;
    const origGetMeta = drive.getMeta.bind(drive);
    let metaCalls = 0;
    drive.getMeta = async (id: string) => {
      metaCalls++;
      if (metaCalls === 2 && !phoneUploaded) {
        phoneUploaded = true;
        await sync(phone, drive, phoneStore);
      }
      return origGetMeta(id);
    };
    await sync(mac, drive, macStore);
    drive.getMeta = origGetMeta;
    await sync(phone, drive, phoneStore);
    expect(names(mac)).toEqual(['Mac entry', 'Phone entry']);
    expect(names(phone)).toEqual(['Mac entry', 'Phone entry']);
  });

  it('an edit made while a sync is running is not overwritten', async () => {
    const { drive, mac, macStore } = await twoDevices();
    const syncing = sync(mac, drive, macStore);
    const adding = mac.add(fields({ name: 'During sync' }));
    await Promise.all([syncing, adding]);
    await sync(mac, drive, macStore);
    expect(names(mac)).toEqual(['During sync']);
    const fresh = await device(macStore);
    expect(names(fresh)).toEqual(['During sync']);
  });

  it('refuses to combine with a different vault in Drive', async () => {
    const { drive } = await twoDevices();
    const otherStore = new MemoryStore();
    const other = await VaultSession.create(MASTER, otherStore, FAST);
    await expect(sync(other, drive, otherStore)).rejects.toBeInstanceOf(DifferentVaultError);
  });

  it('rejects a tampered Drive copy and leaves the local vault alone', async () => {
    const { drive, mac, macStore } = await twoDevices();
    await mac.add(fields({ name: 'Keep me' }));
    await sync(mac, drive, macStore);
    const json = JSON.parse(drive.vault()!.content);
    json.sections.everyday.data = json.sections.everyday.data.replace(/^./, (c: string) => (c === 'A' ? 'B' : 'A'));
    drive.overwrite(JSON.stringify(json));
    await expect(sync(mac, drive, macStore)).rejects.toThrow();
    expect(names(mac)).toEqual(['Keep me']);
  });
});

describe('Important section while it is locked', () => {
  it('never replaces a locked section from Drive unchecked; merges once unlocked', async () => {
    const { drive, mac, macStore, phoneStore } = await twoDevices();
    await mac.add(fields({ name: 'Bank', tier: 'important' }));
    await sync(mac, drive, macStore);
    const phone = await device(phoneStore, ['everyday']);
    await sync(phone, drive, phoneStore);
    expect((await loadSyncState(phoneStore)).behind.important).toBe(true);
    await phone.unlockTier(MASTER, 'important');
    await sync(phone, drive, phoneStore); // Drive unchanged, but the locked section is behind: must still merge
    expect(names(phone)).toEqual(['Bank']);
    expect((await loadSyncState(phoneStore)).behind.important).toBe(false);
  });

  it('a garbage Important section in Drive cannot wipe out the good one here', async () => {
    const { drive, mac, macStore, phoneStore } = await twoDevices();
    await mac.add(fields({ name: 'Bank', tier: 'important' }));
    await sync(mac, drive, macStore);
    const phone = await device(phoneStore, ['everyday']);
    await sync(phone, drive, phoneStore);
    await phone.unlockTier(MASTER, 'important');
    await sync(phone, drive, phoneStore);
    phone.lockTier('important');
    // Drive copy's Important section is replaced with junk.
    const json = JSON.parse(drive.vault()!.content);
    json.sections.important.data = btoa('x'.repeat(64));
    drive.overwrite(JSON.stringify(json));
    await sync(phone, drive, phoneStore); // locked: must not adopt
    await phone.unlockTier(MASTER, 'important');
    await expect(sync(phone, drive, phoneStore)).rejects.toThrow(); // refuses to merge junk
    expect(names(phone)).toEqual(['Bank']);
    const reopened = await device(phoneStore);
    await reopened.unlockTier(MASTER, 'important');
    expect(names(reopened)).toEqual(['Bank']);
  });

  it('an old Drive revision (rolled back) does not undo newer changes here', async () => {
    const { drive, mac, macStore } = await twoDevices();
    const a = await mac.add(fields({ name: 'Forum' }));
    await sync(mac, drive, macStore);
    const old = drive.vault()!.content;
    await mac.update(a.id, fields({ name: 'Forum', username: 'newer' }));
    const b = await mac.add(fields({ name: 'Shop' }));
    await mac.remove(b.id);
    await sync(mac, drive, macStore);
    drive.overwrite(old);
    await sync(mac, drive, macStore);
    expect(mac.get(a.id)?.username).toBe('newer');
    expect(names(mac)).toEqual(['Forum']);
  });

  it('refuses a Drive copy whose Argon2 settings were changed', async () => {
    const { drive, mac, macStore } = await twoDevices();
    const json = JSON.parse(drive.vault()!.content);
    json.kdf.iterations += 1;
    drive.overwrite(JSON.stringify(json));
    await expect(sync(mac, drive, macStore)).rejects.toBeInstanceOf(DifferentVaultError);
  });

  it('keeps unsent Important changes here until it is unlocked again, then merges', async () => {
    const { drive, mac, macStore, phone, phoneStore } = await twoDevices();
    await phone.add(fields({ name: 'Phone bank', tier: 'important' }));
    await mac.add(fields({ name: 'Mac bank', tier: 'important' }));
    await sync(mac, drive, macStore);
    // Phone locks Important before it got to sync.
    phone.lockTier('important');
    await sync(phone, drive, phoneStore);
    expect((await loadSyncState(phoneStore)).unsent.important).toBe(true);
    await phone.unlockTier(MASTER, 'important');
    await sync(phone, drive, phoneStore);
    expect(names(phone)).toEqual(['Mac bank', 'Phone bank']);
    await sync(mac, drive, macStore);
    expect(names(mac)).toEqual(['Mac bank', 'Phone bank']);
  });
});

describe('monthly backups', () => {
  it('keeps one dated backup per month and only the newest 12', async () => {
    const drive = new FakeDrive();
    const store = new MemoryStore();
    const s = await VaultSession.create(MASTER, store, { ...FAST, onSaved: (t) => markUnsent(store, t) });
    for (let m = 0; m < 15; m++) {
      await s.add(fields({ name: `month ${m}` }));
      await s.exclusive(() => syncOnce(s, drive, store, { limits: TEST_LIMITS, now: () => Date.UTC(2025, m, 15) }));
      await s.exclusive(() => syncOnce(s, drive, store, { limits: TEST_LIMITS, now: () => Date.UTC(2025, m, 20) }));
    }
    const backups = drive.backupNames();
    expect(backups).toHaveLength(12);
    expect(backups[0]).toBe('Vault backup 2025-04.pwvault');
    expect(backups[11]).toBe('Vault backup 2026-03.pwvault');
  });

  it('backups are locked copies too', async () => {
    const { drive } = await twoDevices();
    for (const f of drive.files.values()) expect(f.content).not.toContain(MASTER);
  });
});

describe('local file stays valid', () => {
  it('after syncing, the saved local vault still opens on its own', async () => {
    const { drive, mac, macStore, phone, phoneStore } = await twoDevices();
    await phone.add(fields({ name: 'From phone' }));
    await sync(phone, drive, phoneStore);
    await sync(mac, drive, macStore);
    const reopened = await device(macStore);
    expect(names(reopened)).toEqual(['From phone']);
    expect(macStore.data.get(VAULT_KEY)).toBe(serializeVault(mac.vaultFile));
  });

  it('a master password changed on one device reaches the other, and no entry is lost', async () => {
    const { drive, mac, macStore, phone, phoneStore } = await twoDevices();
    const NEW = 'Barn-Pickup-Maple-Harbor-42';
    await phone.add(fields({ name: 'Phone entry' }));
    await mac.add(fields({ name: 'Mac entry' }));
    await mac.setNewMasterPassword(MASTER, NEW);
    await sync(mac, drive, macStore);
    await sync(phone, drive, phoneStore);
    await sync(mac, drive, macStore);
    expect(names(mac)).toEqual(['Mac entry', 'Phone entry']);
    expect(names(phone)).toEqual(['Mac entry', 'Phone entry']);
    // The phone now uses the new password too; the old one no longer opens it.
    phone.lock();
    await expect(VaultSession.open(MASTER, phoneStore, undefined, FAST)).rejects.toThrow();
    const reopened = await VaultSession.open(NEW, phoneStore, undefined, FAST);
    expect(reopened.list()).toHaveLength(2);
    // And Drive's copy opens with it.
    const fresh = new MemoryStore();
    await downloadVaultToDevice(drive, fresh, VAULT_KEY, TEST_LIMITS);
    expect((await VaultSession.open(NEW, fresh, undefined, FAST)).list()).toHaveLength(2);
  });

  it('a password change reaches a device whose Important section is locked, without mixing anything up', async () => {
    const { drive, mac, macStore, phone, phoneStore } = await twoDevices();
    const NEW = 'Barn-Pickup-Maple-Harbor-42';
    await mac.add(fields({ name: 'Mac bank', tier: 'important' }));
    await phone.add(fields({ name: 'Phone bank', tier: 'important' }));
    phone.lockTier('important');
    await mac.setNewMasterPassword(MASTER, NEW);
    await sync(mac, drive, macStore);
    await sync(phone, drive, phoneStore);
    await phone.unlockTier(NEW, 'important');
    await sync(phone, drive, phoneStore);
    await sync(mac, drive, macStore);
    expect(names(phone)).toEqual(['Mac bank', 'Phone bank']);
    expect(names(mac)).toEqual(['Mac bank', 'Phone bank']);
  });

  it('recovery questions set up on one device work on the other', async () => {
    const { drive, mac, macStore, phone, phoneStore } = await twoDevices();
    const Q = Array.from({ length: 10 }, (_, i) => `Fake question ${i + 1}?`);
    const A = Array.from({ length: 10 }, (_, i) => `fake answer ${i + 1}`);
    await mac.setRecovery(MASTER, Q, A);
    await sync(mac, drive, macStore);
    await sync(phone, drive, phoneStore);
    expect(phone.recoveryQuestions).toEqual(Q);
    phone.lock();
    await expect(VaultSession.openWithAnswers(A, phoneStore, FAST)).resolves.toBeDefined();
  });

  it('if both devices change the password, the later change wins and nothing is lost', async () => {
    const { drive, mac, macStore, phone, phoneStore } = await twoDevices();
    await mac.add(fields({ name: 'Mac entry' }));
    await phone.add(fields({ name: 'Phone entry' }));
    await mac.setNewMasterPassword(MASTER, 'Mac-New-Fake-Pass-1');
    await new Promise((r) => setTimeout(r, 5));
    await phone.setNewMasterPassword(MASTER, 'Phone-New-Fake-Pass-2');
    await sync(mac, drive, macStore);
    await sync(phone, drive, phoneStore);
    await sync(mac, drive, macStore);
    expect(names(mac)).toEqual(['Mac entry', 'Phone entry']);
    expect(names(phone)).toEqual(['Mac entry', 'Phone entry']);
    mac.lock();
    await expect(VaultSession.open('Phone-New-Fake-Pass-2', macStore, undefined, FAST)).resolves.toBeDefined();
  });
});


describe('a device that made its own vault before Drive was connected', () => {
  async function setup() {
    const { drive, mac, macStore } = await twoDevices();
    await mac.add(fields({ name: 'From the Mac' }));
    await sync(mac, drive, macStore);
    // The phone started its own vault, with its own password, entry and document.
    const phoneStore = new MemoryStore();
    const own = await VaultSession.create('a different phone password', phoneStore, FAST);
    await own.add(fields({ name: 'Only on the phone' }));
    own.lock();
    await keepLockedFile(phoneStore, 'doc1', 'locked-bytes', true);
    await phoneStore.set(BIOMETRIC_KEY, '{"credentialId":"x"}');
    return { drive, phoneStore };
  }

  it('can swap it for the vault in Drive, which then opens with that master password', async () => {
    const { drive, phoneStore } = await setup();
    expect(await replaceWithDriveVault(drive, phoneStore, VAULT_KEY, TEST_LIMITS)).toBe(true);
    const phone = await device(phoneStore);
    expect(names(phone)).toEqual(['From the Mac']);
    await expect(VaultSession.open('a different phone password', phoneStore, undefined, FAST)).rejects.toThrow();
    // The old vault's leftovers are gone, and syncing just works now.
    expect(await phoneStore.get('att:doc1')).toBeNull();
    expect(await phoneStore.get(ATTACHMENT_STATE_KEY)).toBeNull();
    expect(await phoneStore.get(BIOMETRIC_KEY)).toBeNull();
    expect((await loadSyncState(phoneStore)).fileId).toBe(drive.vault()!.id);
    await phone.add(fields({ name: 'Added on the phone' }));
    await expect(sync(phone, drive, phoneStore)).resolves.toBeDefined();
  });

  it('changes nothing when Drive has no vault', async () => {
    const drive = new FakeDrive();
    const store = new MemoryStore();
    const own = await VaultSession.create(MASTER, store, FAST);
    await own.add(fields({ name: 'Mine' }));
    own.lock();
    const before = await store.get(VAULT_KEY);
    expect(await replaceWithDriveVault(drive, store, VAULT_KEY, TEST_LIMITS)).toBe(false);
    expect(await store.get(VAULT_KEY)).toBe(before);
  });

  it('refuses a broken Drive copy and keeps the vault on this device', async () => {
    const { drive, phoneStore } = await setup();
    drive.overwrite('{"not":"a vault"}');
    const before = await phoneStore.get(VAULT_KEY);
    await expect(replaceWithDriveVault(drive, phoneStore, VAULT_KEY, TEST_LIMITS)).rejects.toThrow();
    expect(await phoneStore.get(VAULT_KEY)).toBe(before);
    expect(await phoneStore.get('att:doc1')).toBe('locked-bytes');
    expect(await phoneStore.get(BIOMETRIC_KEY)).not.toBeNull();
  });
});
