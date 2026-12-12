// Service Worker: hält die App offline verfügbar (z. B. wenn die Seite ohne Netz neu geladen wird).
// Strategie: zuerst Netz (damit Updates ankommen), sonst die gespeicherte Version.
const CACHE = 'rundenzaehler-v4';
const FILES = ['./', './index.html', './wall.html', './mosaik.html', './mosaic.js', './nav.js', './mosaik-motiv.png', './sw.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // API-Aufrufe nicht anfassen
  e.respondWith(
    fetch(e.request)
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});
