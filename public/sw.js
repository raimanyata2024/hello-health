// Offline support for the elder screen.
// It keeps the page, its scripts and the exercise routine on the phone, so the screen opens with no internet.
// Personal health data is NOT kept here: elder.js saves the last answer from the server itself.
const VERSION = 'hh-v1';
const SHELL = [
  '/elder.html', '/elder.css', '/theme.css', '/i18n.js', '/i18n/bn.js', '/i18n/mr.js', '/i18n/te.js', '/i18n/ta.js', '/i18n/gu.js',
  '/common.js', '/reports.js', '/figure.js', '/poseCoach.js', '/exercise.js', '/dash.js', '/offline.js', '/elder.js',
  '/manifest.webmanifest', '/icon-192.png', '/icon-512.png',
];
// Public, not personal: the routine and the body-picture words. Kept so the exercise works offline.
const PUBLIC_API = /^\/api\/(exercises|regions)$/;
const HEAVY = /^\/vendor\//; // the camera coach model: large, so fetched once and kept

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(SHELL.map((url) => cache.add(url).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== VERSION) await caches.delete(key);
    await self.clients.claim();
  })());
});

// Fresh from the network when it answers quickly, otherwise the saved copy. So an update still shows up, and a bad line never hangs the screen.
async function networkFirst(request, ms, key = request) {
  const cache = await caches.open(VERSION);
  const saved = () => cache.match(key, { ignoreSearch: !PUBLIC_API.test(new URL(request.url).pathname) });
  try {
    const live = await Promise.race([fetch(request), new Promise((_, no) => setTimeout(() => no(new Error('slow')), ms))]);
    if (live.ok) cache.put(key, live.clone());
    return live;
  } catch {
    const hit = await saved();
    if (hit) return hit;
    // A slow answer with nothing saved: wait for the real one.
    return fetch(request);
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(request);
  if (hit) return hit;
  const live = await fetch(request);
  if (live.ok) cache.put(request, live.clone());
  return live;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;
  const path = url.pathname;
  if (request.mode === 'navigate') {
    // Only the elder screen is kept for offline. Other pages behave as before.
    if (path === '/elder.html') {
      // The saved copy is kept under one plain address, so the private link (with its code) is never stored.
      event.respondWith(networkFirst(request, 3000, '/elder.html').catch(() => caches.match('/elder.html')));
    }
    return;
  }
  if (HEAVY.test(path)) { event.respondWith(cacheFirst(request)); return; }
  if (PUBLIC_API.test(path)) { event.respondWith(networkFirst(request, 3000)); return; }
  if (path.startsWith('/api/') || path.startsWith('/voice/')) return;
  if (SHELL.includes(path)) event.respondWith(networkFirst(request, 3000));
});
