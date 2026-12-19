/* Pebbles service worker: keeps the app shell in a cache so the page opens offline.
   It never touches localStorage and never caches other sites.

   UPDATES: bump CACHE_VERSION (for example 'pebbles-v1' to 'pebbles-v2') whenever any
   app shell file changes. The new worker installs, activates at once (skipWaiting and
   clients.claim), deletes old pebbles-* caches, and the next load gets the new files. */

const CACHE_VERSION = 'pebbles-v8';

const APP_SHELL = [
  './',
  './index.html',
  './pebbles.css',
  './pebbles.js',
  './logic.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(function (cache) {
        return cache.addAll(APP_SHELL);
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (key) {
          return key.indexOf('pebbles-') === 0 && key !== CACHE_VERSION;
        }).map(function (key) {
          return caches.delete(key);
        }));
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Only same-origin requests inside this app's scope. Other sites are left alone.
  if (url.origin !== self.location.origin) return;
  const scopePath = new URL(self.registration.scope).pathname;
  if (url.pathname.indexOf(scopePath) !== 0) return;

  event.respondWith(
    caches.open(CACHE_VERSION).then(function (cache) {
      // Cache first. For page loads, ignore the query string so start_url variants still match.
      const lookup = request.mode === 'navigate' ? cache.match(request, { ignoreSearch: true }) : cache.match(request);
      return lookup.then(function (cached) {
        if (cached) return cached;
        return fetch(request).then(function (response) {
          if (response && response.ok && response.type === 'basic') {
            cache.put(request, response.clone());
          }
          return response;
        }).catch(function (err) {
          if (request.mode === 'navigate') {
            return cache.match('./index.html');
          }
          throw err;
        });
      });
    })
  );
});
