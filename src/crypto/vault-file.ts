// The vault file: one locked box with a small label on the outside.
//
// Outside (readable, but tamper-checked): the format name and version, the
// Argon2id settings, and the salt. Everything else is sealed:
//
//   master password ──Argon2id──▶ master key
//   master key unlocks ──▶ Everyday key  ──▶ Everyday section (entries)
//                     └──▶ Important key ──▶ Important section (entries)
//
// Each tier has its own key and its own section, so the app can keep Everyday
// open while Important stays locked and needs the master password every time.
//
// Every sealed piece carries the header plus its own label as associated data.
// Editing the header or swapping pieces between slots makes opening fail.

import {
  type Sealed,
  generateTierKey,
  open,
  randomBytes,
  seal,
  unwrapTierKey,
  wrapTierKey,
} from './aead';
import { type Bytes, base64ToBytes, bytesToBase64, fromUtf8, utf8 } from './encoding';
import { TamperedVaultError, VaultFormatError, WrongPasswordError } from './errors';
import { DEFAULT_KDF, KDF_LIMITS, type KdfParams, SALT_BYTES, deriveMasterKey } from './kdf';

export const FORMAT_NAME = 'password-vault';
export const FORMAT_VERSION = 1;

export const TIERS = ['everyday', 'important'] as const;
export type Tier = (typeof TIERS)[number];

export type KdfLimits = Record<'memoryKiB' | 'iterations' | 'parallelism', { min: number; max: number }>;

export interface VaultFile {
  format: typeof FORMAT_NAME;
  version: typeof FORMAT_VERSION;
  kdf: KdfParams;
  salt: Bytes;
  keys: Record<Tier, Sealed>;
  sections: Record<Tier, Sealed>;
}

export type TierKeys = Partial<Record<Tier, CryptoKey>>;

// ---------------------------------------------------------------------------
// Associated data: the header in a fixed, canonical form, plus a slot label.

function headerBytes(file: Pick<VaultFile, 'format' | 'version' | 'kdf' | 'salt'>): string {
  const { name, memoryKiB, iterations, parallelism } = file.kdf;
  return [
    file.format,
    `v${file.version}`,
    name,
    `m=${memoryKiB}`,
    `t=${iterations}`,
    `p=${parallelism}`,
    `salt=${bytesToBase64(file.salt)}`,
  ].join('|');
}

function aad(file: Pick<VaultFile, 'format' | 'version' | 'kdf' | 'salt'>, slot: string): Bytes {
  return utf8(`${headerBytes(file)}|${slot}`);
}

// ---------------------------------------------------------------------------
// Settings checks

function checkKdf(kdf: unknown, limits: KdfLimits): KdfParams {
  if (!kdf || typeof kdf !== 'object') throw new VaultFormatError('missing key settings');
  const k = kdf as Record<string, unknown>;
  if (k.name !== 'argon2id') throw new VaultFormatError('unknown key settings');
  for (const field of ['memoryKiB', 'iterations', 'parallelism'] as const) {
    const value = k[field];
    const { min, max } = limits[field];
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
      throw new VaultFormatError(`unsafe key setting: ${field}`);
    }
  }
  return {
    name: 'argon2id',
    memoryKiB: k.memoryKiB as number,
    iterations: k.iterations as number,
    parallelism: k.parallelism as number,
  };
}

// ---------------------------------------------------------------------------
// Creating, unlocking, reading and writing

/**
 * Makes a brand-new vault with two fresh tier keys and the given starting contents.
 * Returns the file and the unlocked keys, so the app can carry on without asking again.
 */
export async function createVault(
  password: string,
  contents: Record<Tier, unknown>,
  kdf: KdfParams = DEFAULT_KDF,
  limits: KdfLimits = KDF_LIMITS,
): Promise<{ file: VaultFile; keys: Required<TierKeys> }> {
  if (typeof password !== 'string' || password.length === 0) {
    throw new TypeError('a master password is required');
  }
  const header = {
    format: FORMAT_NAME,
    version: FORMAT_VERSION,
    kdf: checkKdf(kdf, limits),
    salt: randomBytes(SALT_BYTES),
  } as const;
  const masterKey = await deriveMasterKey(password, header.salt, header.kdf);

  const keys = {} as Record<Tier, Sealed>;
  const tierKeys = {} as Required<TierKeys>;
  for (const tier of TIERS) {
    const fresh = await generateTierKey();
    keys[tier] = await wrapTierKey(masterKey, fresh, aad(header, `key:${tier}`));
    // Re-open as non-extractable so the usable key can never be read back out.
    tierKeys[tier] = await unwrapTierKey(masterKey, keys[tier], aad(header, `key:${tier}`));
  }

  let file: VaultFile = {
    ...header,
    keys,
    sections: {} as Record<Tier, Sealed>,
  };
  for (const tier of TIERS) {
    file = await writeSection(file, tier, tierKeys[tier], contents[tier]);
  }
  return { file, keys: tierKeys };
}

