import { describe, expect, it } from 'vitest';
import { type Bytes, bytesToBase64 } from '../../src/crypto/encoding';
import { TamperedVaultError, VaultFormatError, WrongPasswordError } from '../../src/crypto/errors';
import { DEFAULT_KDF, KDF_LIMITS, TEST_ONLY_KDF, deriveMasterKey } from '../../src/crypto/kdf';
import {
  type KdfLimits,
  type VaultFile,
  createVault,
  parseVault,
  readSection,
  serializeVault,
  unlock,
  writeSection,
} from '../../src/crypto/vault-file';

// Fake data only. Never real passwords (security rule 7).
const MASTER = 'Tractor-Lantern-Orchard-Gravel-19';
const EVERYDAY = [
  { name: 'Streamflix', website: 'streamflix.example', username: 'pat@example.com', password: 'Fake-Stream-Pass-111' },
];
const IMPORTANT = [
  { name: 'Prairie Bank', website: 'prairiebank.example', username: 'pat.k', password: 'Fake-Bank-Pass-999' },
];

// Unit tests use tiny Argon2 settings so they run fast. Real vaults are held to KDF_LIMITS.
const TEST_LIMITS: KdfLimits = {
  memoryKiB: { min: 8, max: 1024 * 1024 },
  iterations: { min: 1, max: 50 },
  parallelism: { min: 1, max: 4 },
};

async function newVault() {
  return createVault(MASTER, { everyday: EVERYDAY, important: IMPORTANT }, TEST_ONLY_KDF, TEST_LIMITS);
}

function roundTrip(file: VaultFile): VaultFile {
  return parseVault(serializeVault(file), TEST_LIMITS);
}

/** Flips one bit in the middle of a byte array (returns a copy). */
function flip(bytes: Bytes): Bytes {
  const copy = bytes.slice();
  copy[Math.floor(copy.length / 2)] ^= 0x01;
  return copy;
}

describe('creating and opening a vault', () => {
  it('opens with the right master password and gives back exactly what went in', async () => {
    const { file } = await newVault();
    const saved = roundTrip(file);
    const keys = await unlock(saved, MASTER);
    expect(await readSection(saved, 'everyday', keys.everyday!)).toEqual(EVERYDAY);
    expect(await readSection(saved, 'important', keys.important!)).toEqual(IMPORTANT);
  });

  it('hands back usable keys straight after creating, without asking again', async () => {
    const { file, keys } = await newVault();
    expect(await readSection(file, 'important', keys.important)).toEqual(IMPORTANT);
  });

  it('refuses an empty master password', async () => {
    await expect(createVault('', { everyday: [], important: [] }, TEST_ONLY_KDF, TEST_LIMITS)).rejects.toThrow();
  });

  it('treats the same password typed with different accent encodings as the same', async () => {
    const composed = 'Café-Barn-Maple-7';
    const decomposed = 'Café-Barn-Maple-7';
    const { file } = await createVault(composed, { everyday: [], important: [] }, TEST_ONLY_KDF, TEST_LIMITS);
    await expect(unlock(file, decomposed)).resolves.toBeDefined();
  });
});

describe('wrong password', () => {
  it('fails cleanly with a plain message and no secrets in it', async () => {
    const { file } = await newVault();
    const err = await unlock(roundTrip(file), 'Tractor-Lantern-Orchard-Gravel-18').catch((e) => e);
    expect(err).toBeInstanceOf(WrongPasswordError);
    expect(String(err.message)).not.toContain('Tractor');
    expect(String(err.stack ?? '')).not.toContain('Tractor');
  });

  it('also fails for the Important tier on its own', async () => {
    const { file } = await newVault();
    await expect(unlock(file, 'nope', ['important'])).rejects.toBeInstanceOf(WrongPasswordError);
  });
});

