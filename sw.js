const CACHE_NAME = 'portalwali-shell-v51';
const SHELL_ASSETS = [
  './',
  './index.html',
  './api/index.php?action=manifest',
  './assets/css/style.css?v=51',
  './assets/js/surah.js?v=40',
  './assets/js/pageData.js?v=40',
  './assets/js/app.js?v=51',
  './assets/js/monitoring.js?v=51'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  // Data privat dari API tidak pernah di-cache oleh service worker.
  if (url.pathname.includes('/api/')) return;

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && url.origin === self.location.origin) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
