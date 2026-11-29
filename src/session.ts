// The open vault while the app is unlocked: keys and entries live only here, in memory.
// Every change is sealed and saved straight away; lock() forgets everything.

import { KDF_LIMITS, type KdfParams, DEFAULT_KDF } from './crypto/kdf';
import {
  type KdfLimits,
  type Tier,
  type TierKeys,
  type VaultFile,
  TIERS,
  changeMasterPassword,
  createVault,
  parseVault,
  relockWithPassword,
  sameVaultId,
  withLockFrom,
  readSection,
  serializeVault,
  unlock,
  unwrapForRelock,
  writeSection,
} from './crypto/vault-file';
import {
  type Attachment,
  type Entry,
  type EntryFields,
  type Note,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  MAX_NOTES,
  MAX_NOTE_LENGTH,
  SECTION_VERSION,
  cleanFields,
  emptySection,
  parseSection,
  searchEntries,
  tombstone,
} from './model';
import { VAULT_KEY, type VaultStore } from './storage/local-store';
import { dropLockedFile, keepLockedFile, readLockedFile } from './storage/attachments';
import { lockAttachment, unlockAttachment } from './crypto/attachment';
import { type Progress, canKeepAnswers, setRecoveryQuestions, unlockWithAnswers } from './crypto/recovery';

export interface SessionOptions {
  kdf?: KdfParams;
  limits?: KdfLimits;
  now?: () => number;
  /** Called after every successful local save (used later to trigger Drive sync). */
  onSaved?: (tiers: Tier[]) => void | Promise<void>;
}

function cleanNote(text: string): string {
  const clean = text.replace(/\s+$/, '').replace(/^\s*\n/, '').slice(0, MAX_NOTE_LENGTH);
  if (!clean.trim()) throw new Error('The note is empty.');
  return clean;
}

function newId(): string {
  return crypto.randomUUID();
}

export class VaultSession {
  private keys: TierKeys;
  private entries: Partial<Record<Tier, Entry[]>> = {};
  private readonly now: () => number;
  private queue: Promise<unknown> = Promise.resolve();
  /**
   * Only after opening with the recovery answers: copies of the tier keys that can
   * be sealed under a new master password, so he isn't asked the answers twice.
   * Dropped as soon as a new password is set, or on lock.
   */
  private rescueKeys: Record<Tier, CryptoKey> | null = null;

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

  /** The saved vault file (still locked). Null if there's none on this device. */
  static async savedFile(store: VaultStore, limits: KdfLimits = KDF_LIMITS): Promise<VaultFile | null> {
    const text = await store.get(VAULT_KEY);
    return text === null ? null : parseVault(text, limits);
  }

  /**
   * Opens Everyday only, with a key that was kept sealed by Face ID / Touch ID.
   * Important stays locked and still needs the master password.
   */
  static async openWithEverydayKey(everyday: CryptoKey, file: VaultFile, store: VaultStore, options: SessionOptions = {}): Promise<VaultSession> {
    const session = new VaultSession(file, { everyday }, store, options);
    await session.loadTier('everyday');
    return session;
  }

  /**
   * For switching on Face ID / Touch ID: checks the master password and hands back
   * a copy of the Everyday key that can be sealed once, plus the vault's lock details.
   */
  async everydayKeyForBiometric(password: string): Promise<{ key: CryptoKey; file: Pick<VaultFile, 'vaultId' | 'lockVersion'> }> {
    const keys = await unwrapForRelock(this.file, password);
    return { key: keys.everyday, file: { vaultId: this.file.vaultId, lockVersion: this.file.lockVersion } };
  }

