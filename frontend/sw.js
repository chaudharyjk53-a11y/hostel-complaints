// service worker: lets the website work like an installed app
const CACHE = 'hostel-v2';

// pages and files to keep on the phone
const FILES = [
  '/', '/index.html', '/student.html', '/admin.html', '/contacts.html',
  '/css/style.css',
  '/js/api.js', '/js/auth.js', '/js/student.js', '/js/admin.js', '/js/contacts.js',
  '/manifest.json', '/icons/icon-192.png', '/icons/icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(FILES);
  }));
  self.skipWaiting();
});

// delete old caches when the version changes
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (names) {
    return Promise.all(names.filter(function (n) { return n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }));
  self.clients.claim();
});

self.addEventListener('fetch', function (event) {
  const url = new URL(event.request.url);

  // never store api data (complaints, logins) and ignore other websites
  if (event.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  // internet first, so new changes show up. If offline, use the saved copy
  event.respondWith(
    fetch(event.request).then(function (response) {
      const copy = response.clone();
      caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
      return response;
    }).catch(function () {
      return caches.match(event.request);
    })
  );
});
