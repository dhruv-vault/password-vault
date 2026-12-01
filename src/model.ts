// What one saved item looks like (a login, a card, a licence key, …), and helpers
// for searching and checking entries.

import type { Tier } from './crypto/vault-file';

/** One dated note on an entry. Deleted notes are kept as a marker so the deletion syncs. */
export interface Note {
  id: string;
  text: string;
  createdAt: number;
  updatedAt: number;
  deleted?: true;
}

export const MAX_NOTE_LENGTH = 10_000;
export const MAX_NOTES = 500;

/** The kinds that come with the app. Each starts with its own boxes (see KINDS). */
export type BuiltInKind = 'login' | 'card' | 'license' | 'apikey' | 'id' | 'note';
/**
 * What kind of thing an item is: one of the built-in kinds, or an item type he
 * made himself in Settings (id `c-…`, described by a Def kept in the vault).
 */
export type Kind = BuiltInKind | `c-${string}`;

/** How a field's value is shown: plain, a tappable link, a date, or hidden like a password. */
export type FieldType = 'text' | 'hidden' | 'link' | 'date';
export const FIELD_TYPES: readonly FieldType[] = ['text', 'hidden', 'link', 'date'];

/** One labelled box on an item: either from its kind's starting set, or added by him. */
export interface Field {
  id: string;
  label: string;
  value: string;
  type: FieldType;
}

/**
 * A document kept with an item (a scan, a PDF, a receipt). Only this description
 * lives in the entry; the file itself is locked with its own key (kept here) and
 * stored separately on the device and in Drive. Deleted ones stay as a marker so
 * the deletion syncs.
 */
export interface Attachment {
  id: string;
  name: string;
  mime: string;
  size: number;
  /** The file's own key (base64), readable only inside the unlocked section. */
  key: string;
  addedAt: number;
  updatedAt: number;
  deleted?: true;
}

export const MAX_ATTACHMENTS = 20;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export const MAX_FIELDS = 50;
export const MAX_FIELD_LABEL = 100;
export const MAX_FIELD_VALUE = 10_000;

export interface KindInfo {
  id: Kind;
  /** Made by him in Settings (not built in). */
  custom?: boolean;
  /** One of his item types that he has since removed (old items still show its name). */
  removed?: boolean;
  name: string;
  /** One line on the picker. */
  hint: string;
  /** Logins use the website / username / password boxes. */
  login: boolean;
  /** The boxes a new item of this kind starts with (all can be renamed, emptied or removed). */
  starter: ReadonlyArray<{ label: string; type: FieldType }>;
}

export const KINDS: readonly KindInfo[] = [
  { id: 'login', name: 'Login', hint: 'Website, username and password', login: true, starter: [] },
  {
    id: 'card',
    name: 'Card or membership',
    hint: 'Rewards, frequent flyer, TSA PreCheck, Known Traveler',
    login: false,
    starter: [
      { label: 'Number', type: 'text' },
      { label: 'Name on card', type: 'text' },
      { label: 'Expires', type: 'date' },
      { label: 'Website', type: 'link' },
    ],
  },
  {
    id: 'license',
    name: 'Software license',
    hint: 'License keys and serial numbers',
    login: false,
    starter: [
      { label: 'License key', type: 'hidden' },
      { label: 'Registered email', type: 'text' },
      { label: 'Purchased', type: 'date' },
      { label: 'Download link', type: 'link' },
    ],
  },
  {
    id: 'apikey',
    name: 'API key',
    hint: 'Keys and secrets for online services',
    login: false,
    starter: [
      { label: 'Key', type: 'hidden' },
      { label: 'Secret', type: 'hidden' },
      { label: 'Service link', type: 'link' },
    ],
  },
  {
    id: 'id',
    name: 'ID document',
    hint: 'Passport, driver’s license, Global Entry',
    login: false,
    starter: [
      { label: 'Number', type: 'text' },
      { label: 'Issued by', type: 'text' },
      { label: 'Expires', type: 'date' },
      { label: 'Link', type: 'link' },
    ],
  },
  { id: 'note', name: 'Secure note', hint: 'Anything else, written as notes', login: false, starter: [] },
];

// ---------------------------------------------------------------------------
// His own categories and item types ("defs"). They live inside the locked
// Everyday section, so they're private and sync to every device like entries:
// matched by id, newest change wins, removals kept as a marker.

export const MAX_DEFS = 200;
export const MAX_DEF_NAME = 60;
/** Saved login IDs (usernames / emails) can be as long as an email address. */
export const MAX_LOGIN_ID = 254;
export const MAX_DEF_BOXES = 30;

