/* ═══════════════════════════════════════════════
   UG QR ATTENDANCE — Service Worker
   Cache-first for static assets.
   Network-first for Firebase.
═══════════════════════════════════════════════ */
const CACHE_NAME  = 'ug-qr-v1';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/main.css',
  '/css/components.css',
  '/css/dark.css',
  '/js/config.js',
  '/js/db.js',
  '/js/modal.js',
  '/js/theme.js',
  '/js/ui.js',
  '/js/auth.js',
  '/js/session.js',
  '/js/admin.js',
  '/js/student.js',
  '/js/app.js',
];

/* ── Install: pre-cache core assets ── */
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

/* ── Activate: delete old caches ── */
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* ── Fetch: cache-first for static, network-first for Firebase ── */
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Always network-first for Firebase and external CDNs
  const networkFirst = [
    'firebase', 'firebaseio.com', 'firebasestorage',
    'googleapis.com', 'gstatic.com', 'cdnjs.cloudflare.com',
    'ug.edu.gh',
  ];
  if (networkFirst.some(h => url.hostname.includes(h))) {
    event.respondWith(
      fetch(request).catch(() =>
        new Response('{}', { headers: { 'Content-Type': 'application/json' } })
      )
    );
    return;
  }

  // Cache-first for everything else
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(response => {
        if (response.ok && request.method === 'GET') {
          caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
        }
        return response;
      }).catch(() => caches.match('/index.html'));
    })
  );
});
