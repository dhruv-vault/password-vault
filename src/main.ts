import './style.css';
import { IndexedDbStore, requestPersistentStorage } from './storage/local-store';
import { App } from './ui/app';
import { applyTheme, savedTheme } from './ui/themes';

// Wear the look chosen on this device before anything is drawn.
applyTheme(savedTheme(), false);

// Refuse to run inside another website's frame (GitHub Pages can't send the header that blocks this).
const framed = window.top !== window.self;
const root = framed ? null : document.getElementById('app');
if (framed) document.body.textContent = 'Vault can only be opened directly, not inside another page.';
// Keep a copy of the app on the device so it opens offline (production builds only).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      /* offline support unavailable; app still works online */
    });
  });
}

if (root) {
  void requestPersistentStorage();
  const app = new App({ root, store: new IndexedDbStore() });
  void app.start().then(() => {
    root.dataset.ready = 'true';
  });
}