export interface Def {
  id: string;
  /** category, item type, or a saved login ID (username / email shown as a pill on new items). */
  type: 'category' | 'kind' | 'login';
  name: string;
  /** Item types only: has the website / username / password boxes. */
  login?: boolean;
  /** Item types only: the boxes a new item starts with. */
  starter?: Array<{ label: string; type: FieldType }>;
  updatedAt: number;
  /** Removed. Item types keep their name so items already made still show it. */
  deleted?: true;
}

const CUSTOM_KIND_ID = /^c-[A-Za-z0-9-]{6,80}$/;
const DEF_ID = /^[A-Za-z0-9-]{6,90}$/;

export function newDefId(type: Def['type']): string {
  if (type === 'login') return `lid-${crypto.randomUUID()}`;
  return type === 'kind' ? `c-${crypto.randomUUID()}` : `cat-${crypto.randomUUID()}`;
}

/** Reads his categories and item types defensively. */
export function parseDefs(value: unknown): Def[] {
  if (!Array.isArray(value)) return [];
  const out: Def[] = [];
  const seen = new Set<string>();
  for (const raw of value.slice(0, MAX_DEFS * 3)) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const type = r.type === 'kind' || r.type === 'category' || r.type === 'login' ? r.type : null;
    const id = str(r.id, 100);
    if (!type || seen.has(id) || !(type === 'kind' ? CUSTOM_KIND_ID : DEF_ID).test(id)) continue;
    seen.add(id);
    const name = str(r.name, type === 'login' ? MAX_LOGIN_ID : MAX_DEF_NAME).trim();
    const def: Def = { id, type, name, updatedAt: num(r.updatedAt, 0) };
    if (type === 'kind') {
      def.login = r.login === true;
      def.starter = Array.isArray(r.starter)
        ? r.starter.slice(0, MAX_DEF_BOXES).flatMap((b) => {
            if (!b || typeof b !== 'object') return [];
            const box = b as Record<string, unknown>;
            const label = str(box.label, MAX_FIELD_LABEL).trim();
            return label ? [{ label, type: isFieldType(box.type) ? box.type : ('text' as FieldType) }] : [];
          })
        : [];
    }
    if (r.deleted === true) def.deleted = true;
    if (!def.name && !def.deleted) continue;
    out.push(def);
  }
  return out;
}

let customKinds: KindInfo[] = [];
let customCategories: string[] = [];

