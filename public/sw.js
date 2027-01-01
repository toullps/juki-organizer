// Deixa o app abrir sem internet. Os dados ficam no IndexedDB, não aqui.
const CACHE = 'organizador-2027-v2', SHARED = 'juki-compartilhado';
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
    for (const k of await caches.keys()) if (k !== CACHE && k !== SHARED) await caches.delete(k);
    await self.clients.claim();
  })());
});
// Menu Compartilhar do Android: guarda o que chegou neste aparelho e abre a página que pergunta onde pôr.
async function shared(request) {
  try {
    const form = await request.formData(), box = await caches.open(SHARED);
    await Promise.all([box.delete('/texto'), box.delete('/foto')]);
    const words = [...new Set(['title', 'text', 'url'].map((k) => String(form.get(k) || '').trim()).filter(Boolean))];
    const text = words.filter((w, i) => !words.some((x, j) => j !== i && x.includes(w))).join('\n').slice(0, 20000);
    const photo = form.getAll('photo').find((f) => f instanceof File && f.size > 0 && f.type.startsWith('image/'));
    if (text) await box.put('/texto', new Response(text));
    if (photo) await box.put('/foto', new Response(photo, { headers: { 'Content-Type': photo.type } }));
  } catch { /* abre a página mesmo assim, e ela explica */ }
  return Response.redirect('/compartilhar', 303);
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.origin === location.origin && url.pathname === '/compartilhar') { e.respondWith(shared(e.request)); return; }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => {
      // Um arquivo baixado pelo endereço não pode virar a página guardada.
      if (r.ok && /html/.test(r.headers.get('content-type') || '')) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); }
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
// Avisos: o servidor manda na hora marcada, mesmo com o app fechado.
const low = (t) => String(t || '').toLocaleLowerCase('pt-BR').replace(/r\$/g, 'R$$');
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* aviso sem conteúdo */ }
  e.waitUntil(self.registration.showNotification(low(m.title) || 'pearl', {
    body: low(m.body), tag: m.tag || 'aviso', renotify: !m.silent, silent: !!m.silent, lang: 'pt-BR',
    icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', data: { url: m.url || '/' },
    actions: m.ask ? [{ action: 'feito', title: 'feito' }, { action: 'adiar', title: 'daqui a 1 h' }] : [],
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // Só abre páginas do próprio app.
  const url = new URL(e.notification.data?.url || '/', location.origin);
  if (url.origin !== location.origin) return;
  if (e.action) url.searchParams.set('a', e.action);
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (open[0]) { await open[0].focus(); open[0].postMessage({ go: url.pathname + url.search }); return; }
    await self.clients.openWindow(url.href);
  })());
});
