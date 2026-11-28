import { describe, expect, it } from 'vitest';
import { type Entry, parseSection, searchEntries } from '../src/model';
import { safeWebsiteUrl } from '../src/ui/app';

const base: Entry = {
  id: '1', kind: 'login', fields: [], attachments: [], name: 'Streamflix', website: 'streamflix.example', username: 'pat@example.com',
  password: 'x', notes: [{ id: 'n1', text: 'family plan', createdAt: 1, updatedAt: 1 }], category: 'Entertainment', tier: 'everyday', createdAt: 1, updatedAt: 1,
};

describe('search', () => {
  const list: Entry[] = [
    base,
    { ...base, id: '2', name: 'prairie Bank', website: 'prairiebank.example', category: 'Money', notes: [] },
    { ...base, id: '3', name: 'Gone', deleted: true },
  ];
  it('matches name, website, username, category and notes, ignoring case', () => {
    expect(searchEntries(list, 'STREAM').map((e) => e.id)).toEqual(['1']);
    expect(searchEntries(list, 'money').map((e) => e.id)).toEqual(['2']);
    expect(searchEntries(list, 'family').map((e) => e.id)).toEqual(['1']);
    expect(searchEntries(list, 'pat@').map((e) => e.id)).toEqual(['2', '1']); // sorted by name
  });
  it('needs every word to match', () => {
    expect(searchEntries(list, 'bank prairie').map((e) => e.id)).toEqual(['2']);
    expect(searchEntries(list, 'bank stream')).toEqual([]);
  });
  it('puts entries whose name starts with the search first', () => {
    const more: Entry[] = [
      { ...base, id: 'a', name: 'Abbey Road Studios', notes: [{ id: 'n2', text: 'bank holiday hours', createdAt: 1, updatedAt: 1 }] },
      { ...base, id: 'b', name: 'Bank of the West' },
      { ...base, id: 'c', name: 'Prairie Bank' },
      { ...base, id: 'd', name: 'Snowbank Lodge' },
    ];
    expect(searchEntries(more, 'bank').map((e) => e.id)).toEqual(['b', 'c', 'd', 'a']);
  });
  it('hides deleted entries and sorts by name', () => {
    expect(searchEntries(list, '').map((e) => e.name)).toEqual(['prairie Bank', 'Streamflix']);
  });
});

describe('reading a decrypted section defensively', () => {
  it('drops junk, duplicates and wrong types', () => {
    const out = parseSection(
      { v: 1, entries: [base, base, null, 5, { id: '' }, { id: 'x', name: 42, deleted: true, password: 'leak' }] },
      'everyday',
    );
    expect(out).toHaveLength(2);
    expect(out[1]).toMatchObject({ id: 'x', deleted: true, password: '' });
  });
  it('forces the tier to the section it came from', () => {
    expect(parseSection({ entries: [{ ...base, tier: 'important' }] }, 'everyday')[0].tier).toBe('everyday');
  });
  it('returns nothing for a malformed section', () => {
    expect(parseSection('nope', 'everyday')).toEqual([]);
  });
});

describe('website links', () => {
  it('adds https:// when missing and refuses dangerous links', () => {
    expect(safeWebsiteUrl('streamflix.example')).toBe('https://streamflix.example/');
    expect(safeWebsiteUrl('http://old.example')).toBe('http://old.example/');
    expect(safeWebsiteUrl('javascript:alert(1)')).toBeNull();
    expect(safeWebsiteUrl('data:text/html,hi')).toBeNull();
    expect(safeWebsiteUrl('')).toBeNull();
  });
});
