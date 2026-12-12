/* Service worker: cache app shell. Versi cache ikut APP_VERSION dalam config.js. */
importScripts('config.js');

var CACHE = 'kehadiran-' + APP_VERSION;
var SHELL = [
  './', 'index.html', 'styles.css', 'app.js', 'offline.js', 'importlib.js', 'screens-admin.js', 'screens-kehadiran.js', 'screens-dashboard.js', 'start.js', 'config.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      // cache:'reload' supaya tidak menyalin versi lama daripada cache HTTP pelayar/GitHub Pages
      return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return; // jangan sentuh panggilan API (cross-origin)
  e.respondWith(
    caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) {
        if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
        return res;
      }).catch(function () { return caches.match('index.html'); });
    })
  );
});
