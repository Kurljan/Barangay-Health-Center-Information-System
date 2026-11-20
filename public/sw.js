/* ==========================================================================
   BHIS Service Worker — Progressive Web App & Offline Fieldwork Engine
   Barangay Kibalabag Health Information System
   ========================================================================== */

const CACHE_NAME = 'bhis-pwa-v6';
const API_CACHE_NAME = 'bhis-api-cache-v1';

const APP_SHELL = [
  '/',
  '/app.html',
  '/index.html',
  '/staff.html',
  '/design-style/bhis-core.css',
  '/design-style/bhis-dashboard.css',
  '/design-style/bhis-clinical.css',
  '/design-style/bhis-mobile.css',
  '/manifest.json',
  '/assets/logo/KibalabagLogo.svg',
  '/js/core/config.js',
  '/js/core/permissions.js',
  '/js/core/api.js',
  '/js/core/auth.js',
  '/js/core/router.js',
  '/js/core/ui.js',
  '/js/core/utils.js',
  '/js/modules/dashboard.js',
  '/js/modules/prenatal.js',
  '/js/modules/immunization.js',
  '/js/modules/immunization-helpers.js',
  '/js/modules/reports.js',
  '/js/modules/settings-audit.js',
  '/js/modules/users.js',
  '/app.js'
];

// Install: Cache App Shell
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(APP_SHELL).catch((err) => {
        console.warn('[PWA SW] Pre-caching some assets failed:', err);
      });
    })
  );
});

// Activate: Clean old caches & claim clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      caches.keys().then((keys) => {
        return Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME && key !== API_CACHE_NAME) {
              return caches.delete(key);
            }
          })
        );
      }),
      self.clients.claim(),
    ])
  );
});

// Fetch Strategy
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Skip cross-origin non-GET requests
  if (req.method !== 'GET') {
    return;
  }

  // 1. API Requests: Network-First with Cache Fallback for offline fieldwork
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(req)
        .then((response) => {
          if (response && response.status === 200) {
            const respClone = response.clone();
            caches.open(API_CACHE_NAME).then((cache) => {
              cache.put(req, respClone);
            });
          }
          return response;
        })
        .catch(async () => {
          // Offline fallback from API cache
          const cached = await caches.match(req);
          if (cached) return cached;
          return new Response(
            JSON.stringify({
              offline: true,
              message: 'You are currently offline in fieldwork mode. Displaying cached records.',
            }),
            {
              headers: { 'Content-Type': 'application/json' },
              status: 200,
            }
          );
        })
    );
    return;
  }

  // 2. SPA Navigations & App Shell HTML / JS / CSS: Network-First so Vercel updates apply immediately
  if (
    url.origin === self.location.origin &&
    (req.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('.html') || url.pathname.endsWith('.js') || url.pathname.endsWith('.css'))
  ) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const respClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(req, respClone);
            });
          }
          return networkResponse;
        })
        .catch(() => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('/app.html') : undefined)))
    );
    return;
  }

  // 3. Other Static Assets: Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then((cachedResponse) => {
      const fetchPromise = fetch(req)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const respClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(req, respClone);
            });
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});

