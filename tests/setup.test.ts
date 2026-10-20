import { describe, expect, it } from 'vitest';

describe('workshop setup', () => {
  it('has the browser crypto toolbox available', () => {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    expect(bytes).toHaveLength(12);
    expect(typeof crypto.subtle.encrypt).toBe('function');
  });
});
