import { describe, expect, it } from 'vitest';

// His rule (2026-11-28): the master password must never end up in Safari's
// Keychain or Chrome's password manager. Browsers only offer to save what's
// typed in "password" boxes, so the app has none: its secret boxes are text
// boxes drawn as dots (see SECRET in src/ui/app.ts).
describe('no box the browser would offer to save', () => {
  const sources = Object.entries(
    import.meta.glob<string>('../src/ui/*.ts', { query: '?raw', import: 'default', eager: true }),
  );

  it('reads the screen files', () => {
    expect(sources.some(([f]) => f.endsWith('/app.ts'))).toBe(true);
  });

  it('screens never create a password-type box directly', () => {
    for (const [file, text] of sources) {
      expect(text, file).not.toMatch(/type:\s*'password'/);
      expect(text, file).not.toMatch(/\.type\s*=\s*'password'/);
    }
  });

  it('secret boxes are text boxes drawn as dots, with no Show button', () => {
    const app = sources.find(([f]) => f.endsWith('/app.ts'))![1];
    expect(app).toMatch(/type: CAN_MASK \? 'text' : 'password'/);
    expect(app).not.toMatch(/revealToggle/);
    // The .secret class (the tap-to-show button) strips padding and height, so secret boxes must not carry it.
    expect(app).toMatch(/class: 'masked',/);
    // The dots themselves (input.masked in style.css) are checked in the browser click-through (tests/e2e/app-flow.mjs).
  });
});