describe('tampering is caught', () => {
  it('rejects a changed Everyday section', async () => {
    const { file } = await newVault();
    const keys = await unlock(file, MASTER);
    const bad: VaultFile = {
      ...file,
      sections: { ...file.sections, everyday: { ...file.sections.everyday, data: flip(file.sections.everyday.data) } },
    };
    await expect(readSection(bad, 'everyday', keys.everyday!)).rejects.toBeInstanceOf(TamperedVaultError);
  });

  it('rejects a changed IV', async () => {
    const { file } = await newVault();
    const keys = await unlock(file, MASTER);
    const bad: VaultFile = {
      ...file,
      sections: { ...file.sections, important: { ...file.sections.important, iv: flip(file.sections.important.iv) } },
    };
    await expect(readSection(bad, 'important', keys.important!)).rejects.toBeInstanceOf(TamperedVaultError);
  });

  it('rejects swapping the Everyday and Important sections', async () => {
    const { file } = await newVault();
    const keys = await unlock(file, MASTER);
    const swapped: VaultFile = {
      ...file,
      sections: { everyday: file.sections.important, important: file.sections.everyday },
    };
    await expect(readSection(swapped, 'everyday', keys.everyday!)).rejects.toBeInstanceOf(TamperedVaultError);
    await expect(readSection(swapped, 'important', keys.important!)).rejects.toBeInstanceOf(TamperedVaultError);
  });

  it('rejects swapping the two wrapped keys', async () => {
    const { file } = await newVault();
    const swapped: VaultFile = { ...file, keys: { everyday: file.keys.important, important: file.keys.everyday } };
    await expect(unlock(swapped, MASTER)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('rejects a section copied in from an older save of the other tier', async () => {
    const { file, keys } = await newVault();
    // Same key used across slots must still fail because each slot has its own label.
    const moved: VaultFile = { ...file, sections: { ...file.sections, important: file.sections.everyday } };
    await expect(readSection(moved, 'important', keys.important)).rejects.toBeInstanceOf(TamperedVaultError);
  });

  it('rejects an edited header (Argon2 settings changed)', async () => {
    const { file } = await newVault();
    const edited: VaultFile = { ...file, kdf: { ...file.kdf, iterations: file.kdf.iterations + 1 } };
    await expect(unlock(edited, MASTER)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('rejects an edited salt (the derived key no longer opens the keys)', async () => {
    const { file } = await newVault();
    const edited: VaultFile = { ...file, salt: flip(file.salt) };
    await expect(unlock(edited, MASTER)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('rejects an edited lock counter', async () => {
    const { file } = await newVault();
    await expect(unlock({ ...file, lockVersion: file.lockVersion + 1 }, MASTER)).rejects.toBeInstanceOf(WrongPasswordError);
    await expect(unlock({ ...file, lockChangedAt: file.lockChangedAt - 1 }, MASTER)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('rejects an edited vault id even when the key is already in hand', async () => {
    const { file, keys } = await newVault();
    const edited: VaultFile = { ...file, vaultId: flip(file.vaultId) };
    await expect(readSection(edited, 'everyday', keys.everyday)).rejects.toBeInstanceOf(TamperedVaultError);
    await expect(unlock(edited, MASTER)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('rejects a section copied in from a different vault made with the same password', async () => {
    const a = await newVault();
    const b = await newVault();
    const mixed: VaultFile = { ...a.file, sections: { ...a.file.sections, everyday: b.file.sections.everyday } };
    await expect(readSection(mixed, 'everyday', a.keys.everyday)).rejects.toBeInstanceOf(TamperedVaultError);
  });
});

describe('saving', () => {
  it('uses a fresh random IV every time a section is saved', async () => {
    const { file, keys } = await newVault();
    const ivs = new Set<string>([bytesToBase64(file.sections.everyday.iv)]);
    let current = file;
    for (let i = 0; i < 20; i++) {
      current = await writeSection(current, 'everyday', keys.everyday, EVERYDAY);
      ivs.add(bytesToBase64(current.sections.everyday.iv));
    }
    expect(ivs.size).toBe(21);
  });

  it('saving one tier leaves the other untouched and readable', async () => {
    const { file, keys } = await newVault();
    const updated = await writeSection(file, 'everyday', keys.everyday, [...EVERYDAY, { name: 'Forum' }]);
    expect(updated.sections.important).toBe(file.sections.important);
    expect(await readSection(updated, 'important', keys.important)).toEqual(IMPORTANT);
    expect(await readSection(updated, 'everyday', keys.everyday)).toHaveLength(2);
  });

  it('never writes any readable entry details or the master password into the saved file', async () => {
    const { file } = await newVault();
    const text = serializeVault(file);
    for (const secret of [MASTER, 'Streamflix', 'streamflix.example', 'pat@example.com', 'Fake-Stream-Pass-111', 'Prairie Bank', 'Fake-Bank-Pass-999']) {
      expect(text).not.toContain(secret);
    }
  });

  it('keys can be used but never read back out', async () => {
    const { keys } = await newVault();
    expect(keys.everyday.extractable).toBe(false);
    expect(keys.important.extractable).toBe(false);
    await expect(crypto.subtle.exportKey('raw', keys.important)).rejects.toThrow();
  });
});

describe('reading the file', () => {
  it('rejects things that are not vault files', () => {
    expect(() => parseVault('hello')).toThrow(VaultFormatError);
    expect(() => parseVault('{}')).toThrow(VaultFormatError);
    expect(() => parseVault('null')).toThrow(VaultFormatError);
  });

  it('rejects a file from an unknown future version with a clear reason', async () => {
    const { file } = await newVault();
    const json = JSON.parse(serializeVault(file));
    json.version = 3;
    expect(() => parseVault(JSON.stringify(json), TEST_LIMITS)).toThrow(/different version/);
    json.version = 1;
    expect(() => parseVault(JSON.stringify(json), TEST_LIMITS)).toThrow(/different version/);
  });

  it('rejects a real-world file whose Argon2 settings are weaker than the minimum', async () => {
    const { file } = await newVault(); // made with tiny test settings
    expect(() => parseVault(serializeVault(file))).toThrow(/unsafe key setting/);
  });

  it('rejects settings so large they would freeze the phone', async () => {
    const { file } = await newVault();
    const json = JSON.parse(serializeVault(file));
    json.kdf.memoryKiB = 64 * 1024 * 1024;
    expect(() => parseVault(JSON.stringify(json), TEST_LIMITS)).toThrow(/unsafe key setting/);
  });

  it('rejects damaged base64, wrong IV length and a missing section', async () => {
    const { file } = await newVault();
    const base = JSON.parse(serializeVault(file));

    const badB64 = structuredClone(base);
    badB64.sections.everyday.data = '***';
    expect(() => parseVault(JSON.stringify(badB64), TEST_LIMITS)).toThrow(VaultFormatError);

    const shortIv = structuredClone(base);
    shortIv.keys.important.iv = bytesToBase64(new Uint8Array(8));
    expect(() => parseVault(JSON.stringify(shortIv), TEST_LIMITS)).toThrow(VaultFormatError);

    const missing = structuredClone(base);
    delete missing.sections.important;
    expect(() => parseVault(JSON.stringify(missing), TEST_LIMITS)).toThrow(VaultFormatError);
  });

  it('records the format version and settings in the plain header', async () => {
    const { file } = await newVault();
    const json = JSON.parse(serializeVault(file));
    expect(json.format).toBe('password-vault');
    expect(json.version).toBe(2);
    expect(json.recovery).toBeNull();
    expect(json.lock).toMatchObject({ version: 1 });
    expect(json.kdf).toMatchObject({ name: 'argon2id', memoryKiB: 256, iterations: 1, parallelism: 1 });
    expect(typeof json.kdf.salt).toBe('string');
  });
});

describe('real settings', () => {
  it('the default Argon2 settings are within the safety limits', () => {
    for (const field of ['memoryKiB', 'iterations', 'parallelism'] as const) {
      expect(DEFAULT_KDF[field]).toBeGreaterThanOrEqual(KDF_LIMITS[field].min);
      expect(DEFAULT_KDF[field]).toBeLessThanOrEqual(KDF_LIMITS[field].max);
    }
  });

  it('a vault made with the real default settings opens (slow test)', async () => {
    const { file } = await createVault(MASTER, { everyday: EVERYDAY, important: IMPORTANT });
    const saved = parseVault(serializeVault(file));
    const keys = await unlock(saved, MASTER, ['everyday']);
    expect(keys.important).toBeUndefined();
    expect(await readSection(saved, 'everyday', keys.everyday!)).toEqual(EVERYDAY);
  }, 30_000);

  it('the same password and salt always give the same key; a different salt gives a different one', async () => {
    const salt = new Uint8Array(16).fill(7);
    const k1 = await deriveMasterKey(MASTER, salt, TEST_ONLY_KDF);
    const k2 = await deriveMasterKey(MASTER, salt, TEST_ONLY_KDF);
    const k3 = await deriveMasterKey(MASTER, new Uint8Array(16).fill(8), TEST_ONLY_KDF);
    const tier = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
    const iv = new Uint8Array(12);
    const w1 = new Uint8Array(await crypto.subtle.wrapKey('raw', tier, k1, { name: 'AES-GCM', iv }));
    const w2 = new Uint8Array(await crypto.subtle.wrapKey('raw', tier, k2, { name: 'AES-GCM', iv }));
    const w3 = new Uint8Array(await crypto.subtle.wrapKey('raw', tier, k3, { name: 'AES-GCM', iv }));
    expect(w1).toEqual(w2);
    expect(w1).not.toEqual(w3);
  });
});
