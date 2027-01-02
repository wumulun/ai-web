/* ==========================================================================
   AI Web Service Worker — App Shell Offline Support & Fresh Updates
   ========================================================================== */

const CACHE_NAME = 'ai-web-shell-v27';
const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css?v=27',
  './pwa.js?v=27',
  './core.js?v=27',
  './calendar.js?v=27',
  './markets.js?v=27',
  './signals.js?v=27',
  './feeds.js?v=27',
  './vault.js?v=27',
  './ai-chat.js?v=27',
  './manifest.webmanifest?v=27',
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
  if (url.origin !== self.location.origin) return;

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
