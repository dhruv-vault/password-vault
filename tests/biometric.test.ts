import { describe, expect, it } from 'vitest';
import {
  BiometricOutdatedError,
  newPrfSalt,
  openEverydayKey,
  parseBiometricRecord,
  sealEverydayKey,
} from '../src/crypto/biometric';
import { randomBytes } from '../src/crypto/aead';
import { bytesToBase64 } from '../src/crypto/encoding';
import { TamperedVaultError, WrongPasswordError } from '../src/crypto/errors';
import { VaultSession } from '../src/session';
import { MemoryStore } from '../src/storage/local-store';
import { FAST, MASTER, fields } from './helpers';

// A stand-in for what a real passkey's PRF hands back after Face ID (fake, random).
const fakePrf = () => randomBytes(32);
const cred = randomBytes(16);
const file = { vaultId: randomBytes(16), lockVersion: 3 };

async function everydayKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

async function sameKey(a: CryptoKey, b: CryptoKey): Promise<boolean> {
  const iv = new Uint8Array(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, a, new TextEncoder().encode('check'));
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, b, ct);
  return new TextDecoder().decode(pt) === 'check';
}

describe('Face ID / Touch ID sealing', () => {
  it('seals and opens the Everyday key with the same passkey output', async () => {
    const prf = fakePrf();
    const key = await everydayKey();
    const record = await sealEverydayKey(prf, key, file, cred, newPrfSalt());
    const opened = await openEverydayKey(prf, record, file);
    expect(await sameKey(key, opened)).toBe(true);
    expect(opened.extractable).toBe(false);
  });

  it('keeps no readable key in the saved record', async () => {
    const key = await everydayKey();
    const raw = bytesToBase64(new Uint8Array(await crypto.subtle.exportKey('raw', key)));
    const record = await sealEverydayKey(fakePrf(), key, file, cred, newPrfSalt());
    expect(JSON.stringify(record)).not.toContain(raw);
  });

  it('refuses a different passkey output', async () => {
    const record = await sealEverydayKey(fakePrf(), await everydayKey(), file, cred, newPrfSalt());
    await expect(openEverydayKey(fakePrf(), record, file)).rejects.toBeInstanceOf(TamperedVaultError);
  });

  it('switches itself off after the master password or questions change', async () => {
    const prf = fakePrf();
    const record = await sealEverydayKey(prf, await everydayKey(), file, cred, newPrfSalt());
    await expect(openEverydayKey(prf, record, { ...file, lockVersion: 4 })).rejects.toBeInstanceOf(BiometricOutdatedError);
    await expect(openEverydayKey(prf, record, { ...file, vaultId: randomBytes(16) })).rejects.toBeInstanceOf(BiometricOutdatedError);
  });

  it('rejects a tampered record', async () => {
    const prf = fakePrf();
    const record = await sealEverydayKey(prf, await everydayKey(), file, cred, newPrfSalt());
    const other = bytesToBase64(randomBytes(16));
    await expect(openEverydayKey(prf, { ...record, credentialId: other }, file)).rejects.toBeInstanceOf(TamperedVaultError);
    const data = record.data.startsWith('A') ? 'B' + record.data.slice(1) : 'A' + record.data.slice(1);
    await expect(openEverydayKey(prf, { ...record, data }, file)).rejects.toBeInstanceOf(TamperedVaultError);
    // Faking the lock number to match a newer vault doesn't help: it's part of the seal.
    await expect(openEverydayKey(prf, { ...record, lockVersion: 4 }, { ...file, lockVersion: 4 })).rejects.toBeInstanceOf(TamperedVaultError);
  });

  it('refuses too little passkey output', async () => {
    await expect(sealEverydayKey(randomBytes(16), await everydayKey(), file, cred, newPrfSalt())).rejects.toThrow();
  });

  it('treats a damaged or odd saved record as "not set up"', async () => {
    const record = await sealEverydayKey(fakePrf(), await everydayKey(), file, cred, newPrfSalt());
    expect(parseBiometricRecord(JSON.stringify(record))).toEqual(record);
    expect(parseBiometricRecord(null)).toBeNull();
    expect(parseBiometricRecord('not json')).toBeNull();
    expect(parseBiometricRecord(JSON.stringify({ ...record, v: 2 }))).toBeNull();
    expect(parseBiometricRecord(JSON.stringify({ ...record, iv: '' }))).toBeNull();
    expect(parseBiometricRecord(JSON.stringify({ ...record, data: '%%%' }))).toBeNull();
  });
});

describe('opening with Face ID / Touch ID', () => {
  it('opens Everyday only; Important still needs the master password', async () => {
    const store = new MemoryStore();
    const s = await VaultSession.create(MASTER, store, FAST);
    await s.add(fields());
    await s.add(fields({ name: 'Prairie Bank', tier: 'important', password: 'Fake-Bank-Pass-999' }));

    const { key, file: lock } = await s.everydayKeyForBiometric(MASTER);
    const prf = fakePrf();
    const record = await sealEverydayKey(prf, key, lock, cred, newPrfSalt());

    const saved = (await VaultSession.savedFile(store, FAST.limits))!;
    const opened = await VaultSession.openWithEverydayKey(await openEverydayKey(prf, record, saved), saved, store, FAST);
    expect(opened.isUnlocked('everyday')).toBe(true);
    expect(opened.isUnlocked('important')).toBe(false);
    expect(opened.list().map((e) => e.name)).toEqual(['Streamflix']);

    await opened.unlockTier(MASTER, 'important');
    expect(opened.list().map((e) => e.name)).toEqual(['Prairie Bank', 'Streamflix']);
  });

  it('asks for the right master password before switching it on', async () => {
    const s = await VaultSession.create(MASTER, new MemoryStore(), FAST);
    await expect(s.everydayKeyForBiometric('wrong one')).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('stops working once the master password changes', async () => {
    const store = new MemoryStore();
    const s = await VaultSession.create(MASTER, store, FAST);
    const { key, file: lock } = await s.everydayKeyForBiometric(MASTER);
    const prf = fakePrf();
    const record = await sealEverydayKey(prf, key, lock, cred, newPrfSalt());
    await s.setNewMasterPassword(MASTER, 'Barn-Pickup-Maple-Fence-42');
    const saved = (await VaultSession.savedFile(store, FAST.limits))!;
    await expect(openEverydayKey(prf, record, saved)).rejects.toBeInstanceOf(BiometricOutdatedError);
  });
});
