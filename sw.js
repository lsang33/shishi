const root = new URL(self.registration.scope);
const prefix = 'shishi:' + root.pathname + ':';
const cacheName = prefix + "c0bc4e22d9478ff8";
const urls = new Set(
  [
    './',
    './app.js',
    './time.js',
    './store.js',
    './style.css',
    './manifest.webmanifest',
    './lake.svg',
    './icon-192.png',
    './icon-512.png',
  ].map((path) => new URL(path, root).href)
);
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([...urls])));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        const legacy = root.pathname === '/' && /^shishi-v1\.0\.\d+$/.test(name);
        if (legacy || (name.startsWith(prefix) && name !== cacheName)) await caches.delete(name);
      }
      await clients.claim();
    })()
  );
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  if (url.href === new URL('index.html', root).href) url.href = root.href;
  if (!urls.has(url.href)) return;
  event.respondWith(
    caches
      .open(cacheName)
      .then(async (cache) => (await cache.match(url.href)) || fetch(event.request))
  );
});