  /** The recovery questions saved with this device's vault, or null if none are set up. */
  static async recoveryQuestions(store: VaultStore, limits: KdfLimits = KDF_LIMITS): Promise<string[] | null> {
    const text = await store.get(VAULT_KEY);
    if (text === null) return null;
    try {
      return parseVault(text, limits).recovery?.questions ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Opens the saved vault with the recovery answers (any 8 of 10). Opens both
   * Everyday and Important. Throws WrongAnswersError / TamperedVaultError.
   */
  static async openWithAnswers(
    answers: string[],
    store: VaultStore,
    options: SessionOptions = {},
    onProgress?: Progress,
  ): Promise<VaultSession> {
    const text = await store.get(VAULT_KEY);
    if (text === null) throw new Error('No vault on this device yet.');
    const file = parseVault(text, options.limits ?? KDF_LIMITS);
    const { keys, forRelock } = await unlockWithAnswers(file, answers, onProgress);
    const session = new VaultSession(file, keys, store, options);
    for (const tier of TIERS) await session.loadTier(tier);
    session.rescueKeys = forRelock;
    return session;
  }

  /** True right after opening with the recovery answers, until a new password is set. */
  get openedWithAnswers(): boolean {
    return this.rescueKeys !== null;
  }

  /** Forget the rescue keys (he chose not to set a new password now). */
  dropRescue(): void {
    this.rescueKeys = null;
  }

  get hasRecoveryQuestions(): boolean {
    return this.file.recovery !== null;
  }

  /** True if saved answers let him change one question without retyping the rest. */
  get canKeepAnswers(): boolean {
    return canKeepAnswers(this.file);
  }

  get recoveryQuestions(): string[] | null {
    return this.file.recovery?.questions ?? null;
  }

  /**
   * Sets a new master password. Needs the current one, unless the vault was just
   * opened with the recovery answers. Entries and recovery questions stay as they are.
   */
  setNewMasterPassword(currentPassword: string | null, newPassword: string): Promise<void> {
    return this.exclusive(async () => {
      const kdf = this.options.kdf ?? this.file.kdf;
      const limits = this.options.limits ?? KDF_LIMITS;
      const result =
        currentPassword === null
          ? await (() => {
              if (!this.rescueKeys) throw new Error('Please enter your current master password.');
              return relockWithPassword(this.file, this.rescueKeys, newPassword, kdf, limits, this.now());
            })()
          : await changeMasterPassword(this.file, currentPassword, newPassword, kdf, limits);
      this.rescueKeys = null;
      // Keep whichever tiers were open, with the freshly unwrapped keys.
      for (const tier of TIERS) if (this.keys[tier]) this.keys[tier] = result.keys[tier];
      await this.saveFile(result.file);
    });
  }

  /** Sets up or replaces the 10 recovery questions. Needs the master password. Slow (45 key runs). */
  setRecovery(masterPassword: string, questions: string[], answers: Array<string | null>, onProgress?: Progress): Promise<void> {
    return this.exclusive(async () => {
      const file = await setRecoveryQuestions(this.file, masterPassword, questions, answers, {
        kdf: this.options.kdf ?? this.file.kdf,
        limits: this.options.limits ?? KDF_LIMITS,
        onProgress,
        now: this.now(),
      });
      await this.saveFile(file);
    });
  }

  /**
   * Takes the lock (master password and recovery questions) from another copy of
   * this vault, e.g. after the password was changed on another device. Sync only,
   * inside exclusive(). The keys in hand stay the same: the tier keys never change.
   */
  async adoptLock(other: VaultFile): Promise<void> {
    await this.saveFile(withLockFrom(this.file, other), false);
  }

  private async saveFile(file: VaultFile, notify = true): Promise<void> {
    await this.store.set(VAULT_KEY, serializeVault(file));
    this.file = file;
    // Lock changes go to Drive with the next sync.
    if (notify) await this.options.onSaved?.(['everyday']);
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
    this.rescueKeys = null;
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

  /**
   * Runs one job at a time. Edits and sync both go through here, so a sync can
   * never overwrite an edit made while it was running.
   */
  exclusive<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => undefined);
    return run;
  }

  // -------------------------------------------------------------------------
  // Changing

  private requireTier(tier: Tier): Entry[] {
    const list = this.entries[tier];
    if (!list || !this.keys[tier]) throw new Error(`The ${tier} section is locked.`);
    return list;
  }

  add(fields: EntryFields): Promise<Entry> {
    return this.exclusive(() => this.addNow(fields));
  }

  private async addNow(fields: EntryFields): Promise<Entry> {
    const clean = cleanFields(fields);
    if (!clean.name) throw new Error('Please give the entry a name.');
    const list = this.requireTier(clean.tier);
    const t = this.now();
    const entry: Entry = { ...clean, notes: [], attachments: [], id: newId(), createdAt: t, updatedAt: t };
    this.entries[clean.tier] = [...list, entry];
    await this.persist([clean.tier]);
    return entry;
  }

  update(id: string, fields: EntryFields): Promise<Entry> {
    return this.exclusive(() => this.updateNow(id, fields));
  }

  private async updateNow(id: string, fields: EntryFields): Promise<Entry> {
    const existing = this.get(id);
    if (!existing) throw new Error('That entry no longer exists.');
    // A form that doesn't deal with kind or extra boxes leaves them as they were.
    const clean = cleanFields({ kind: existing.kind, fields: existing.fields, ...fields });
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

  /** Adds a dated note to an entry. */
  addNote(entryId: string, text: string): Promise<Entry> {
    return this.exclusive(() =>
      this.changeNotes(entryId, (notes, t) => {
        const clean = cleanNote(text);
        if (notes.length >= MAX_NOTES) throw new Error('This entry has too many notes. Please delete some first.');
        return [...notes, { id: newId(), text: clean, createdAt: t, updatedAt: t }];
      }),
    );
  }

  /** Changes a note's words. It keeps its original date and shows when it was edited. */
  editNote(entryId: string, noteId: string, text: string): Promise<Entry> {
    return this.exclusive(() =>
      this.changeNotes(entryId, (notes, t) => {
        const clean = cleanNote(text);
        if (!notes.some((n) => n.id === noteId && !n.deleted)) throw new Error('That note no longer exists.');
        return notes.map((n) => (n.id === noteId ? { id: n.id, text: clean, createdAt: n.createdAt, updatedAt: t } : n));
      }),
    );
  }

  /** Deletes a note (kept as an empty marker so the deletion reaches other devices). */
  deleteNote(entryId: string, noteId: string): Promise<Entry> {
    return this.exclusive(() =>
      this.changeNotes(entryId, (notes, t) =>
        notes.map((n) => (n.id === noteId ? { id: n.id, text: '', createdAt: n.createdAt, updatedAt: t, deleted: true as const } : n)),
      ),
    );
  }

  private async changeNotes(entryId: string, change: (notes: Note[], t: number) => Note[]): Promise<Entry> {
    const existing = this.get(entryId);
    if (!existing) throw new Error('That entry no longer exists.');
    const list = this.requireTier(existing.tier);
    const t = Math.max(this.now(), existing.updatedAt + 1, ...existing.notes.map((n) => n.updatedAt + 1));
    const updated: Entry = { ...existing, notes: change(existing.notes, t), updatedAt: t };
    this.entries[existing.tier] = list.map((e) => (e.id === entryId ? updated : e));
    await this.persist([existing.tier]);
    return updated;
  }

  /**
   * Keeps a document with an item: locks it with its own key, stores the locked
   * file on this device (to be copied to Drive), and lists it on the item.
   */
  addAttachment(entryId: string, file: { name: string; mime: string; bytes: Uint8Array<ArrayBuffer> }): Promise<Entry> {
    return this.exclusive(async () => {
      const existing = this.get(entryId);
      if (!existing) throw new Error('That entry no longer exists.');
      if (file.bytes.length > MAX_ATTACHMENT_BYTES) {
        throw new Error(`That file is too big. Documents can be up to ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB.`);
      }
      if (existing.attachments.filter((a) => !a.deleted).length >= MAX_ATTACHMENTS) {
        throw new Error(`An item can hold up to ${MAX_ATTACHMENTS} documents. Please delete one first.`);
      }
      this.requireTier(existing.tier);
      const id = newId();
      const locked = await lockAttachment(file.bytes, this.file.vaultId, id);
      await keepLockedFile(this.store, id, locked.text, true);
      const name = file.name.trim().slice(0, 300) || 'Document';
      return this.changeAttachments(entryId, (list, t) => [
        ...list,
        { id, name, mime: file.mime.slice(0, 200), size: file.bytes.length, key: locked.key, addedAt: t, updatedAt: t },
      ]);
    });
  }

  /** True if the locked file for this document is on this device. */
  async hasAttachmentFile(attachmentId: string): Promise<boolean> {
    return (await readLockedFile(this.store, attachmentId)) !== null;
  }

  /** Opens a document. Returns null if its locked file hasn't reached this device yet. */
  async openAttachment(entryId: string, attachmentId: string): Promise<Uint8Array<ArrayBuffer> | null> {
    const entry = this.get(entryId);
    const att = entry?.attachments.find((a) => a.id === attachmentId && !a.deleted);
    if (!att) throw new Error('That document no longer exists.');
    const text = await readLockedFile(this.store, att.id);
    if (text === null) return null;
    return unlockAttachment(text, att.key, this.file.vaultId, att.id);
  }

  /** Deletes a document (kept as a marker so the deletion syncs; the locked file goes). */
  deleteAttachment(entryId: string, attachmentId: string): Promise<Entry> {
    return this.exclusive(async () => {
      const updated = await this.changeAttachments(entryId, (list, t) =>
        list.map((a) =>
          a.id === attachmentId
            ? { id: a.id, name: '', mime: '', size: 0, key: '', addedAt: a.addedAt, updatedAt: t, deleted: true as const }
            : a,
        ),
      );
      await dropLockedFile(this.store, attachmentId);
      return updated;
    });
  }

  private async changeAttachments(entryId: string, change: (list: Attachment[], t: number) => Attachment[]): Promise<Entry> {
    const existing = this.get(entryId);
    if (!existing) throw new Error('That entry no longer exists.');
    const list = this.requireTier(existing.tier);
    const t = Math.max(this.now(), existing.updatedAt + 1, ...existing.attachments.map((a) => a.updatedAt + 1));
    const updated: Entry = { ...existing, attachments: change(existing.attachments, t), updatedAt: t };
    this.entries[existing.tier] = list.map((e) => (e.id === entryId ? updated : e));
    await this.persist([existing.tier]);
    return updated;
  }

  /** The vault's id (for locking documents). */
  get vaultId(): Uint8Array<ArrayBuffer> {
    return this.file.vaultId;
  }

  remove(id: string): Promise<void> {
    return this.exclusive(() => this.removeNow(id));
  }

  private async removeNow(id: string): Promise<void> {
    const existing = this.get(id);
    if (!existing) return;
    const list = this.requireTier(existing.tier);
    const t = Math.max(this.now(), existing.updatedAt + 1);
    this.entries[existing.tier] = list.map((e) =>
      e.id === id ? tombstone(id, existing.tier, existing.createdAt, t) : e,
    );
    await this.persist([existing.tier]);
    // Its documents go too, here and (at the next sync) in Drive.
    for (const a of existing.attachments) if (!a.deleted) await dropLockedFile(this.store, a.id);
  }

  /** Replace a tier's entries wholesale. Sync only, and only inside exclusive(). */
  async replaceTier(tier: Tier, entries: Entry[]): Promise<void> {
    this.requireTier(tier);
    this.entries[tier] = entries;
    await this.persist([tier], false);
  }

  /** Opens a tier of another copy of this same vault (e.g. the Drive copy) with our key. */
  async readOtherCopy(other: VaultFile, tier: Tier): Promise<Entry[]> {
    const key = this.keys[tier];
    if (!key) throw new Error(`The ${tier} section is locked.`);
    return parseSection(await readSection(other, tier, key), tier);
  }

  /** True if the other file is a copy of this same vault (same random vault id). */
  isSameVault(other: VaultFile): boolean {
    return sameVaultId(this.file, other);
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
    if (notify) await this.options.onSaved?.(tiers);
  }
}