/** Tells the app which item types and categories he has made (called whenever they change). */
export function useDefs(defs: readonly Def[]): void {
  customKinds = defs
    .filter((d) => d.type === 'kind')
    .map((d) => ({
      id: d.id as Kind,
      custom: true,
      name: d.name || 'Custom item',
      hint: d.deleted ? '' : describeStarter(d),
      login: d.login === true,
      starter: d.starter ?? [],
      removed: d.deleted === true,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  customCategories = defs
    .filter((d) => d.type === 'category' && !d.deleted)
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}

function describeStarter(d: Def): string {
  const boxes = (d.starter ?? []).map((b) => b.label);
  if (d.login) boxes.unshift('Username and password');
  return boxes.length ? boxes.slice(0, 4).join(', ') : 'Your own item type';
}

/** Every item type to pick from: built in first, then his own (not removed ones). */
export function pickableKinds(): KindInfo[] {
  return [...KINDS, ...customKinds.filter((k) => !k.removed)];
}

/** Every category to pick from: the starting ones, then his own. */
export function allCategories(): string[] {
  const out: string[] = [...CATEGORIES];
  for (const c of customCategories) if (!out.some((x) => x.toLowerCase() === c.toLowerCase())) out.push(c);
  return out;
}

export function kindInfo(kind: Kind): KindInfo {
  return (
    KINDS.find((k) => k.id === kind) ??
    customKinds.find((k) => k.id === kind) ??
    // An item type made on another device that hasn't synced its description yet.
    (CUSTOM_KIND_ID.test(kind) ? { id: kind, custom: true, name: 'Custom item', hint: '', login: false, starter: [] } : KINDS[0])
  );
}

function newFieldId(): string {
  return `f-${crypto.randomUUID()}`;
}

/** A new item's starting boxes for its kind. */
export function starterFields(kind: Kind): Field[] {
  return kindInfo(kind).starter.map((f) => ({ id: newFieldId(), label: f.label, value: '', type: f.type }));
}

export function newField(label = '', type: FieldType = 'text'): Field {
  return { id: newFieldId(), label, value: '', type };
}

export interface Entry {
  id: string;
  /** Older entries have no kind saved: they're logins. */
  kind: Kind;
  name: string;
  website: string;
  username: string;
  password: string;
  /** Extra labelled boxes, in the order shown. */
  fields: Field[];
  /** Dated notes, oldest first, including deletion markers. */
  notes: Note[];
  /** Documents kept with this item, including deletion markers. */
  attachments: Attachment[];
  category: string;
  tier: Tier;
  createdAt: number;
  updatedAt: number;
  /**
   * When he archived it (put it away). Archived items stay locked and synced like
   * any other, but are left out of the main list and search; they show under
   * "Archived". Unarchiving clears it. Changing it counts as a change to the item.
   */
  archivedAt?: number;
  /** Deleted entries are kept as a marker (no details) so the deletion syncs to other devices. */
  deleted?: true;
}

/** What the add/edit form changes. Notes are added, edited and deleted one at a time instead. */
export type EntryFields = Pick<Entry, 'name' | 'website' | 'username' | 'password' | 'category' | 'tier'> &
  Partial<Pick<Entry, 'kind' | 'fields'>>;

/** Documents that haven't been deleted, in the order they were added. */
export function liveAttachments(entry: Pick<Entry, 'attachments'>): Attachment[] {
  return entry.attachments.filter((a) => !a.deleted);
}

/** Reads an item's documents defensively. */
export function parseAttachments(value: unknown): Attachment[] {
  if (!Array.isArray(value)) return [];
  const out: Attachment[] = [];
  const seen = new Set<string>();
  for (const raw of value.slice(0, MAX_ATTACHMENTS * 5)) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const id = str(r.id, 100);
    if (!/^[A-Za-z0-9-]{8,100}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    const updatedAt = num(r.updatedAt, 0);
    const addedAt = num(r.addedAt, updatedAt);
    if (r.deleted === true) {
      out.push({ id, name: '', mime: '', size: 0, key: '', addedAt, updatedAt, deleted: true });
      continue;
    }
    const key = str(r.key, 100);
    if (!key) continue;
    out.push({ id, name: str(r.name, 300) || 'Document', mime: str(r.mime, 200), size: Math.max(0, num(r.size, 0)), key, addedAt, updatedAt });
  }
  return out;
}

/** Notes that haven't been deleted, newest first (how they're shown). */
export function liveNotes(entry: Pick<Entry, 'notes'>): Note[] {
  return entry.notes.filter((n) => !n.deleted).sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1));
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Reads an entry's notes. Older files kept notes as one block of text: that
 * becomes a single note dated when the entry was last changed, with a fixed id
 * so every device converts it the same way.
 */
function parseNotes(value: unknown, entryUpdatedAt: number): Note[] {
  if (typeof value === 'string') {
    const text = value.slice(0, MAX_NOTE_LENGTH);
    return text.trim() ? [{ id: 'n-legacy', text, createdAt: entryUpdatedAt, updatedAt: entryUpdatedAt }] : [];
  }
  if (!Array.isArray(value)) return [];
  const out: Note[] = [];
  const seen = new Set<string>();
  for (const raw of value.slice(0, MAX_NOTES)) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const id = str(r.id, 100);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const updatedAt = num(r.updatedAt, 0);
    const createdAt = num(r.createdAt, updatedAt);
    if (r.deleted === true) out.push({ id, text: '', createdAt, updatedAt, deleted: true });
    else out.push({ id, text: str(r.text, MAX_NOTE_LENGTH), createdAt, updatedAt });
  }
  return out;
}

const isKind = (v: unknown): v is Kind => typeof v === 'string' && (KINDS.some((k) => k.id === v) || CUSTOM_KIND_ID.test(v));
const isFieldType = (v: unknown): v is FieldType => typeof v === 'string' && (FIELD_TYPES as readonly string[]).includes(v);

/** Reads an item's extra boxes defensively. */
export function parseFields(value: unknown): Field[] {
  if (!Array.isArray(value)) return [];
  const out: Field[] = [];
  const seen = new Set<string>();
  for (const raw of value.slice(0, MAX_FIELDS)) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const id = str(r.id, 100);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label: str(r.label, MAX_FIELD_LABEL), value: str(r.value, MAX_FIELD_VALUE), type: isFieldType(r.type) ? r.type : 'text' });
  }
  return out;
}

/** Starting categories (his to change later). */
export const CATEGORIES = ['Money', 'Email', 'Shopping', 'Entertainment', 'Work', 'Home', 'Other'] as const;

export const SECTION_VERSION = 1;

export interface SectionContents {
  v: typeof SECTION_VERSION;
  entries: Entry[];
  /** His own categories and item types (Everyday section only). Older files have none. */
  defs?: Def[];
}

export function emptySection(): SectionContents {
  return { v: SECTION_VERSION, entries: [] };
}

function str(value: unknown, max = 10_000): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

