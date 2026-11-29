// Service worker: keeps a copy of the app on the device so it opens with no internet.
// It only ever caches the app's own files. It never sees or stores the vault itself.
// A new version is picked up only when we publish one (the file list below changes).
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = `vault-app-${VERSION}`;

self.addEventListener('install', (event) => {
  // cache: 'reload' makes sure we store the freshly published files, not stale copies.
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))),
  );
});

// The page asks for this only while the vault is locked, so switching never interrupts him.
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('vault-app-') && k !== CACHE).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // never touch Google traffic
  if (request.mode === 'navigate') {
    event.respondWith(caches.match('./index.html', { ignoreVary: true }).then((hit) => hit || fetch(request)));
    return;
  }
  // ignoreVary: a header like "Vary: Origin" must not stop us finding our own cached file offline.
  event.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit || fetch(request)));
});
