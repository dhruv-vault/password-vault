// Face ID / Touch ID unlock for the Everyday passwords (Should Have #2).
//
// How it works (only Web Crypto, no home-made crypto):
//   - A passkey is made on this device (WebAuthn). Its "PRF" extension gives back
//     the same 32 secret bytes every time, but only after Face ID / Touch ID, and
//     only on this device.
//   - Those bytes go through HKDF to make a key that seals the Everyday key.
//   - The sealed Everyday key is kept on this device only. It never goes to Drive.
//
// Since 2026-11-29 (his choice) the Important key can be sealed too, under its own
// HKDF key and label. It is only opened by a fresh Face ID / Touch ID when he opens
// Important; unlocking the app with Face ID opens Everyday only.
// If the master password or recovery questions change (a new lock), the sealed
// copy is refused and he's asked to switch Face ID on again.

import { type Sealed, randomBytes, unwrapTierKey, wrapTierKey } from './aead';
import { type Bytes, base64ToBytes, bytesToBase64, utf8 } from './encoding';
import { TamperedVaultError } from './errors';
import type { VaultFile } from './vault-file';

export const BIOMETRIC_KEY = 'biometric';
export const PRF_SALT_BYTES = 32;

/** What's kept on this device. Nothing here opens anything without the passkey. */
export interface BiometricRecord {
  v: 1;
  credentialId: string;
  /** Input to the passkey's PRF (not secret). */
  prfSalt: string;
  vaultId: string;
  lockVersion: number;
  iv: string;
  data: string;
  /** The Important key, sealed the same way (absent on records made before 2026-11-29). */
  impIv?: string;
  impData?: string;
}

/** The saved Face ID copy no longer matches the vault's lock (password or questions changed). */
export class BiometricOutdatedError extends Error {
  constructor() {
    super('Face ID / Touch ID was switched off because your master password or recovery questions changed. Unlock with your password, then switch it on again in Settings.');
    this.name = 'BiometricOutdatedError';
  }
}

export function newPrfSalt(): Bytes {
  return randomBytes(PRF_SALT_BYTES);
}

type SealedTier = 'everyday' | 'important';

async function sealingKey(prfOutput: Bytes, tier: SealedTier = 'everyday'): Promise<CryptoKey> {
  if (prfOutput.length < 32) throw new Error('The passkey gave back too little secret data.');
  const base = await crypto.subtle.importKey('raw', prfOutput, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: utf8('vault-biometric'), info: utf8(`${tier}-key|v1`) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  );
}

function aad(vaultId: string, credentialId: string, lockVersion: number, tier: SealedTier = 'everyday'): Bytes {
  const base = `vault-biometric|v1|id=${vaultId}|cred=${credentialId}|lock=${lockVersion}`;
  // The Everyday label is unchanged so records made before Important was added still open.
  return utf8(tier === 'everyday' ? base : `${base}|tier=important`);
}

/** Seals the Everyday key, and the Important key if given (extractable copies), under the passkey's PRF output. */
export async function sealEverydayKey(
  prfOutput: Bytes,
  everydayKey: CryptoKey,
  file: Pick<VaultFile, 'vaultId' | 'lockVersion'>,
  credentialId: Bytes,
  prfSalt: Bytes,
  importantKey?: CryptoKey,
): Promise<BiometricRecord> {
  const vaultId = bytesToBase64(file.vaultId);
  const cred = bytesToBase64(credentialId);
  const sealed = await wrapTierKey(await sealingKey(prfOutput), everydayKey, aad(vaultId, cred, file.lockVersion));
  const record: BiometricRecord = {
    v: 1,
    credentialId: cred,
    prfSalt: bytesToBase64(prfSalt),
    vaultId,
    lockVersion: file.lockVersion,
    iv: bytesToBase64(sealed.iv),
    data: bytesToBase64(sealed.data),
  };
  if (importantKey) {
    const imp = await wrapTierKey(await sealingKey(prfOutput, 'important'), importantKey, aad(vaultId, cred, file.lockVersion, 'important'));
    record.impIv = bytesToBase64(imp.iv);
    record.impData = bytesToBase64(imp.data);
  }
  return record;
}

/** Does this device's Face ID record also open Important? */
export function opensImportant(record: BiometricRecord | null): boolean {
  return !!record?.impIv && !!record.impData;
}

/** Opens the Important key (usable, never readable) after a fresh Face ID / Touch ID. */
export async function openImportantKey(
  prfOutput: Bytes,
  record: BiometricRecord,
  file: Pick<VaultFile, 'vaultId' | 'lockVersion'>,
): Promise<CryptoKey> {
  if (record.vaultId !== bytesToBase64(file.vaultId) || record.lockVersion !== file.lockVersion) {
    throw new BiometricOutdatedError();
  }
  if (!record.impIv || !record.impData) throw new Error('Face ID / Touch ID isn’t set up for Important entries on this device.');
  const sealed: Sealed = { iv: base64ToBytes(record.impIv), data: base64ToBytes(record.impData) };
  try {
    return await unwrapTierKey(await sealingKey(prfOutput, 'important'), sealed, aad(record.vaultId, record.credentialId, record.lockVersion, 'important'));
  } catch {
    throw new TamperedVaultError();
  }
}

/** Opens the Everyday key (usable, never readable). Throws BiometricOutdatedError or TamperedVaultError. */
export async function openEverydayKey(
  prfOutput: Bytes,
  record: BiometricRecord,
  file: Pick<VaultFile, 'vaultId' | 'lockVersion'>,
): Promise<CryptoKey> {
  if (record.vaultId !== bytesToBase64(file.vaultId) || record.lockVersion !== file.lockVersion) {
    throw new BiometricOutdatedError();
  }
  const sealed: Sealed = { iv: base64ToBytes(record.iv), data: base64ToBytes(record.data) };
  try {
    return await unwrapTierKey(await sealingKey(prfOutput), sealed, aad(record.vaultId, record.credentialId, record.lockVersion));
  } catch {
    throw new TamperedVaultError();
  }
}

/** Reads a saved record defensively; anything odd counts as "not set up". */
export function parseBiometricRecord(text: string | null): BiometricRecord | null {
  if (!text) return null;
  try {
    const r = JSON.parse(text) as Partial<BiometricRecord>;
    if (r.v !== 1 || typeof r.lockVersion !== 'number') return null;
    for (const k of ['credentialId', 'prfSalt', 'vaultId', 'iv', 'data'] as const) {
      if (typeof r[k] !== 'string' || !r[k]) return null;
      base64ToBytes(r[k] as string);
    }
    // Important's sealed key is optional, but must be whole if present.
    if ((r.impIv === undefined) !== (r.impData === undefined)) return null;
    for (const k of ['impIv', 'impData'] as const) {
      if (r[k] === undefined) continue;
      if (typeof r[k] !== 'string' || !r[k]) return null;
      base64ToBytes(r[k] as string);
    }
    return r as BiometricRecord;
  } catch {
    return null;
  }
}
