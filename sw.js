/* Birden service worker — offline-first app shell.
   Strategy:
   - Navigation (the HTML page): network-first, fall back to cached shell when offline.
     Keeps dev iteration fresh when online; makes airplane-mode launch work.
   - Static assets (Leaflet, fonts, Supabase, scripts/styles): stale-while-revalidate.
   - Images (bird photos, map tiles): cache-first, cached on first successful fetch.
   - Everything else (API JSON): straight to network, never cached here (the app
     handles its own data caching in localStorage + IndexedDB).
   Bump CACHE whenever the shell should be force-refreshed. */
const CACHE = 'birden-shell-v103';
const SHELL = ['./', './index.html', './data/avonet-mass.json', './data/traits.json',
  './vendor/fonts.css', './vendor/leaflet/leaflet.css', './vendor/leaflet/leaflet.js',
  './vendor/html2canvas.min.js', './vendor/supabase.js',
  './vendor/fonts/lora-latin-400-normal.woff2', './vendor/fonts/lora-latin-400-italic.woff2',
  './vendor/fonts/lora-latin-600-normal.woff2', './vendor/fonts/lora-latin-600-italic.woff2',
  './vendor/fonts/dm-sans-latin-300-normal.woff2', './vendor/fonts/dm-sans-latin-400-normal.woff2',
  './vendor/fonts/dm-sans-latin-500-normal.woff2', './vendor/fonts/dm-sans-latin-600-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function putInCache(req, res) {
  if (res && (res.ok || res.type === 'opaque')) {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
  }
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  // HTML document / navigation — network-first, cache fallback.
  if (req.mode === 'navigate' || req.destination === 'document') {
    e.respondWith(
      fetch(req)
        .then(res => { putInCache('./index.html', res.clone()); return res; })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  // Images — cache-first (immutable by URL; lets photos/tiles show offline).
  if (req.destination === 'image') {
    e.respondWith(
      caches.match(req).then(cached =>
        cached || fetch(req).then(res => putInCache(req, res)).catch(() => cached)
      )
    );
    return;
  }

  // Static runtime deps (scripts, styles, fonts) — stale-while-revalidate.
  if (['script', 'style', 'font'].includes(req.destination)) {
    e.respondWith(
      caches.match(req).then(cached => {
        const net = fetch(req).then(res => putInCache(req, res)).catch(() => cached);
        return cached || net;
      })
    );
    return;
  }

  // Everything else (API calls) — network only; app degrades gracefully itself.
});
