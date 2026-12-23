// Offline cache for Ant Pixels.
// Network first: when online you always get the newest deploy (and the cache is refreshed);
// when offline, or the network is too slow, the cached copy is used.
const PREFIX = 'antpixels-', CACHE = PREFIX + 'v1';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
const TIMEOUT_MS = 4000;
const ROOT = new URL('./', location.href).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // Other sites on this address share the same caches, so clear only the old ones of this game.
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // Only the game page itself may fill the offline page; other pages on this site (README, images) must not replace it.
  const isGame = url.href.split(/[?#]/)[0] === ROOT || url.href.split(/[?#]/)[0] === ROOT + 'index.html';
  const key = isGame ? './index.html' : req;
  const hit = caches.open(CACHE).then(c => c.match(key, { ignoreSearch: true }));
  const net = fetch(req, { cache: 'no-cache' }).then(async res => {
    // Finished before the worker may stop (see waitUntil below), or iOS can drop the save half way.
    if (!res.ok) return { res };
    const copy = res.clone();
    return { res, saved: caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {}) };
  });
  e.waitUntil(net.then(n => n.saved, () => {}));
  e.respondWith((async () => {
    const cached = await hit;
    if (!cached) return (await net).res;
    const timeout = new Promise(r => setTimeout(() => r(cached), TIMEOUT_MS));
    // Offline, a server error or a wifi login page: play the saved copy.
    return Promise.race([net.then(n => n.res.ok ? n.res : cached, () => cached), timeout]);
  })());
});
