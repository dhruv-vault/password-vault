import './style.css';
import { IndexedDbStore, requestPersistentStorage } from './storage/local-store';
import { App } from './ui/app';
import { applyTheme, savedTheme } from './ui/themes';
import { stopPullToRefresh } from './ui/no-pull-refresh';

// Wear the look chosen on this device before anything is drawn.
applyTheme(savedTheme(), false);

// Refuse to run inside another website's frame (GitHub Pages can't send the header that blocks this).
const framed = window.top !== window.self;
const root = framed ? null : document.getElementById('app');
if (framed) document.body.textContent = 'Vault can only be opened directly, not inside another page.';
if (root) {
  // Scrolling to the top must never refresh the page: a refresh locks the vault.
  stopPullToRefresh();
  void requestPersistentStorage();
  const app: App = new App({ root, store: new IndexedDbStore(), onLocked: () => updater.tryNow() });
  const updater = keepUpToDate(() => app.safeToReload);
  void app.start().then(() => {
    root.dataset.ready = 'true';
    updater.tryNow();
  });
}

/**
 * Keeps a copy of the app on the device so it opens offline (production builds only),
 * and switches to a newly published version by itself, but only while the vault is
 * locked and nothing is typed, so nothing he's doing is ever interrupted.
 */
function keepUpToDate(safe: () => boolean): { tryNow: () => void } {
  let waiting: ServiceWorker | null = null;
  let pendingReload = false;
  const tryNow = () => {
    if (!safe()) return;
    if (pendingReload) location.reload();
    else waiting?.postMessage('skip-waiting');
  };
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return { tryNow };
  const sw = navigator.serviceWorker;
  let controlled = Boolean(sw.controller);
  sw.addEventListener('controllerchange', () => {
    if (!controlled) {
      controlled = true; // first visit: the offline copy just took charge, nothing old to replace
      return;
    }
    if (pendingReload) return;
    pendingReload = true;
    tryNow();
  });
  window.addEventListener('load', () => {
    sw.register('./sw.js', { scope: './' })
      .then((reg) => {
        const watch = (worker: ServiceWorker | null) => {
          if (!worker) return;
          const check = () => {
            if (worker.state === 'installed' && sw.controller) {
              waiting = worker;
              tryNow();
            }
          };
          worker.addEventListener('statechange', check);
          check();
        };
        watch(reg.waiting);
        reg.addEventListener('updatefound', () => watch(reg.installing));
        // Phones keep an installed app paused in memory, so look for a new version on every return.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => {});
        });
      })
      .catch(() => {
        /* offline support unavailable; app still works online */
      });
  });
  return { tryNow };
}
