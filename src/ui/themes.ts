// The looks he can pick in Settings. Each one carries its own colours, accent
// and lettering (all defined in style.css under [data-theme='…']).
//
// The choice is remembered on this device only (it's not secret and isn't part
// of the vault), so the Mac and the phone can wear different looks.

export interface Theme {
  id: string;
  name: string;
  description: string;
  /** Colour for the phone's status bar; null = follow the device's light/dark setting. */
  barColor: string | null;
}

export const THEMES: readonly Theme[] = [
  { id: 'plain', name: 'Plain', description: 'White and blue, Apple’s own lettering, like the iPhone’s Settings', barColor: null },
  { id: 'brass', name: 'Brass', description: 'Midnight and brass, classic book lettering, like a bank vault door', barColor: '#0b0f16' },
  { id: 'ledger', name: 'Ledger', description: 'Ivory, ink and oxblood, like a leather-bound bank ledger', barColor: '#f1ebdf' },
  { id: 'signal', name: 'Signal', description: 'Graphite and signal orange, narrow lettering, like a safe’s keypad', barColor: '#141515' },
  { id: 'harbour', name: 'Harbour', description: 'Sky, white and coral, soft and rounded, like a summer harbour', barColor: '#e8f1f8' },
  { id: 'field', name: 'Field', description: 'Forest green and cream, sturdy lettering, like a field notebook', barColor: '#efeadb' },
];

export const DEFAULT_THEME = 'plain';
const KEY = 'vault-theme';

export function findTheme(id: string | null | undefined): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME)!;
}

/** The look saved on this device (Plain if none, or if storage is unavailable). */
export function savedTheme(): Theme {
  try {
    return findTheme(localStorage.getItem(KEY));
  } catch {
    return findTheme(DEFAULT_THEME);
  }
}

/** Puts a look on the page and the phone's status bar, and remembers it. */
export function applyTheme(theme: Theme, remember = true): void {
  document.documentElement.dataset.theme = theme.id;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const media = meta.dataset.media ?? meta.getAttribute('media') ?? '';
    if (!meta.dataset.media) meta.dataset.media = media;
    if (theme.barColor) {
      meta.content = theme.barColor;
      meta.removeAttribute('media');
    } else {
      meta.content = media.includes('dark') ? '#000000' : '#f2f2f7';
      if (media) meta.setAttribute('media', media);
    }
  }
  if (!remember) return;
  try {
    localStorage.setItem(KEY, theme.id);
  } catch {
    /* private browsing: the look just won't be remembered */
  }
}
