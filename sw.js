/* ==========================================================================
   AI Web Service Worker — App Shell Offline Support & Fresh Updates
   ========================================================================== */

const CACHE_NAME = 'ai-web-shell-v30';
const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css?v=30',
  './local-life.css?v=30',
  './pwa.js?v=30',
  './core.js?v=30',
  './calendar.js?v=30',
  './markets.js?v=30',
  './signals.js?v=30',
  './feeds.js?v=30',
  './local-life.js?v=30',
  './vault.js?v=30',
  './ai-chat.js?v=30',
  './manifest.webmanifest?v=30',
  './icons/orbit.svg?v=27',
  './icons/orbit-180.png?v=27',
  './icons/orbit-192.png?v=27',
  './icons/orbit-512.png?v=27',
  './icons/orbit-maskable-512.png?v=27',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin || /\/api\/feeds\/local-life$/.test(url.pathname)) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});
