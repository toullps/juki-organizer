import { readPage, storeName, titleFromLink, type PageInfo } from '../../src/core/link';

/** Lê a página de uma loja para a wishlist. Roda no Cloudflare Pages, não guarda nada e só atende o próprio app. */
const MAX_HTML = 3_000_000, MAX_IMAGE = 8_000_000;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

/** Só endereços públicos da internet, nas portas comuns. */
export function allowed(u: URL, own: string): boolean {
  const h = u.hostname.toLowerCase();
  return /^https?:$/.test(u.protocol) && !u.port && !u.username && !u.password && h !== own && h.includes('.')
    && !/^[\d.]+$|[:[\]]/.test(h) && !/\.(local|localhost|internal|lan|home|arpa)$/.test(h);
}
async function open(start: URL, own: string, accept: string): Promise<{ res: Response; url: URL; seen: URL[] }> {
  let url = start;
  const seen: URL[] = [];
  for (let i = 0; i < 6; i++) {
    if (!allowed(url, own)) throw new Error('endereço');
    seen.push(url);
    const res = await fetch(url.href, { redirect: 'manual', signal: AbortSignal.timeout(9000), headers: { Accept: accept, 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.6', 'User-Agent': 'Mozilla/5.0 (compatible; OrganizadorLink/1.0)' } });
    const to = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!to) return { res, url, seen };
    await res.body?.cancel();
    url = new URL(to, url);
  }
  throw new Error('voltas demais');
}
async function read(res: Response, max: number, cut: boolean): Promise<Uint8Array<ArrayBuffer>> {
  const parts: Uint8Array[] = [];
  let size = 0;
  const r = res.body?.getReader();
  while (r) {
    const { done, value } = await r.read();
    if (done) break;
    size += value.length;
    if (size > max) { await r.cancel(); if (!cut) throw new Error('grande demais'); break; }
    parts.push(value);
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const decode = (bytes: Uint8Array, type: string) => {
  const name = type.match(/charset=["']?([\w-]+)/i)?.[1] ?? new TextDecoder('latin1').decode(bytes.subarray(0, 3000)).match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? 'utf-8';
  try { return new TextDecoder(name).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
};

/** Nome, foto e preço de uma página, ou o que o endereço conta quando ela não deixa ler. */
export async function pageInfo(target: URL, own: string): Promise<PageInfo & { read: boolean }> {
  let seen = [target];
  try {
    const got = await open(target, own, 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5');
    seen = got.seen;
    const type = got.res.headers.get('content-type') ?? '';
    if (got.res.ok && /html/i.test(type)) {
      const info = readPage(decode(await read(got.res, MAX_HTML, true), type), got.url.href);
      if (info.title) return { ...info, read: true };
    }
  } catch { /* segue com o que o endereço conta */ }
  const slug = seen.map((u) => titleFromLink(u.href)).find(Boolean);
  return { title: slug, store: storeName(seen[seen.length - 1].href), read: false };
}

export async function onRequestGet({ request }: { request: Request }): Promise<Response> {
  const here = new URL(request.url);
  // O navegador põe este cabeçalho sozinho: outros sites não conseguem usar este endereço.
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return json({ error: 'só pelo app' }, 403);
  let target: URL;
  try { target = new URL(here.searchParams.get('u') ?? ''); } catch { return json({ error: 'endereço' }, 400); }
  if (target.href.length > 3000 || !allowed(target, here.hostname)) return json({ error: 'endereço' }, 400);
  if (here.searchParams.has('img')) {
    try {
      const { res } = await open(target, here.hostname, 'image/webp,image/png,image/jpeg,image/*;q=0.8');
      const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      if (!res.ok || !/^image\/(jpe?g|png|webp|gif|avif)$/.test(type)) return json({ error: 'imagem' }, 422);
      return new Response(await read(res, MAX_IMAGE, false), { headers: { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } });
    } catch { return json({ error: 'imagem' }, 422); }
  }
  return json(await pageInfo(target, here.hostname));
}
