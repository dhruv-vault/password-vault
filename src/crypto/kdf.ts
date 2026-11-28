// Turning the master password into a key.
//
// Argon2id is deliberately slow and memory-hungry, so someone who steals the
// vault file can only try a handful of guesses per second. The settings are
// stored in the file header so they can be raised later without breaking old files.

import { argon2id } from 'hash-wasm';
import { type Bytes, utf8 } from './encoding';

export interface KdfParams {
  name: 'argon2id';
  /** Memory cost in KiB. */
  memoryKiB: number;
  /** Number of passes over the memory. */
  iterations: number;
  parallelism: number;
}

/**
 * Starting settings: 64 MiB, 3 passes. Aimed at roughly 0.5–1 s on an iPhone.
 * To be timed on his actual phone in Phase 3 and raised if it's comfortably fast.
 */
export const DEFAULT_KDF: KdfParams = {
  name: 'argon2id',
  memoryKiB: 64 * 1024,
  iterations: 3,
  parallelism: 1,
};

/**
 * Safety limits enforced when reading a file. The minimums stop a file with
 * deliberately weak settings being accepted. The maximums stop a file that would
 * freeze or crash the phone.
 */
export const KDF_LIMITS = {
  memoryKiB: { min: 19 * 1024, max: 1024 * 1024 },
  iterations: { min: 2, max: 50 },
  parallelism: { min: 1, max: 4 },
} as const;

/** Below-minimum settings. Only for fast unit tests, never for real vaults. */
export const TEST_ONLY_KDF: KdfParams = {
  name: 'argon2id',
  memoryKiB: 256,
  iterations: 1,
  parallelism: 1,
};

export const SALT_BYTES = 16;
const KEY_BYTES = 32;

/**
 * Derives the master key. It is imported straight into Web Crypto as a
 * non-extractable AES-GCM key used only to wrap and unwrap the tier keys.
 * The raw bytes are wiped as soon as the import is done.
 */
export async function deriveMasterKey(
  password: string,
  salt: Bytes,
  params: KdfParams,
): Promise<CryptoKey> {
  if (params.name !== 'argon2id') throw new TypeError('unsupported key derivation');
  const passwordBytes = utf8(password.normalize('NFC'));
  const output = await argon2id({
    password: passwordBytes,
    salt,
    iterations: params.iterations,
    memorySize: params.memoryKiB,
    parallelism: params.parallelism,
    hashLength: KEY_BYTES,
    outputType: 'binary',
  });
  const raw: Bytes = new Uint8Array(output);
  output.fill(0);
  try {
    return await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, [
      'wrapKey',
      'unwrapKey',
    ]);
  } finally {
    raw.fill(0);
    passwordBytes.fill(0);
  }
}
