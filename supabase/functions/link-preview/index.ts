// juki · link-preview
// Recebe { url } de uma pessoa logada e devolve nome, foto e preço do produto,
// ou, para fanfics do AO3, título, autoria, fandom, personagens e resumo.
// Crie no Supabase em Edge Functions → Deploy a new function → Via Editor,
// com o nome "link-preview", cole este arquivo inteiro e clique em Deploy.
// Deixe "Verify JWT" ligado: só quem está logado no juki consegue usar.

export interface Preview {
  title?: string;
  image?: string;
  /** centavos */
  price?: number;
  currency?: string;
  site?: string;
  url?: string;
  imageData?: { base64: string; type: string };
  description?: string;
  fic?: FicInfo;
}

export interface FicInfo {
  title?: string;
  authors: string[];
  fandoms: string[];
  characters: string[];
  relationships: string[];
  tags: string[];
  summary?: string;
  words?: number;
  chapters?: string;
  rating?: string;
}

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));

function meta(html: string, ...names: string[]): string | undefined {
  for (const name of names) {
    const esc = name.replace(/[:.]/g, '\\$&');
    const a = html.match(new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${esc}["'][^>]*content=["']([^"']*)["']`, 'i'));
    const b = html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name|itemprop)=["']${esc}["']`, 'i'));
    const v = (a?.[1] ?? b?.[1])?.trim();
    if (v) return decode(v);
  }
  return undefined;
}

/** "1.299,90" | "1299.90" | 1299.9 → centavos */
export function priceToCents(v: unknown): number | undefined {
  if (typeof v === 'number' && isFinite(v)) return Math.round(v * 100);
  if (typeof v !== 'string') return undefined;
  let s = v.replace(/[^\d.,]/g, '');
  if (!s) return undefined;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) s = s.replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isFinite(n) && n > 0 ? Math.round(n * 100) : undefined;
}

function jsonLdProducts(html: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  const visit = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(visit); return; }
    const o = n as Record<string, unknown>;
    const t = o['@type'];
    if (t === 'Product' || (Array.isArray(t) && t.includes('Product'))) out.push(o);
    if (o['@graph']) visit(o['@graph']);
  };
  while ((m = re.exec(html))) {
    try { visit(JSON.parse(m[1].trim())); } catch { /* JSON inválido: ignora */ }
  }
  return out;
}

function offerPrice(offers: unknown): { price?: number; currency?: string } {
  const list = Array.isArray(offers) ? offers : offers ? [offers] : [];
  for (const o of list as Record<string, unknown>[]) {
    const price = priceToCents(o.price ?? o.lowPrice ?? (o.priceSpecification as Record<string, unknown> | undefined)?.price);
    if (price) return { price, currency: (o.priceCurrency as string) ?? undefined };
  }
  return {};
}

const abs = (src: string | undefined, base: string) => {
  if (!src) return undefined;
  try { return new URL(src, base).toString(); } catch { return undefined; }
};

