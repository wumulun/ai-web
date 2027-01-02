/* ==========================================================================
   AI Web Service Worker — Tiered Caching (v32)
   - Navigation / index.html / ./ : Network-First (always picks up new deploys)
   - Versioned static assets (?v=xx): Cache-First (instant cold start on weak nets)
   - Cross-origin & /api/* : bypassed
   ========================================================================== */

const CACHE_NAME = 'ai-web-shell-v32';
const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css?v=32',
  './modals.css?v=32',
  './local-life.css?v=32',
  './pwa.js?v=32',
  './core.js?v=32',
  './calendar.js?v=32',
  './markets.js?v=32',
  './signals.js?v=32',
  './feeds.js?v=32',
  './local-life.js?v=32',
  './vault.js?v=32',
  './ai-chat.js?v=32',
  './manifest.webmanifest?v=32',
  './icons/orbit.svg?v=27',
  './icons/orbit-180.png?v=27',
  './icons/orbit-192.png?v=27',
  './icons/orbit-512.png?v=27',
  './icons/orbit-maskable-512.png?v=27',
];

function isNavigationOrShellEntry(req, url) {
  if (req.mode === 'navigate') return true;
  const path = url.pathname;
  return path === '/' || path.endsWith('/index.html') || path.endsWith('/ai-web/') || path.endsWith('/ai-web');
}

function isVersionedStaticAsset(url) {
  return /\?v=\d+/.test(url.search) || /\.(?:svg|png|jpg|jpeg|webp|woff2?|webmanifest)$/i.test(url.pathname);
}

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
  if (url.pathname.includes('/api/')) return;

  // 1. Navigation / index.html -> Network-First
  if (isNavigationOrShellEntry(req, url)) {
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
    return;
  }

  // 2. Versioned static JS/CSS/icons/manifest -> Cache-First
  if (isVersionedStaticAsset(url)) {
    event.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  // 3. Other same-origin GET -> Network-First fallback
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
