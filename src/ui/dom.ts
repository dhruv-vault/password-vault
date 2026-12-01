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
  'kind-login': [
    ['circle', { cx: '8', cy: '12', r: '3.6' }],
    ['path', { d: 'M11.6 12H20.5M17.5 12v3M20.5 12v2.4' }],
  ],
  'kind-card': [
    ['rect', { x: '3', y: '5.5', width: '18', height: '13', rx: '2.4' }],
    ['path', { d: 'M3 9.5h18M6.5 14.5h4' }],
  ],
  'kind-license': [
    ['rect', { x: '4.5', y: '3.5', width: '15', height: '17', rx: '2.2' }],
    ['path', { d: 'M8 8h8M8 11.5h8' }],
    ['circle', { cx: '12', cy: '16', r: '1.8' }],
  ],
  'kind-apikey': [
    ['path', { d: 'M8.5 7 4 12l4.5 5M15.5 7 20 12l-4.5 5M13.2 5.5l-2.4 13' }],
  ],
  'kind-id': [
    ['rect', { x: '3', y: '5', width: '18', height: '14', rx: '2.4' }],
    ['circle', { cx: '8.8', cy: '11', r: '2' }],
    ['path', { d: 'M5.8 16c.5-1.6 1.6-2.4 3-2.4s2.5.8 3 2.4M14.5 10h3.5M14.5 13.5h3.5' }],
  ],
  'kind-note': [
    ['path', { d: 'M6 3.5h12a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5Z' }],
    ['path', { d: 'M8 8.5h8M8 12h8M8 15.5h5' }],
  ],
  'kind-custom': [
    ['rect', { x: '4', y: '4', width: '7', height: '7', rx: '1.6' }],
    ['rect', { x: '13', y: '4', width: '7', height: '7', rx: '1.6' }],
    ['rect', { x: '4', y: '13', width: '7', height: '7', rx: '1.6' }],
    ['path', { d: 'M16.5 13.5v6M13.5 16.5h6' }],
  ],
  doc: [
    ['path', { d: 'M7 3.5h6.5L18 8v11.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5v-14A2 2 0 0 1 7 3.5Z' }],
    ['path', { d: 'M13.5 3.5V8H18' }],
    ['path', { d: 'M9 12.5h6M9 15.5h6' }],
  ],
  archive: [
    ['rect', { x: '3.5', y: '4.5', width: '17', height: '4.5', rx: '1.2' }],
    ['path', { d: 'M5 9v9.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V9' }],
    ['path', { d: 'M10 12.5h4' }],
  ],
  star: [['path', { d: 'M12.00 3.40 L14.29 9.44 L20.75 9.76 L15.71 13.81 L17.41 20.04 L12.00 16.50 L6.59 20.04 L8.29 13.81 L3.25 9.76 L9.71 9.44 Z' }]],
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
