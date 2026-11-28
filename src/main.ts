import './style.css';
import { IndexedDbStore, requestPersistentStorage } from './storage/local-store';
import { App } from './ui/app';

const root = document.getElementById('app');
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