/** Reads a decrypted section defensively, dropping anything malformed. */
export function parseSection(data: unknown, tier: Tier): Entry[] {
  if (!data || typeof data !== 'object' || !Array.isArray((data as SectionContents).entries)) return [];
  const out: Entry[] = [];
  const seen = new Set<string>();
  for (const raw of (data as SectionContents).entries) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as unknown as Record<string, unknown>;
    const id = str(r.id, 100);
    if (!id || seen.has(id)) continue;
    const updatedAt = typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : 0;
    const createdAt = typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : updatedAt;
    seen.add(id);
    if (r.deleted === true) {
      out.push(tombstone(id, tier, createdAt, updatedAt));
      continue;
    }
    const entry: Entry = {
      id,
      kind: isKind(r.kind) ? r.kind : 'login',
      name: str(r.name, 500),
      website: str(r.website, 2000),
      username: str(r.username, 1000),
      password: str(r.password, 2000),
      fields: parseFields(r.fields),
      notes: parseNotes(r.notes, updatedAt),
      attachments: parseAttachments(r.attachments),
      category: str(r.category, 100),
      tier,
      createdAt,
      updatedAt,
    };
    const archivedAt = num(r.archivedAt, 0);
    if (archivedAt > 0) entry.archivedAt = archivedAt;
    out.push(entry);
  }
  return out;
}

export function tombstone(id: string, tier: Tier, createdAt: number, updatedAt: number): Entry {
  return {
    id,
    kind: 'login',
    name: '',
    website: '',
    username: '',
    password: '',
    fields: [],
    notes: [],
    attachments: [],
    category: '',
    tier,
    createdAt,
    updatedAt,
    deleted: true,
  };
}

export function cleanFields(fields: EntryFields): EntryFields & Pick<Entry, 'kind' | 'fields'> {
  const kind = isKind(fields.kind) ? fields.kind : 'login';
  const extra = parseFields(fields.fields ?? [])
    .map((f) => ({ ...f, label: f.label.trim().replace(/\s+/g, ' '), value: f.type === 'hidden' ? f.value : f.value.trim() }))
    .filter((f) => f.label || f.value)
    .map((f) => ({ ...f, label: f.label || 'Field' }));
  return {
    kind,
    fields: extra,
    name: fields.name.trim().slice(0, 500),
    website: fields.website.trim().slice(0, 2000),
    username: fields.username.trim().slice(0, 1000),
    password: fields.password.slice(0, 2000),
    category: fields.category.trim().slice(0, 100),
    tier: fields.tier === 'important' ? 'important' : 'everyday',
  };
}

/** True if he has archived (put away) this item. */
export function isArchived(e: Pick<Entry, 'archivedAt'>): boolean {
  return typeof e.archivedAt === 'number' && e.archivedAt > 0;
}

/**
 * Live entries matching the search words (all words must match somewhere), best
 * name matches first, then by name. Archived items are left out, unless
 * `archived` is true, which gives only the archived ones.
 */
export function searchEntries(entries: readonly Entry[], query: string, archived = false): Entry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return entries
    .filter((e) => !e.deleted && isArchived(e) === archived)
    .filter((e) => {
      if (words.length === 0) return true;
      // Hidden fields (keys, secrets) are searched by their label only, like passwords.
      const extra = e.fields.map((f) => (f.type === 'hidden' ? f.label : `${f.label} ${f.value}`)).join(' ');
      const hay = `${e.name} ${e.website} ${e.username} ${e.category} ${kindInfo(e.kind).name} ${extra} ${liveNotes(e).map((n) => n.text).join(' ')}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .map((e) => ({ e, rank: searchRank(e.name, words) }))
    .sort((a, b) => a.rank - b.rank || a.e.name.localeCompare(b.e.name, undefined, { sensitivity: 'base' }))
    .map((x) => x.e);
}

/** Best matches first: names that start with the search, then names that contain it, then the rest. */
function searchRank(name: string, words: string[]): number {
  if (words.length === 0) return 0;
  const n = name.toLowerCase();
  if (n.startsWith(words.join(' ')) || n.split(/\s+/).some((part) => part.startsWith(words[0]))) return 0;
  if (words.every((w) => n.includes(w))) return 1;
  return 2;
}

/** What the list's Copy button copies: the password for a login, otherwise the first copyable box. */
export function mainSecret(e: Pick<Entry, 'kind' | 'password' | 'fields'>): { label: string; value: string } | null {
  if (kindInfo(e.kind).login) return e.password ? { label: 'Password', value: e.password } : null;
  // The first copyable box, in the order shown (Number for a card, License key for a licence…).
  const f = e.fields.find((x) => (x.type === 'hidden' || x.type === 'text') && x.value);
  return f ? { label: f.label, value: f.value } : null;
}

/** A file size in words, like "2.4 MB". */
export function sizeInWords(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
