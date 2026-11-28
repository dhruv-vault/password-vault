// Locking documents kept with an item (Web Crypto only, no home-made crypto).
//
// Each document gets its own fresh AES-256-GCM key and IV. The key is kept in the
// item's description, inside the locked Everyday or Important section, so the
// document can only be opened by someone who can open that section. The locked
// file itself is stored separately (on this device and in Drive), because
// documents are far bigger than the rest of the vault.
//
// The associated data ties the locked file to this vault and this document, so a
// locked file can't be swapped for another one.

import { type Sealed, open, seal } from './aead';
import { type Bytes, base64ToBytes, bytesToBase64, utf8 } from './encoding';
import { TamperedVaultError } from './errors';

export interface LockedAttachment {
  /** The document's own key, base64 (goes in the item's description). */
  key: string;
  /** The locked file, as text for storage. */
  text: string;
}

function aad(vaultId: Bytes, attachmentId: string): Bytes {
  return utf8(`vault-attachment|v1|id=${bytesToBase64(vaultId)}|att=${attachmentId}`);
}

async function importKey(keyB64: string): Promise<CryptoKey> {
  const raw = base64ToBytes(keyB64);
  if (raw.length !== 32) throw new TamperedVaultError();
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** Locks a document with a new key of its own. */
export async function lockAttachment(bytes: Bytes, vaultId: Bytes, attachmentId: string): Promise<LockedAttachment> {
  const rawKey = crypto.getRandomValues(new Uint8Array(32));
  const keyB64 = bytesToBase64(rawKey);
  rawKey.fill(0);
  const sealed = await seal(await importKey(keyB64), bytes, aad(vaultId, attachmentId));
  return { key: keyB64, text: JSON.stringify({ v: 1, iv: bytesToBase64(sealed.iv), data: bytesToBase64(sealed.data) }) };
}

/** Opens a locked document. Throws TamperedVaultError if the key, id or file don't match. */
export async function unlockAttachment(text: string, keyB64: string, vaultId: Bytes, attachmentId: string): Promise<Bytes> {
  let sealed: Sealed;
  try {
    const r = JSON.parse(text) as { v?: number; iv?: string; data?: string };
    if (r.v !== 1 || typeof r.iv !== 'string' || typeof r.data !== 'string') throw new Error();
    sealed = { iv: base64ToBytes(r.iv), data: base64ToBytes(r.data) };
  } catch {
    throw new TamperedVaultError();
  }
  return open(await importKey(keyB64), sealed, aad(vaultId, attachmentId));
}
