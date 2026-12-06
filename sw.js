// Service worker: rende l'app disponibile offline.
// I file dell'app vengono serviti dalla cache e aggiornati in background;
// timers.json prova prima la rete, cosÃ¬ i preset nuovi arrivano subito.
const CACHE = 'clessidra-v8';
const ASSETS = [
  './', 'index.html', 'style.css', 'app.js', 'timers.json', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/anton.woff2', 'fonts/inter.woff2',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function store(req, res) {
  if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  if (new URL(req.url).pathname.endsWith('timers.json')) {
    e.respondWith(fetch(req).then(r => store(req, r)).catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      const net = fetch(req).then(r => store(req, r)).catch(() => hit);
      return hit || net;
    }),
  );
});
