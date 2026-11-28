// A tiny helper for building screens without a framework.
// Text is always set with textContent, never innerHTML, so entry details can't inject code.

type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | boolean | number | EventListener | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    if (name.startsWith('on') && typeof value === 'function') {
      el.addEventListener(name.slice(2).toLowerCase(), value);
    } else if (name === 'value') {
      // Set as a live property, not an attribute, so the value never appears in the page markup.
      (el as unknown as { value: string }).value = String(value);
    } else if (name === 'class') {
      el.className = String(value);
    } else if (name in el && typeof value !== 'string') {
      (el as unknown as Record<string, unknown>)[name] = value;
    } else {
      el.setAttribute(name, value === true ? '' : String(value));
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    el.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return el;
}

export function clear(el: Element): void {
  while (el.firstChild) el.firstChild.remove();
}

const SVG = 'http://www.w3.org/2000/svg';

function svgEl(tag: string, attrs: Record<string, string>): SVGElement {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

/** A gear outline with 8 rounded-off teeth, worked out once. */
function gearPath(): string {
  const teeth = 8;
  const outer = 10.2;
  const inner = 7.6;
  const pts: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const step = Math.PI / teeth;
    for (const [r, off] of [[inner, -step * 0.62], [outer, -step * 0.32], [outer, step * 0.32], [inner, step * 0.62]] as const) {
      pts.push(`${(12 + r * Math.cos(a + off)).toFixed(2)} ${(12 + r * Math.sin(a + off)).toFixed(2)}`);
    }
  }
  return `M${pts.join(' L')} Z`;
}

const ICONS: Record<string, Array<[string, Record<string, string>]>> = {
  // Thin-line icons in the spirit of the iPhone's own symbols. They take the text colour.
  lock: [
    ['rect', { x: '5', y: '10.5', width: '14', height: '10', rx: '2.6' }],
    ['path', { d: 'M8.2 10.5V7.6a3.8 3.8 0 0 1 7.6 0v2.9' }],
    ['path', { d: 'M12 14.6v2.2' }],
  ],
  gear: [
    ['path', { d: gearPath(), 'stroke-linejoin': 'round' }],
    ['circle', { cx: '12', cy: '12', r: '3.2' }],
  ],
};

/** A small line icon (decorative: the button around it carries the words). */
export function icon(name: keyof typeof ICONS): SVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 24 24',
    width: '1em',
    height: '1em',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    class: `ico ico-${name}`,
  });
  for (const [tag, attrs] of ICONS[name]) svg.append(svgEl(tag, attrs));
  return svg;
}
