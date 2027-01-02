/* ==========================================================================
   AI Web Service Worker — App Shell Offline Support & Fresh Updates
   ========================================================================== */

const CACHE_NAME = 'ai-web-shell-v25';
const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css?v=25',
  './pwa.js?v=25',
  './core.js?v=25',
  './calendar.js?v=25',
  './markets.js?v=25',
  './signals.js?v=25',
  './feeds.js?v=25',
  './vault.js?v=25',
  './ai-chat.js?v=25',
  './manifest.webmanifest?v=25',
  './icons/icon.svg?v=14',
  './icons/icon-192.png?v=14',
  './icons/icon-512.png?v=14',
  './icons/apple-touch-icon.png?v=14',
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
