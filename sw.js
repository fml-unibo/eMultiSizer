/*
 * sw.js - offline use of eMultiSizer. The first visit stores the whole site
 * (a couple of hundred kB); later visits are served from the browser storage
 * and updated in the background, so a new version shows at the next visit.
 * Bump CACHE when the list of FILES changes. Both the first download and the
 * refresh bypass the HTTP cache of the browser (GitHub Pages keeps files 10 min):
 * otherwise a new page could be stored with an old stylesheet or script.
 */
'use strict';
const CACHE = 'emultisizer-10';
const FILES = [
  './', 'index.html', 'validation.html', 'cite.html', 'manifest.webmanifest', 'LICENSE', 'CITATION.cff',
  'src/config.js', 'src/numeric.js', 'src/multisizer.js', 'src/plot.js', 'src/chrome.js', 'src/app.js', 'src/validation-page.js', 'src/style.css',
  'assets/logo_lab.svg', 'assets/logo_lab_light.svg',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/icon-maskable-512.png', 'assets/icons/apple-touch-icon.png',
  'assets/fonts/ibm-plex-sans-latin.woff2', 'assets/fonts/ibm-plex-serif-latin-400.woff2', 'assets/fonts/ibm-plex-mono-latin-400.woff2', 'assets/fonts/ibm-plex-mono-latin-500.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('emultisizer-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// stale-while-revalidate: answer from the storage at once, refresh it from the network
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res && res.ok && res.type === 'basic') c.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const res = await net;
    return res || (req.mode === 'navigate' ? c.match('index.html') : Response.error());
  }));
});
