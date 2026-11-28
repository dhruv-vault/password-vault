// Sealing and opening data with AES-256-GCM (the browser's built-in Web Crypto).
//
// GCM both hides the data and detects any change to it. "Associated data" is
// extra text that isn't hidden but is checked: if it doesn't match on opening,
// the open fails. We use it to tie each sealed piece to the file header and to
// its own label, so pieces can't be swapped around or the header edited.

import type { Bytes } from './encoding';
import { TamperedVaultError } from './errors';

export const IV_BYTES = 12; // 96-bit IV, fresh and random for every seal

export interface Sealed {
  iv: Bytes;
  data: Bytes;
}

export function randomBytes(length: number): Bytes {
  return crypto.getRandomValues(new Uint8Array(length));
}

export async function seal(
  key: CryptoKey,
  plaintext: Bytes,
  associatedData: Bytes,
): Promise<Sealed> {
  const iv = randomBytes(IV_BYTES);
  const data = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: associatedData }, key, plaintext),
  );
  return { iv, data };
}

export async function open(
  key: CryptoKey,
  sealed: Sealed,
  associatedData: Bytes,
): Promise<Bytes> {
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: sealed.iv, additionalData: associatedData },
        key,
        sealed.data,
      ),
    );
  } catch {
    throw new TamperedVaultError();
  }
}

/** Creates a new random tier key. Extractable only so it can be wrapped once. */
export async function generateTierKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function wrapTierKey(
  masterKey: CryptoKey,
  tierKey: CryptoKey,
  associatedData: Bytes,
): Promise<Sealed> {
  const iv = randomBytes(IV_BYTES);
  const data = new Uint8Array(
    await crypto.subtle.wrapKey('raw', tierKey, masterKey, {
      name: 'AES-GCM',
      iv,
      additionalData: associatedData,
    }),
  );
  return { iv, data };
}

/**
 * Unwraps a tier key. Normally non-extractable: it can be used but never read
 * back out. `forRelock` makes it sealable again under a new lock (changing the
 * master password, setting up recovery); such keys are only held for that step.
 */
export async function unwrapTierKey(
  masterKey: CryptoKey,
  wrapped: Sealed,
  associatedData: Bytes,
  forRelock = false,
): Promise<CryptoKey> {
  return crypto.subtle.unwrapKey(
    'raw',
    wrapped.data,
    masterKey,
    { name: 'AES-GCM', iv: wrapped.iv, additionalData: associatedData },
    { name: 'AES-GCM', length: 256 },
    forRelock,
    ['encrypt', 'decrypt'],
  );
}

/** A fresh random key whose only job is sealing other keys (the recovery key). Extractable so it can be sealed once per answer set. */
export async function generateWrappingKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['wrapKey', 'unwrapKey']);
}

export async function unwrapWrappingKey(
  withKey: CryptoKey,
  wrapped: Sealed,
  associatedData: Bytes,
): Promise<CryptoKey> {
  return crypto.subtle.unwrapKey(
    'raw',
    wrapped.data,
    withKey,
    { name: 'AES-GCM', iv: wrapped.iv, additionalData: associatedData },
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  );
}
