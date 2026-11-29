// The vault file: one locked box with a small label on the outside.
//
// Outside (readable, but tamper-checked): the format name and version, a random
// vault id, the "lock" (Argon2id settings, salt, and a counter that goes up each
// time the lock is changed), and, if set up, the recovery questions.
// Everything else is sealed:
//
//   master password ──Argon2id──▶ master key
//   master key unlocks ──▶ Everyday key  ──▶ Everyday section (entries)
//                     └──▶ Important key ──▶ Important section (entries)
//
// Each tier has its own key and its own section, so the app can keep Everyday
// open while Important stays locked and needs the master password every time.
//
// Optional second way in (format v2): 10 recovery questions, any 8 right answers.
// See recovery.ts. The recovery block holds the same two tier keys, sealed under
// a random recovery key, which is itself sealed once for every possible set of 8
// answers (45 sets).
//
// Every sealed piece carries associated data: the parts of the header it depends
// on plus its own slot label. Editing the header or swapping pieces fails.
// Sections are tied only to the vault id (not to the lock), so the master
// password can be changed without re-sealing the entries; the wrapped keys are
// tied to the whole lock.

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
export const FORMAT_VERSION = 2;
export const VAULT_ID_BYTES = 16;

export const TIERS = ['everyday', 'important'] as const;
export type Tier = (typeof TIERS)[number];

export { checkKdf };

export type KdfLimits = Record<'memoryKiB' | 'iterations' | 'parallelism', { min: number; max: number }>;

/** The optional recovery-questions lock. Built and opened by recovery.ts. */
export interface RecoveryBlock {
  kdf: KdfParams;
  salt: Bytes;
  questions: string[];
  /** How many answers must be right. */
  need: number;
  /** The recovery key, sealed once per set of `need` answers, in combinations() order. */
  combos: Sealed[];
  /** The tier keys, sealed with the recovery key. */
  keys: Record<Tier, Sealed>;
  /**
   * The (normalised) answers, sealed with the Important key, so one question can be
   * changed later without retyping the rest. Older files don't have it.
   */
  answers?: Sealed;
}

export interface VaultFile {
  format: typeof FORMAT_NAME;
  version: typeof FORMAT_VERSION;
  /** Random, never changes: says which vault this is (for sync). */
  vaultId: Bytes;
  /** Goes up by one every time the lock (master password or recovery questions) changes. */
  lockVersion: number;
  /** When the lock last changed (ms). Breaks ties between two devices. */
  lockChangedAt: number;
  kdf: KdfParams;
  salt: Bytes;
  keys: Record<Tier, Sealed>;
  recovery: RecoveryBlock | null;
  sections: Record<Tier, Sealed>;
}

type LockHeader = Pick<VaultFile, 'format' | 'version' | 'vaultId' | 'lockVersion' | 'lockChangedAt' | 'kdf' | 'salt'>;
type IdHeader = Pick<VaultFile, 'format' | 'version' | 'vaultId'>;

export type TierKeys = Partial<Record<Tier, CryptoKey>>;

// ---------------------------------------------------------------------------
// Associated data: the header in a fixed, canonical form, plus a slot label.

function idPart(file: IdHeader): string {
  return [file.format, `v${file.version}`, `id=${bytesToBase64(file.vaultId)}`].join('|');
}

export function kdfPart(kdf: KdfParams, salt: Bytes): string {
  return [kdf.name, `m=${kdf.memoryKiB}`, `t=${kdf.iterations}`, `p=${kdf.parallelism}`, `salt=${bytesToBase64(salt)}`].join('|');
}

/** Associated data for the master-password-wrapped tier keys: the whole lock header. */
function keyAad(file: LockHeader, tier: Tier): Bytes {
  return utf8(`${idPart(file)}|lock=${file.lockVersion}@${file.lockChangedAt}|${kdfPart(file.kdf, file.salt)}|key:${tier}`);
}

/** Associated data for a section: tied to this vault and slot, not to the lock. */
function sectionAad(file: IdHeader, tier: Tier): Bytes {
  return utf8(`${idPart(file)}|section:${tier}`);
}

