import { describe, expect, it } from 'vitest';
import { type Entry, tombstone } from '../../src/model';
import { mergeEntries, pickNewer } from '../../src/sync/merge';

function e(id: string, updatedAt: number, over: Partial<Entry> = {}): Entry {
  return {
    id, kind: 'login', fields: [], attachments: [], name: `Entry ${id}`, website: '', username: '', password: `Fake-${id}-${updatedAt}`, notes: [],
    category: '', tier: 'everyday', createdAt: 1, updatedAt, ...over,
  };
}
const ids = (list: Entry[]) => list.map((x) => x.id).sort();

describe('merging two copies', () => {
  it('keeps entries that only one side has (nothing is lost)', () => {
    const r = mergeEntries([e('a', 1), e('b', 1)], [e('b', 1), e('c', 1)]);
    expect(ids(r.merged)).toEqual(['a', 'b', 'c']);
    expect(r.localChanged).toBe(true);
    expect(r.remoteChanged).toBe(true);
  });

  it('the most recent edit of the same entry wins', () => {
    const r = mergeEntries([e('a', 5, { password: 'phone' })], [e('a', 9, { password: 'mac' })]);
    expect(r.merged[0].password).toBe('mac');
    expect(r.localChanged).toBe(true);
    expect(r.remoteChanged).toBe(false);
  });

  it('a newer deletion beats an older edit', () => {
    const r = mergeEntries([e('a', 5)], [tombstone('a', 'everyday', 1, 6)]);
    expect(r.merged[0].deleted).toBe(true);
  });

  it('a newer edit beats an older deletion (entry comes back)', () => {
    const r = mergeEntries([tombstone('a', 'everyday', 1, 6)], [e('a', 7)]);
    expect(r.merged[0].deleted).toBeUndefined();
  });

  it('at exactly the same moment, deletion wins, and both devices agree', () => {
    expect(pickNewer(e('a', 5), tombstone('a', 'everyday', 1, 5)).deleted).toBe(true);
    expect(pickNewer(tombstone('a', 'everyday', 1, 5), e('a', 5)).deleted).toBe(true);
    const x = e('a', 5, { password: 'x' });
    const y = e('a', 5, { password: 'y' });
    expect(pickNewer(x, y)).toBe(pickNewer(y, x));
  });

  it('merging is the same in either direction, and merging again changes nothing', () => {
    const left = [e('a', 3), e('b', 8), tombstone('c', 'everyday', 1, 4), e('d', 2)];
    const right = [e('a', 6), e('b', 2), e('c', 3), e('e', 1)];
    const lr = mergeEntries(left, right).merged;
    const rl = mergeEntries(right, left).merged;
    expect(lr).toEqual(rl);
    const again = mergeEntries(lr, rl);
    expect(again.localChanged).toBe(false);
    expect(again.remoteChanged).toBe(false);
  });

  it('identical copies report no changes', () => {
    const r = mergeEntries([e('a', 1)], [e('a', 1)]);
    expect(r.localChanged || r.remoteChanged).toBe(false);
  });

  it('never loses an entry over many random two-device histories', () => {
    let seed = 42;
    const rand = (n: number) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n);
    for (let run = 0; run < 300; run++) {
      const left: Entry[] = [];
      const right: Entry[] = [];
      const all = new Set<string>();
      for (let i = 0; i < 8; i++) {
        const id = `id${rand(10)}`;
        all.add(id);
        const side = rand(3);
        const make = () => (rand(4) === 0 ? tombstone(id, 'everyday', 1, rand(20)) : e(id, rand(20)));
        if (side !== 1 && !left.some((x) => x.id === id)) left.push(make());
        if (side !== 0 && !right.some((x) => x.id === id)) right.push(make());
      }
      const { merged } = mergeEntries(left, right);
      const present = new Set([...left, ...right].map((x) => x.id));
      expect(new Set(merged.map((x) => x.id))).toEqual(present);
      for (const m of merged) {
        const versions = [...left, ...right].filter((x) => x.id === m.id);
        expect(m.updatedAt).toBe(Math.max(...versions.map((v) => v.updatedAt)));
      }
    }
  });
});
