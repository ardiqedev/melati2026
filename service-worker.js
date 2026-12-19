const scope = self.registration.scope;
const cachePrefix = 'melati-madya:offline:' + scope + ':';
const cacheName = cachePrefix + 'v2';
const offlinePage = new URL('offline.html', scope);
const offlineIcon = new URL('assets/icons/favicon.png', scope).href;
const appPaths = new Set([new URL(scope).pathname, new URL('index.html', scope).pathname, offlinePage.pathname]);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([
    new Request(offlinePage.href, { cache: 'reload' }),
    new Request(offlineIcon, { cache: 'reload' }),
  ])));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== offlinePage.origin) return;

  if (request.mode === 'navigate' && appPaths.has(url.pathname)) {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(offlinePage.href)) || Response.error();
    }));
    return;
  }

  if (url.href === offlineIcon && request.destination === 'image') {
    event.respondWith(caches.open(cacheName).then(async cache =>
      (await cache.match(offlineIcon)) || fetch(request)));
  }
});