/** Associated data prefix for recovery pieces (see recovery.ts). */
export function recoveryAadPrefix(file: IdHeader, r: Pick<RecoveryBlock, 'kdf' | 'salt' | 'questions' | 'need'>): string {
  return `${idPart(file)}|recovery|${kdfPart(r.kdf, r.salt)}|need=${r.need}|q=${JSON.stringify(r.questions)}`;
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
  const header: LockHeader = {
    format: FORMAT_NAME,
    version: FORMAT_VERSION,
    vaultId: randomBytes(VAULT_ID_BYTES),
    lockVersion: 1,
    lockChangedAt: Date.now(),
    kdf: checkKdf(kdf, limits),
    salt: randomBytes(SALT_BYTES),
  };
  const masterKey = await deriveMasterKey(password, header.salt, header.kdf);

  const keys = {} as Record<Tier, Sealed>;
  const tierKeys = {} as Required<TierKeys>;
  for (const tier of TIERS) {
    const fresh = await generateTierKey();
    keys[tier] = await wrapTierKey(masterKey, fresh, keyAad(header, tier));
    // Re-open as non-extractable so the usable key can never be read back out.
    tierKeys[tier] = await unwrapTierKey(masterKey, keys[tier], keyAad(header, tier));
  }

  let file: VaultFile = {
    ...header,
    keys,
    recovery: null,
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
      result[tier] = await unwrapTierKey(masterKey, file.keys[tier], keyAad(file, tier));
    } catch {
      throw new WrongPasswordError();
    }
  }
  return result;
}

/** Opens one tier's section. Throws TamperedVaultError if it was changed. */
export async function readSection(file: VaultFile, tier: Tier, key: CryptoKey): Promise<unknown> {
  const bytes = await open(key, file.sections[tier], sectionAad(file, tier));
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
    const sealed = await seal(key, plaintext, sectionAad(file, tier));
    return { ...file, sections: { ...file.sections, [tier]: sealed } };
  } finally {
    plaintext.fill(0);
  }
}

// ---------------------------------------------------------------------------
// Changing the lock

/**
 * Unwraps both tier keys with the master password in a form that can be sealed
 * again under a new lock. Used only inside the lock-changing functions below and
 * in recovery.ts; the result is never kept.
 */
export async function unwrapForRelock(file: VaultFile, password: string): Promise<Record<Tier, CryptoKey>> {
  const masterKey = await deriveMasterKey(password, file.salt, file.kdf);
  const out = {} as Record<Tier, CryptoKey>;
  for (const tier of TIERS) {
    try {
      out[tier] = await unwrapTierKey(masterKey, file.keys[tier], keyAad(file, tier), true);
    } catch {
      throw new WrongPasswordError();
    }
  }
  return out;
}

/** The next lock counter and time, always moving forward. */
export function nextLock(file: VaultFile, now: number = Date.now()): Pick<VaultFile, 'lockVersion' | 'lockChangedAt'> {
  return { lockVersion: file.lockVersion + 1, lockChangedAt: Math.max(now, file.lockChangedAt + 1) };
}

/**
 * Seals the given (re-sealable) tier keys under a new master password.
 * Entries and recovery questions are left exactly as they are.
 */
export async function relockWithPassword(
  file: VaultFile,
  tierKeys: Record<Tier, CryptoKey>,
  newPassword: string,
  kdf: KdfParams = file.kdf,
  limits: KdfLimits = KDF_LIMITS,
  now: number = Date.now(),
): Promise<{ file: VaultFile; keys: Required<TierKeys> }> {
  if (typeof newPassword !== 'string' || newPassword.length === 0) {
    throw new TypeError('a master password is required');
  }
  const header: LockHeader = {
    format: file.format,
    version: file.version,
    vaultId: file.vaultId,
    ...nextLock(file, now),
    kdf: checkKdf(kdf, limits),
    salt: randomBytes(SALT_BYTES),
  };
  const masterKey = await deriveMasterKey(newPassword, header.salt, header.kdf);
  const keys = {} as Record<Tier, Sealed>;
  const usable = {} as Required<TierKeys>;
  for (const tier of TIERS) {
    keys[tier] = await wrapTierKey(masterKey, tierKeys[tier], keyAad(header, tier));
    usable[tier] = await unwrapTierKey(masterKey, keys[tier], keyAad(header, tier));
  }
  return { file: { ...file, ...header, keys }, keys: usable };
}

