import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// His rule (2026-11-28): the master password must never end up in Safari's
// Keychain or Chrome's password manager. Browsers only offer to save what's
// typed in "password" boxes, so the app has none: its secret boxes are text
// boxes drawn as dots (see SECRET in src/ui/app.ts).
describe('no box the browser would offer to save', () => {
  const dir = join(__dirname, '..', 'src', 'ui');
  const sources = readdirSync(dir)
    .filter((f) => f.endsWith('.ts'))
    .map((f) => [f, readFileSync(join(dir, f), 'utf8')] as const);

  it('screens never create a password-type box directly', () => {
    for (const [file, text] of sources) {
      expect(text, file).not.toMatch(/type:\s*'password'/);
      expect(text, file).not.toMatch(/\.type\s*=\s*'password'/);
    }
  });

  it('secret boxes are text boxes drawn as dots, with no Show button', () => {
    const app = sources.find(([f]) => f === 'app.ts')![1];
    expect(app).toMatch(/type: CAN_MASK \? 'text' : 'password'/);
    expect(app).not.toMatch(/revealToggle/);
    expect(readFileSync(join(__dirname, '..', 'src', 'style.css'), 'utf8')).toMatch(/input\.masked \{ -webkit-text-security: disc; \}/);
  });
});