/**
 * Checks the master password and unlocks the requested tiers' keys.
 * Throws WrongPasswordError if the password is wrong.
 */
export async function unlock(
  file: VaultFile,
  password: string,
  tiers: readonly Tier[] = TIERS,
): Promise<TierKeys> {
  const masterKey = await deriveMasterKey(password, file.salt, file.kdf);
  const result: TierKeys = {};
  for (const tier of tiers) {
    try {
      result[tier] = await unwrapTierKey(masterKey, file.keys[tier], aad(file, `key:${tier}`));
    } catch {
      throw new WrongPasswordError();
    }
  }
  return result;
}

/** Opens one tier's section. Throws TamperedVaultError if it was changed. */
export async function readSection(file: VaultFile, tier: Tier, key: CryptoKey): Promise<unknown> {
  const bytes = await open(key, file.sections[tier], aad(file, `section:${tier}`));
  try {
    return JSON.parse(fromUtf8(bytes));
  } catch {
    throw new TamperedVaultError();
  } finally {
    bytes.fill(0);
  }
}

/** Seals new contents for one tier with a fresh IV. Returns a new file; the old one is untouched. */
export async function writeSection(
  file: VaultFile,
  tier: Tier,
  key: CryptoKey,
  contents: unknown,
): Promise<VaultFile> {
  const plaintext = utf8(JSON.stringify(contents ?? null));
  try {
    const sealed = await seal(key, plaintext, aad(file, `section:${tier}`));
    return { ...file, sections: { ...file.sections, [tier]: sealed } };
  } finally {
    plaintext.fill(0);
  }
}

// ---------------------------------------------------------------------------
// Saving to text and reading back

function sealedToJson(s: Sealed) {
  return { iv: bytesToBase64(s.iv), data: bytesToBase64(s.data) };
}

function sealedFromJson(value: unknown, where: string): Sealed {
  if (!value || typeof value !== 'object') throw new VaultFormatError(`missing ${where}`);
  const v = value as Record<string, unknown>;
  try {
    const iv = base64ToBytes(v.iv as string);
    const data = base64ToBytes(v.data as string);
    if (iv.length !== 12 || data.length < 16) throw new Error();
    return { iv, data };
  } catch {
    throw new VaultFormatError(`damaged ${where}`);
  }
}

export function serializeVault(file: VaultFile): string {
  return JSON.stringify({
    format: file.format,
    version: file.version,
    kdf: { ...file.kdf, salt: bytesToBase64(file.salt) },
    keys: Object.fromEntries(TIERS.map((t) => [t, sealedToJson(file.keys[t])])),
    sections: Object.fromEntries(TIERS.map((t) => [t, sealedToJson(file.sections[t])])),
  });
}

export function parseVault(text: string, limits: KdfLimits = KDF_LIMITS): VaultFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new VaultFormatError('not readable');
  }
  if (!raw || typeof raw !== 'object') throw new VaultFormatError('not readable');
  const r = raw as Record<string, unknown>;
  if (r.format !== FORMAT_NAME) throw new VaultFormatError('not a vault file');
  if (r.version !== FORMAT_VERSION) {
    throw new VaultFormatError(`made by a different version of the app (format ${String(r.version)})`);
  }
  const kdf = checkKdf(r.kdf, limits);
  let salt: Bytes;
  try {
    salt = base64ToBytes((r.kdf as Record<string, unknown>).salt as string);
  } catch {
    throw new VaultFormatError('damaged salt');
  }
  if (salt.length !== SALT_BYTES) throw new VaultFormatError('damaged salt');

  const keys = r.keys as Record<string, unknown> | undefined;
  const sections = r.sections as Record<string, unknown> | undefined;
  if (!keys || !sections) throw new VaultFormatError('missing contents');
  return {
    format: FORMAT_NAME,
    version: FORMAT_VERSION,
    kdf,
    salt,
    keys: Object.fromEntries(TIERS.map((t) => [t, sealedFromJson(keys[t], `${t} key`)])) as Record<Tier, Sealed>,
    sections: Object.fromEntries(
      TIERS.map((t) => [t, sealedFromJson(sections[t], `${t} section`)]),
    ) as Record<Tier, Sealed>,
  };
}
