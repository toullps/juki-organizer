// Deixa o app abrir sem internet. Os dados ficam no IndexedDB, não aqui.
const CACHE = 'organizador-2027-v1';
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch('/', { cache: 'no-cache' });
    const html = await page.clone().text();
    await cache.put('/', page);
    const files = [...html.matchAll(/(?:src|href)="(\/(?:assets|icons)\/[^"]+|\/manifest[^"]+)"/g)].map((m) => m[1]);
    for (const css of files.filter((f) => f.endsWith('.css'))) {
      const text = await (await fetch(css)).text();
      files.push(...[...text.matchAll(/url\((\/assets\/[^)]*latin-[^)]*\.woff2)\)/g)].map((m) => m[1]));
    }
    await cache.addAll([...new Set(files)]);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); }
      return r;
    }).catch(() => caches.match('/', { ignoreVary: true })));
    return;
  }
  if (/^\/(assets|icons)\//.test(url.pathname)) {
    e.respondWith(caches.match(e.request, { ignoreVary: true }).then((hit) => hit || fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return r;
    })));
  }
});
