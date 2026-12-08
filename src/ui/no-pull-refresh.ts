/**
 * Stops the phone browser's "pull down to refresh" gesture. A refresh reloads the
 * page, and a reload always locks the vault (nothing readable survives it, on purpose),
 * so an ordinary scroll back to the top was locking him out.
 *
 * CSS `overscroll-behavior: none` (style.css) handles Chrome / Android and newer Safari.
 * This is the fallback for Safari on iPhone, which can still start a refresh from the
 * page itself: a downward drag that begins while the page is already at the top, and
 * isn't inside a box that can still scroll up, is held back. Normal scrolling,
 * scrolling inside boxes, sideways swipes and pinch-zoom are left alone.
 */

/** True when a downward drag of `dy` pixels should be held back. */
export function shouldBlockPull(dy: number, pageTop: number, innerCanScrollUp: boolean, fingers: number): boolean {
  if (fingers !== 1) return false; // pinch-zoom
  if (dy <= 0) return false; // scrolling down the page, or sideways
  if (pageTop > 0) return false; // page isn't at the top yet: a normal scroll up
  return !innerCanScrollUp;
}

/** True if something between `el` and the page itself can still scroll upwards. */
function innerCanScrollUp(el: Element | null): boolean {
  for (let node = el; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
    if (node instanceof HTMLTextAreaElement && node.scrollTop > 0) return true;
    if (node.scrollTop > 0) {
      const oy = getComputedStyle(node).overflowY;
      if (oy === 'auto' || oy === 'scroll') return true;
    }
  }
  return false;
}

export function stopPullToRefresh(win: Window = window): void {
  let startY = 0;
  let startX = 0;
  win.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return;
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
    },
    { passive: true },
  );
  win.addEventListener(
    'touchmove',
    (e) => {
      if (!e.cancelable) return;
      const t = e.touches[0];
      if (!t) return;
      const dy = t.clientY - startY;
      if (Math.abs(t.clientX - startX) > Math.abs(dy)) return; // sideways swipe
      const pageTop = win.scrollY || win.document.documentElement.scrollTop || 0;
      const target = e.target instanceof Element ? e.target : null;
      if (shouldBlockPull(dy, pageTop, innerCanScrollUp(target), e.touches.length)) e.preventDefault();
    },
    { passive: false },
  );
}
