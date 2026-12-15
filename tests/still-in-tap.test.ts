import { afterEach, describe, expect, it, vi } from 'vitest';
import { stillInTap } from '../src/biometric-device';

describe('stillInTap (may Google’s window open after Face ID?)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is yes only while the browser says the tap is still active', () => {
    vi.stubGlobal('navigator', { userActivation: { isActive: true } });
    expect(stillInTap()).toBe(true);
    vi.stubGlobal('navigator', { userActivation: { isActive: false } });
    expect(stillInTap()).toBe(false);
  });

  it('is no on browsers that can’t say, so a phone never shows a blocked-window warning', () => {
    vi.stubGlobal('navigator', {});
    expect(stillInTap()).toBe(false);
  });
});
