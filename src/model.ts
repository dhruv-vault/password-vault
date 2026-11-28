// What one saved login looks like, and helpers for searching and checking entries.

import type { Tier } from './crypto/vault-file';

export interface Entry {
  id: string;
  name: string;
  website: string;
  username: string;
  password: string;
  notes: string;
  category: string;
  tier: Tier;
  createdAt: number;
  updatedAt: number;
  /** Deleted entries are kept as a marker (no details) so the deletion syncs to other devices. */
  deleted?: true;
}

export type EntryFields = Pick<Entry, 'name' | 'website' | 'username' | 'password' | 'notes' | 'category' | 'tier'>;

/** Starting categories (his to change later). */
export const CATEGORIES = ['Money', 'Email', 'Shopping', 'Entertainment', 'Work', 'Home', 'Other'] as const;

export const SECTION_VERSION = 1;

export interface SectionContents {
  v: typeof SECTION_VERSION;
  entries: Entry[];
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
    out.push({
      id,
      name: str(r.name, 500),
      website: str(r.website, 2000),
      username: str(r.username, 1000),
      password: str(r.password, 2000),
      notes: str(r.notes),
      category: str(r.category, 100),
      tier,
      createdAt,
      updatedAt,
    });
  }
  return out;
}

export function tombstone(id: string, tier: Tier, createdAt: number, updatedAt: number): Entry {
  return {
    id,
    name: '',
    website: '',
    username: '',
    password: '',
    notes: '',
    category: '',
    tier,
    createdAt,
    updatedAt,
    deleted: true,
  };
}

export function cleanFields(fields: EntryFields): EntryFields {
  return {
    name: fields.name.trim().slice(0, 500),
    website: fields.website.trim().slice(0, 2000),
    username: fields.username.trim().slice(0, 1000),
    password: fields.password.slice(0, 2000),
    notes: fields.notes.slice(0, 10_000),
    category: fields.category.trim().slice(0, 100),
    tier: fields.tier === 'important' ? 'important' : 'everyday',
  };
}

/** Live entries matching the search words (all words must match somewhere), best name matches first, then by name. */
export function searchEntries(entries: readonly Entry[], query: string): Entry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return entries
    .filter((e) => !e.deleted)
    .filter((e) => {
      if (words.length === 0) return true;
      const hay = `${e.name} ${e.website} ${e.username} ${e.category} ${e.notes}`.toLowerCase();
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
