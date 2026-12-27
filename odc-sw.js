/* Our Digital Classroom - offline app shell */
'use strict';
const ODC_CACHE = 'odc-app-shell-v1';
const ODC_SHELL_URLS = ['./', './index.html'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(ODC_CACHE);
    for (const url of ODC_SHELL_URLS) {
      try {
        const response = await fetch(url, {cache: 'reload'});
        if (response && response.ok && response.type !== 'opaque') {
          await cache.put(url, response.clone());
        }
      } catch (_) { /* One URL may not exist on every host configuration. */ }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('odc-app-shell-') && name !== ODC_CACHE)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never cache Supabase/API calls or signed/private content.
  if (/\/rest\/v1\/|\/auth\/v1\/|\/storage\/v1\/|supabase/i.test(url.pathname + url.search)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(ODC_CACHE);
          await cache.put('./', response.clone());
        }
        return response;
      } catch (_) {
        const cache = await caches.open(ODC_CACHE);
        return (await cache.match(request)) || (await cache.match('./index.html')) ||
          (await cache.match('./')) || new Response(
            '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Our Digital Classroom</title></head><body><h2>Our Digital Classroom</h2><p>Open the app once while online to make the homepage available offline.</p></body></html>',
            {headers:{'Content-Type':'text/html; charset=utf-8'}}
          );
      }
    })());
    return;
  }

  // Same-origin static assets: network first, then cache fallback.
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response && response.ok && response.type !== 'opaque') {
        const cache = await caches.open(ODC_CACHE);
        await cache.put(request, response.clone());
      }
      return response;
    } catch (_) {
      const cached = await caches.match(request);
      if (cached) return cached;
      throw new Error('Offline and this resource has not been cached yet.');
    }
  })());
});