export function parsePreview(html: string, pageUrl: string): Preview {
  const products = jsonLdProducts(html);
  const p = products[0];
  const ldImage = p ? (Array.isArray(p.image) ? p.image[0] : typeof p.image === 'object' && p.image ? (p.image as Record<string, unknown>).url : p.image) : undefined;
  const ld = p ? offerPrice(p.offers) : {};

  const title = (p?.name as string | undefined)?.trim() || meta(html, 'og:title', 'twitter:title') || decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() ?? '') || undefined;
  const image = abs((ldImage as string | undefined) || meta(html, 'og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src') || html.match(/<link[^>]+rel=["']image_src["'][^>]*href=["']([^"']+)["']/i)?.[1], pageUrl);

  let price = ld.price;
  let currency = ld.currency;
  if (!price) {
    price = priceToCents(meta(html, 'product:price:amount', 'og:price:amount', 'price'));
    currency = meta(html, 'product:price:currency', 'og:price:currency', 'priceCurrency') ?? currency;
  }
  if (!price) {
    const ip = html.match(/itemprop=["']price["'][^>]*content=["']([^"']+)["']/i)?.[1];
    price = priceToCents(ip);
  }
  if (!price) {
    // Amazon e lojas parecidas
    const amz = html.match(/class=["']a-offscreen["'][^>]*>\s*R\$\s*([\d.,]+)/i)?.[1];
    price = priceToCents(amz);
    if (price) currency = 'BRL';
  }
  let site = meta(html, 'og:site_name');
  if (!site) { try { site = new URL(pageUrl).hostname.replace(/^www\./, ''); } catch { /* */ } }
  return { title: title ? decode(title) : undefined, image, price, currency: currency ?? (price ? 'BRL' : undefined), site, url: pageUrl };
}

const stripTags = (s: string) => decode(s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p[^>]*>/gi, '\n\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/** Nomes das tags dentro de <dd class="KIND tags">…</dd> numa página do AO3. */
export function ao3Tags(html: string, kind: string): string[] {
  const block = html.match(new RegExp(`<dd[^>]*class="${kind} tags"[^>]*>([\\s\\S]*?)</dd>`, 'i'))?.[1];
  if (!block) return [];
  return [...block.matchAll(/<a[^>]*class="tag"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => stripTags(m[1])).filter(Boolean);
}

export const isAo3 = (u: string) => /(^|\.)archiveofourown\.org$|(^|\.)ao3\.org$/i.test((() => { try { return new URL(u).hostname; } catch { return ''; } })());

/** Lê uma página de obra do AO3. Devolve undefined se não for uma obra (ex.: pede login). */
export function parseAo3(html: string): FicInfo | undefined {
  const titleRaw = html.match(/<h2[^>]*class="title heading"[^>]*>([\s\S]*?)<\/h2>/i)?.[1];
  if (!titleRaw) return undefined;
  const byline = html.match(/<h3[^>]*class="byline heading"[^>]*>([\s\S]*?)<\/h3>/i)?.[1] ?? '';
  const authors = [...byline.matchAll(/<a[^>]*rel="author"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => stripTags(m[1])).filter(Boolean);
  if (!authors.length && /Anonymous/i.test(byline)) authors.push('Anonymous');
  const summaryBlock = html.match(/<div[^>]*class="summary module"[^>]*>[\s\S]*?<blockquote[^>]*class="userstuff"[^>]*>([\s\S]*?)<\/blockquote>/i)?.[1];
  const words = html.match(/<dd[^>]*class="words"[^>]*>([\d.,\s]+)<\/dd>/i)?.[1];
  const chapters = html.match(/<dd[^>]*class="chapters"[^>]*>([\s\S]*?)<\/dd>/i)?.[1];
  return {
    title: stripTags(titleRaw),
    authors,
    fandoms: ao3Tags(html, 'fandom'),
    characters: ao3Tags(html, 'character'),
    relationships: ao3Tags(html, 'relationship'),
    tags: ao3Tags(html, 'freeform'),
    summary: summaryBlock ? stripTags(summaryBlock) : undefined,
    words: words ? Number(words.replace(/\D/g, '')) || undefined : undefined,
    chapters: chapters ? stripTags(chapters).replace(/\s+/g, '') : undefined,
    rating: ao3Tags(html, 'rating')[0],
  };
}

// ---------------------------------------------------------------------------
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

function allowed(u: URL) {
  if (!['http:', 'https:'].includes(u.protocol)) return false;
  const h = u.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || !h.includes('.')) return false;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h.startsWith('[')) return false;
  return true;
}

async function fetchWithLimit(url: string, ms: number, maxBytes: number, accept: string) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
        'Accept': accept,
        'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
      },
    });
    if (!res.ok || !res.body) return { res, bytes: new Uint8Array() };
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    reader.cancel().catch(() => undefined);
    const bytes = new Uint8Array(size);
    let off = 0;
    for (const c of chunks) { bytes.set(c.subarray(0, Math.min(c.length, size - off)), off); off += c.length; if (off >= size) break; }
    return { res, bytes };
  } finally {
    clearTimeout(timer);
  }
}

function toBase64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'use POST' }, 405);
  let target: URL;
  try {
    const { url } = await req.json();
    target = new URL(String(url));
  } catch {
    return json({ error: 'link inválido' }, 400);
  }
  if (!allowed(target)) return json({ error: 'link não permitido' }, 400);
  // AO3: pula o aviso de conteúdo adulto para conseguir ler a obra
  if (isAo3(target.toString()) && /\/works\/\d+/.test(target.pathname)) target.searchParams.set('view_adult', 'true');

  try {
    // O AO3 às vezes demora ou responde "tente de novo" (429/5xx): espera um pouco e tenta outra vez.
    const ao3 = isAo3(target.toString());
    let page = await fetchWithLimit(target.toString(), ao3 ? 12000 : 20000, 2_500_000, 'text/html,application/xhtml+xml');
    if (!ao3 && !page.res.ok && [429, 500, 502, 503, 504, 520, 521, 522, 524, 525].includes(page.res.status)) {
      await new Promise((r) => setTimeout(r, 1500));
      page = await fetchWithLimit(target.toString(), 20000, 2_500_000, 'text/html,application/xhtml+xml');
    }
    if (!page.res.ok) {
      const head = new TextDecoder('utf-8').decode(page.bytes.subarray(0, 20000));
      const blocked = page.res.status === 403 || /cf-chl|Just a moment|challenge-platform/i.test(head);
      return json({ error: blocked ? 'o site bloqueou a leitura automática' : page.res.status === 429 ? 'o site pediu para esperar um pouco' : `o site respondeu ${page.res.status}`, status: page.res.status, url: target.toString() }, 200);
    }
    const html = new TextDecoder('utf-8').decode(page.bytes);
    const finalUrl = page.res.url || target.toString();
    const preview = parsePreview(html, finalUrl);
    preview.description = meta(html, 'og:description', 'twitter:description', 'description');
    if (isAo3(finalUrl)) {
      preview.fic = parseAo3(html);
      if (!preview.fic) return json({ error: /log ?in|users\/login/i.test(finalUrl + html.slice(0, 20000)) ? 'só abre para quem está logado no AO3' : 'não achei a obra nessa página', url: finalUrl }, 200);
      preview.title = preview.fic.title;
      preview.image = undefined; // o AO3 não tem capa, só o logo
    }
    if (preview.image) {
      try {
        const img = await fetchWithLimit(preview.image, 7000, 3_000_000, 'image/avif,image/webp,image/png,image/jpeg,image/*');
        const type = img.res.headers.get('content-type') ?? '';
        if (img.res.ok && type.startsWith('image/') && img.bytes.length > 500 && img.bytes.length < 3_000_000) {
          preview.imageData = { base64: toBase64(img.bytes), type: type.split(';')[0] };
        }
      } catch { /* sem foto: segue */ }
    }
    return json(preview);
  } catch (e) {
    const timeout = e instanceof DOMException && e.name === 'AbortError';
    return json({ error: timeout ? 'o site demorou demais para responder' : 'não consegui abrir o link', detail: String(e) }, 200);
  }
}

// deno-lint-ignore no-explicit-any
const D = (globalThis as any).Deno;
if (D?.serve) D.serve(handle);
