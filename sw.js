// Offline app shell for Arful Solitary. The worker precaches every file the
// game needs, serves the shell cache-first, and refreshes entries from the
// network in the background while online — so a freshly published version is
// already in the cache by the next launch, and nothing changes while online.
// Stored game state never goes through here: it lives on the device.

const CACHE = 'arful-solitary-shell-v1';
const SHELL = [
  './',
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './assets/icon.png',
  './src/sky.js',
  './src/main.js',
  './src/rules.js',
  './src/cards.js',
  './src/audio.js',
  './src/ambient.js',
  './src/sparkle.js',
  './src/haptics.js',
  './src/theme.js',
  './src/spider-rules.js',
  './src/spider-ui.js',
  './src/freecell-rules.js',
  './src/freecell-ui.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(SHELL))
  );
  // No skipWaiting: a new version stays in reserve until every open window is
  // closed, then takes over on the next launch.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // never touch other hosts

  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request)
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached); // offline: the cache is the only source
      return cached || network;
    })
  );
});