/** Changes the master password. Throws WrongPasswordError if the current one is wrong. */
export async function changeMasterPassword(
  file: VaultFile,
  currentPassword: string,
  newPassword: string,
  kdf: KdfParams = file.kdf,
  limits: KdfLimits = KDF_LIMITS,
): Promise<{ file: VaultFile; keys: Required<TierKeys> }> {
  const old = await unwrapForRelock(file, currentPassword);
  return relockWithPassword(file, old, newPassword, kdf, limits);
}

/**
 * Which of two copies of the same vault has the newer lock: 1 if `a`, -1 if `b`,
 * 0 if they have exactly the same lock. Throws if they claim the same lock
 * version and time but differ (one was tampered with).
 */
export function compareLocks(a: VaultFile, b: VaultFile): number {
  if (a.lockVersion !== b.lockVersion) return a.lockVersion > b.lockVersion ? 1 : -1;
  if (a.lockChangedAt !== b.lockChangedAt) return a.lockChangedAt > b.lockChangedAt ? 1 : -1;
  return sameLock(a, b) ? 0 : Number.NaN;
}

const eqBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
const eqSealed = (a: Sealed, b: Sealed) => eqBytes(a.iv, b.iv) && eqBytes(a.data, b.data);
const eqKdf = (a: KdfParams, b: KdfParams) =>
  a.name === b.name && a.memoryKiB === b.memoryKiB && a.iterations === b.iterations && a.parallelism === b.parallelism;

function sameLock(a: VaultFile, b: VaultFile): boolean {
  if (!eqKdf(a.kdf, b.kdf) || !eqBytes(a.salt, b.salt)) return false;
  if (!TIERS.every((t) => eqSealed(a.keys[t], b.keys[t]))) return false;
  const ra = a.recovery;
  const rb = b.recovery;
  if (!ra || !rb) return ra === rb;
  return (
    eqKdf(ra.kdf, rb.kdf) &&
    eqBytes(ra.salt, rb.salt) &&
    ra.need === rb.need &&
    JSON.stringify(ra.questions) === JSON.stringify(rb.questions) &&
    ra.combos.length === rb.combos.length &&
    ra.combos.every((c, i) => eqSealed(c, rb.combos[i])) &&
    TIERS.every((t) => eqSealed(ra.keys[t], rb.keys[t])) &&
    (ra.answers && rb.answers ? eqSealed(ra.answers, rb.answers) : ra.answers === rb.answers)
  );
}

/** True if both are copies of the same vault (same random vault id). */
export function sameVaultId(a: VaultFile, b: VaultFile): boolean {
  return eqBytes(a.vaultId, b.vaultId);
}

