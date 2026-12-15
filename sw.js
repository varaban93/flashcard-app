// Service worker: keeps a copy of the app and its courses so they work offline.
// Strategy: network first. With a connection, every file comes fresh from the server and
// the copy is updated; without one, the copy is used. This way a new version is never
// hidden behind an old copy, and old and new files are never mixed.
// Change CACHE with every version.

const CACHE = 'flashcards-v0.8.0';

const APP_FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/app.js',
  'js/courses.js',
  'js/i18n.js',
  'js/markup.js',
  'js/store.js',
  'js/swipe.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'courses/index.json',
  'img/kind-theory.svg',
  'img/kind-example.svg',
  'img/kind-question.svg',
  'img/kind-all.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      try {
        const response = await fetch(request, { cache: 'no-cache' });
        if (response.ok) cache.put(request, response.clone());
        return response;
      } catch {
        const cached = await cache.match(request, { ignoreSearch: true });
        return cached ?? Response.error();
      }
    }),
  );
});
