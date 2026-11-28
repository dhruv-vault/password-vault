// The open vault while the app is unlocked: keys and entries live only here, in memory.
// Every change is sealed and saved straight away; lock() forgets everything.

import { KDF_LIMITS, type KdfParams, DEFAULT_KDF } from './crypto/kdf';
import {
  type KdfLimits,
  type Tier,
  type TierKeys,
  type VaultFile,
  TIERS,
  createVault,
  parseVault,
  readSection,
  serializeVault,
  unlock,
  writeSection,
} from './crypto/vault-file';
import {
  type Entry,
  type EntryFields,
  SECTION_VERSION,
  cleanFields,
  emptySection,
  parseSection,
  searchEntries,
  tombstone,
} from './model';
import { VAULT_KEY, type VaultStore } from './storage/local-store';

export interface SessionOptions {
  kdf?: KdfParams;
  limits?: KdfLimits;
  now?: () => number;
  /** Called after every successful local save (used later to trigger Drive sync). */
  onSaved?: (tiers: Tier[]) => void;
}

function newId(): string {
  return crypto.randomUUID();
}

export class VaultSession {
  private keys: TierKeys;
  private entries: Partial<Record<Tier, Entry[]>> = {};
  private readonly now: () => number;

  private constructor(
    private file: VaultFile,
    keys: TierKeys,
    private readonly store: VaultStore,
    private readonly options: SessionOptions,
  ) {
    this.keys = keys;
    this.now = options.now ?? Date.now;
  }

  /** Is there already a vault saved on this device? */
  static async exists(store: VaultStore): Promise<boolean> {
    return (await store.get(VAULT_KEY)) !== null;
  }

  static async create(password: string, store: VaultStore, options: SessionOptions = {}): Promise<VaultSession> {
    const { file, keys } = await createVault(
      password,
      { everyday: emptySection(), important: emptySection() },
      options.kdf ?? DEFAULT_KDF,
      options.limits ?? KDF_LIMITS,
    );
    await store.set(VAULT_KEY, serializeVault(file));
    const session = new VaultSession(file, keys, store, options);
    session.entries = { everyday: [], important: [] };
    return session;
  }

  /** Opens the saved vault. Throws WrongPasswordError / TamperedVaultError / VaultFormatError. */
  static async open(
    password: string,
    store: VaultStore,
    tiers: readonly Tier[] = TIERS,
    options: SessionOptions = {},
  ): Promise<VaultSession> {
    const text = await store.get(VAULT_KEY);
    if (text === null) throw new Error('No vault on this device yet.');
    const file = parseVault(text, options.limits ?? KDF_LIMITS);
    const keys = await unlock(file, password, tiers);
    const session = new VaultSession(file, keys, store, options);
    for (const tier of tiers) await session.loadTier(tier);
    return session;
  }

  private async loadTier(tier: Tier): Promise<void> {
    const key = this.keys[tier];
    if (!key) return;
    this.entries[tier] = parseSection(await readSection(this.file, tier, key), tier);
  }

  // -------------------------------------------------------------------------
  // State

  isUnlocked(tier: Tier): boolean {
    return this.keys[tier] !== undefined && this.entries[tier] !== undefined;
  }

  get vaultFile(): VaultFile {
    return this.file;
  }

  /** Unlocks one more tier (e.g. Important) with the master password. */
  async unlockTier(password: string, tier: Tier): Promise<void> {
    const keys = await unlock(this.file, password, [tier]);
    this.keys[tier] = keys[tier];
    await this.loadTier(tier);
  }

  /** Forgets one tier's key and entries. */
  lockTier(tier: Tier): void {
    delete this.keys[tier];
    delete this.entries[tier];
  }

  /** Forgets everything. The session can't be used after this. */
  lock(): void {
    for (const tier of TIERS) this.lockTier(tier);
  }

  // -------------------------------------------------------------------------
  // Reading

  /** Live entries from the unlocked tiers that match the search. */
  list(query = ''): Entry[] {
    const all = TIERS.flatMap((t) => this.entries[t] ?? []);
    return searchEntries(all, query);
  }

  get(id: string): Entry | undefined {
    for (const tier of TIERS) {
      const found = this.entries[tier]?.find((e) => e.id === id && !e.deleted);
      if (found) return found;
    }
    return undefined;
  }

  /** All entries for a tier including deletion markers (for sync). */
  rawEntries(tier: Tier): Entry[] | undefined {
    return this.entries[tier];
  }

  // -------------------------------------------------------------------------
  // Changing

  private requireTier(tier: Tier): Entry[] {
    const list = this.entries[tier];
    if (!list || !this.keys[tier]) throw new Error(`The ${tier} section is locked.`);
    return list;
  }

  async add(fields: EntryFields): Promise<Entry> {
    const clean = cleanFields(fields);
    if (!clean.name) throw new Error('Please give the entry a name.');
    const list = this.requireTier(clean.tier);
    const t = this.now();
    const entry: Entry = { ...clean, id: newId(), createdAt: t, updatedAt: t };
    this.entries[clean.tier] = [...list, entry];
    await this.persist([clean.tier]);
    return entry;
  }

  async update(id: string, fields: EntryFields): Promise<Entry> {
    const existing = this.get(id);
    if (!existing) throw new Error('That entry no longer exists.');
    const clean = cleanFields(fields);
    if (!clean.name) throw new Error('Please give the entry a name.');
    const t = Math.max(this.now(), existing.updatedAt + 1);
    if (clean.tier === existing.tier) {
      const list = this.requireTier(existing.tier);
      const updated: Entry = { ...existing, ...clean, updatedAt: t };
      this.entries[existing.tier] = list.map((e) => (e.id === id ? updated : e));
      await this.persist([existing.tier]);
      return updated;
    }
    // Moving between Everyday and Important: both must be open.
    const from = this.requireTier(existing.tier);
    const to = this.requireTier(clean.tier);
    const moved: Entry = { ...existing, ...clean, id: newId(), updatedAt: t };
    this.entries[existing.tier] = from.map((e) =>
      e.id === id ? tombstone(id, existing.tier, existing.createdAt, t) : e,
    );
    this.entries[clean.tier] = [...to, moved];
    await this.persist([existing.tier, clean.tier]);
    return moved;
  }

  async remove(id: string): Promise<void> {
    const existing = this.get(id);
    if (!existing) return;
    const list = this.requireTier(existing.tier);
    const t = Math.max(this.now(), existing.updatedAt + 1);
    this.entries[existing.tier] = list.map((e) =>
      e.id === id ? tombstone(id, existing.tier, existing.createdAt, t) : e,
    );
    await this.persist([existing.tier]);
  }

  /** Replace a tier's entries wholesale (used by sync after merging). */
  async replaceTier(tier: Tier, entries: Entry[]): Promise<void> {
    this.requireTier(tier);
    this.entries[tier] = entries;
    await this.persist([tier], false);
  }

  /** Swap in a whole file (used by sync when adopting a section we can't open right now). */
  async adoptFile(file: VaultFile): Promise<void> {
    this.file = file;
    await this.store.set(VAULT_KEY, serializeVault(file));
  }

  private async persist(tiers: Tier[], notify = true): Promise<void> {
    let file = this.file;
    for (const tier of tiers) {
      const key = this.keys[tier];
      const entries = this.entries[tier];
      if (!key || !entries) throw new Error(`The ${tier} section is locked.`);
      file = await writeSection(file, tier, key, { v: SECTION_VERSION, entries });
    }
    await this.store.set(VAULT_KEY, serializeVault(file));
    this.file = file;
    if (notify) this.options.onSaved?.(tiers);
  }
}