/** `target` with the lock (master password and recovery) taken from `source`. Entries untouched. */
export function withLockFrom(target: VaultFile, source: VaultFile): VaultFile {
  return {
    ...target,
    lockVersion: source.lockVersion,
    lockChangedAt: source.lockChangedAt,
    kdf: source.kdf,
    salt: source.salt,
    keys: source.keys,
    recovery: source.recovery,
  };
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

const tierMapToJson = (m: Record<Tier, Sealed>) => Object.fromEntries(TIERS.map((t) => [t, sealedToJson(m[t])]));

export function serializeVault(file: VaultFile): string {
  const r = file.recovery;
  return JSON.stringify({
    format: file.format,
    version: file.version,
    vaultId: bytesToBase64(file.vaultId),
    lock: { version: file.lockVersion, changedAt: file.lockChangedAt },
    kdf: { ...file.kdf, salt: bytesToBase64(file.salt) },
    keys: tierMapToJson(file.keys),
    recovery: r
      ? {
          kdf: { ...r.kdf, salt: bytesToBase64(r.salt) },
          questions: r.questions,
          need: r.need,
          combos: r.combos.map(sealedToJson),
          keys: tierMapToJson(r.keys),
          ...(r.answers ? { answers: sealedToJson(r.answers) } : {}),
        }
      : null,
    sections: tierMapToJson(file.sections),
  });
}

function saltFrom(kdf: unknown): Bytes {
  let salt: Bytes;
  try {
    salt = base64ToBytes((kdf as Record<string, unknown>).salt as string);
  } catch {
    throw new VaultFormatError('damaged salt');
  }
  if (salt.length !== SALT_BYTES) throw new VaultFormatError('damaged salt');
  return salt;
}

function tierMapFromJson(value: unknown, what: string): Record<Tier, Sealed> {
  if (!value || typeof value !== 'object') throw new VaultFormatError(`missing ${what}`);
  const v = value as Record<string, unknown>;
  return Object.fromEntries(TIERS.map((t) => [t, sealedFromJson(v[t], `${t} ${what}`)])) as Record<Tier, Sealed>;
}

export const RECOVERY_LIMITS = { questions: 10, need: 8, maxQuestionLength: 200 } as const;

function recoveryFromJson(value: unknown, limits: KdfLimits): RecoveryBlock | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'object') throw new VaultFormatError('damaged recovery questions');
  const v = value as Record<string, unknown>;
  const questions = v.questions;
  if (
    !Array.isArray(questions) ||
    questions.length !== RECOVERY_LIMITS.questions ||
    !questions.every((q) => typeof q === 'string' && q.length > 0 && q.length <= RECOVERY_LIMITS.maxQuestionLength)
  ) {
    throw new VaultFormatError('damaged recovery questions');
  }
  if (v.need !== RECOVERY_LIMITS.need) throw new VaultFormatError('damaged recovery questions');
  const combos = v.combos;
  if (!Array.isArray(combos) || combos.length !== combinationCount(questions.length, RECOVERY_LIMITS.need)) {
    throw new VaultFormatError('damaged recovery questions');
  }
  return {
    kdf: checkKdf(v.kdf, limits),
    salt: saltFrom(v.kdf),
    questions: questions as string[],
    need: RECOVERY_LIMITS.need,
    combos: combos.map((c, i) => sealedFromJson(c, `recovery piece ${i + 1}`)),
    keys: tierMapFromJson(v.keys, 'recovery key'),
    ...(v.answers === undefined ? {} : { answers: sealedFromJson(v.answers, 'saved recovery answers') }),
  };
}

/** n choose k. */
export function combinationCount(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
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
  const salt = saltFrom(r.kdf);

  let vaultId: Bytes;
  try {
    vaultId = base64ToBytes(r.vaultId as string);
  } catch {
    throw new VaultFormatError('damaged vault id');
  }
  if (vaultId.length !== VAULT_ID_BYTES) throw new VaultFormatError('damaged vault id');

  const lock = r.lock as Record<string, unknown> | undefined;
  const lockVersion = lock?.version;
  const lockChangedAt = lock?.changedAt;
  if (
    typeof lockVersion !== 'number' ||
    !Number.isSafeInteger(lockVersion) ||
    lockVersion < 1 ||
    typeof lockChangedAt !== 'number' ||
    !Number.isSafeInteger(lockChangedAt) ||
    lockChangedAt < 0
  ) {
    throw new VaultFormatError('damaged lock');
  }

  if (!r.keys || !r.sections) throw new VaultFormatError('missing contents');
  return {
    format: FORMAT_NAME,
    version: FORMAT_VERSION,
    vaultId,
    lockVersion,
    lockChangedAt,
    kdf,
    salt,
    keys: tierMapFromJson(r.keys, 'key'),
    recovery: recoveryFromJson(r.recovery, limits),
    sections: tierMapFromJson(r.sections, 'section'),
  };
}
