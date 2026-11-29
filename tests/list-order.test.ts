import { describe, expect, it } from 'vitest';
import { parseListOrder } from '../src/ui/list-order';

describe('list order pills', () => {
  it('keeps a known choice and falls back to A–Z for anything else', () => {
    expect(parseListOrder('kind')).toBe('kind');
    expect(parseListOrder('category')).toBe('category');
    expect(parseListOrder('az')).toBe('az');
    expect(parseListOrder(null)).toBe('az');
    expect(parseListOrder('<script>')).toBe('az');
  });
});
