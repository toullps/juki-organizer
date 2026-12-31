import type { Day } from './dates';
import { addDays } from './dates';
import { all, type Db, type Wish } from './model';

/** O que dá para saber de um item lendo a página da loja. Usado no app e em functions/api/link.ts. */
export interface PageInfo { title?: string; image?: string; store?: string; cents?: number; /** Preço em outra moeda, só para mostrar. */ abroad?: string }

/* ---------- endereço ---------- */
const JUNK = /^(utm_.*|fbclid|gclid|gad_source|gbraid|wbraid|srsltid|igshid|mc_[ce]id|_ga|ref_?|tag|linkcode|spm|scm|sp_atk|xptdk|matt_.*|tracking_id)$/i;
/** Primeiro endereço de um texto, sem os pedaços que só servem para rastrear. */
export function findLink(text: string): string | undefined {
  const raw = text.match(/https?:\/\/[^\s<>"']+/i)?.[0] ?? text.trim().match(/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|jp|kr|br|shop|store)(?:\.br)?\/\S*$/i)?.[0];
  if (!raw) return undefined;
  try {
    const u = new URL(/^https?:/i.test(raw) ? raw : `https://${raw}`);
    if (!u.hostname.includes('.')) return undefined;
    for (const k of [...u.searchParams.keys()]) if (JUNK.test(k)) u.searchParams.delete(k);
    return u.href;
  } catch { return undefined; }
}
/** O atalho do iPhone abre /wishlist?link=ENDEREÇO sem codificar, então tudo depois de "link=" faz parte dele. */
export function sharedLink(search: string, hash = ''): string | undefined {
  const raw = `${search}${hash}`.match(/[?&]link=(.*)$/s)?.[1];
  if (!raw) return undefined;
  let text = raw;
  if (!/^https?:\/\//i.test(raw)) try { text = decodeURIComponent(raw.replace(/\+/g, ' ')); } catch { /* fica como veio */ }
  return findLink(text);
}
/** Botão da barra de favoritos: manda só as etiquetas do produto da página que a pessoa está vendo. Serve para lojas que bloqueiam a leitura de fora. */
export const grabber = (origin: string) => `javascript:(()=>{const h=[...document.querySelectorAll('meta[property],meta[name^="twitter:"],meta[itemprop],#productTitle,input[name*="customerVisiblePrice"],script[type="application/ld+json"]')].filter(e=>e.tagName!=='SCRIPT'||/Product|Book|VideoGame/.test(e.textContent)).map(e=>e.outerHTML).join('').slice(0,300000);window.open('${origin}/wishlist?link='+encodeURIComponent(location.href)+'#pagina='+encodeURIComponent('<title>'+document.title.replace(/</g,'')+'</title>'+h))})()`;
/** O que veio pelo Compartilhar do iPhone ou pelo botão de favoritos. */
export function arrived(search: string, hash: string): { link: string; html?: string } | undefined {
  const page = hash.match(/^#pagina=(.*)$/s)?.[1];
  const link = sharedLink(search, page === undefined ? hash : '');
  if (!link) return undefined;
  try { return { link, html: page && decodeURIComponent(page) }; } catch { return { link }; }
}
const STORES: [RegExp, string][] = [[/(^|\.)amazon\./, 'Amazon'], [/(^|\.)(mercadolivre|mercadolibre)\./, 'Mercado Livre'], [/(^|\.)(shopee\.|shp\.ee$)/, 'Shopee'], [/(^|\.)(magazineluiza|magalu)\./, 'Magalu'], [/(^|\.)weverse\.io$/, 'Weverse Shop'], [/(^|\.)ktown4u\./, 'Ktown4u'], [/(^|\.)shein\./, 'SHEIN'], [/(^|\.)aliexpress\./, 'AliExpress'], [/(^|\.)kabum\./, 'KaBuM!']];
export function storeName(link: string): string {
  const host = new URL(link).hostname;
  const known = STORES.find(([re]) => re.test(host));
  if (known) return known[1];
  const name = host.replace(/(\.(com|net|org|co|ne|or))?\.[a-z]+$/, '').split('.').pop()!;
  return name.charAt(0).toUpperCase() + name.slice(1);
}
/** Muitas lojas escrevem o nome do produto no endereço. Serve quando a página não deixa ler. */
export function titleFromLink(link: string): string | undefined {
  const parts = new URL(link).pathname.split('/').map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  const best = parts.map((p) => p.replace(/\.(html?|php|aspx?)$/i, '').replace(/-i\.\d+\.\d+$/, '').replace(/^ML[A-Z]-?\d+-/, '').replace(/[-_]+JM$/, '').split(/[-_+\s]+/).filter(Boolean))
    .filter((w) => w.filter((x) => /[a-zà-ú\u3040-\u9fff\uac00-\ud7af]{2,}/i.test(x)).length >= 2).sort((a, b) => b.length - a.length)[0];
  if (!best) return undefined;
  const words = best.filter((x, i) => !(i === best.length - 1 && /^\d{5,}$/.test(x))).join(' ');
  return (words.charAt(0).toUpperCase() + words.slice(1)).slice(0, 140);
}

/* ---------- página ---------- */
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = (s: string) => s.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (all, k: string) => {
  if (k[0] !== '#') return NAMED[k.toLowerCase()] ?? all;
  const n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : Number(k.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
}).replace(/\s+/g, ' ').trim();
const attr = (tag: string, name: string) => { const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return m ? plain(m[1] ?? m[2] ?? m[3]) : undefined; };
/** Página de verificação, de erro ou de login no lugar do produto. */
const WALL = /^(just a moment|um momento|attention required|access denied|acesso negado|robot check|are you a robot|captcha|security check|verifica[çc][ãa]o|error|erro|40[0-9]|50[0-9]|not found|p[áa]gina n[ãa]o encontrada|log ?in|entrar|sign in|fa[çc]a login)\b/i;

/** "1.234,56", "1,234.56", 45.9 e "45" viram centavos. */
export function priceCents(v: unknown): number | undefined {
  const t = String(v ?? '').replace(/[^\d.,]/g, '').replace(/[.,]+$/, '');
  if (!/\d/.test(t)) return undefined;
  const last = Math.max(t.lastIndexOf(','), t.lastIndexOf('.'));
  const tail = t.length - last - 1;
  const cents = last >= 0 && (tail < 3 || (tail > 3 && t.indexOf(t[last]) === last));
  const n = Math.round(Number(cents ? `${t.slice(0, last).replace(/\D/g, '') || 0}.${t.slice(last + 1)}` : t.replace(/\D/g, '')) * 100);
  return Number.isSafeInteger(n) && n > 0 && n < 1e11 ? n : undefined;
}
type Json = Record<string, unknown>;
const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
function products(v: unknown, depth = 0): Json[] {
  if (depth > 6 || !v || typeof v !== 'object') return [];
  if (Array.isArray(v)) return v.flatMap((x) => products(x, depth + 1));
  const o = v as Json;
  if (listOf(o['@type']).some((t) => /(^|\/)(Product|ProductGroup|Book|VideoGame)$/.test(String(t)))) return [o];
  return [o['@graph'], o.mainEntity].flatMap((x) => products(x, depth + 1));
}
const picture = (v: unknown): string | undefined => { const x = listOf(v)[0]; return typeof x === 'string' ? x : x && typeof x === 'object' ? picture((x as Json).url ?? (x as Json).contentUrl) : undefined; };
function offer(p: Json): { price?: unknown; currency?: string } {
  for (const o of [...listOf(p.offers), ...listOf(p.hasVariant).flatMap((x) => listOf((x as Json)?.offers))] as Json[]) {
    if (!o || typeof o !== 'object') continue;
    const spec = listOf(o.priceSpecification)[0] as Json | undefined;
    const price = o.price ?? o.lowPrice ?? spec?.price;
    if (priceCents(price)) return { price, currency: String(o.priceCurrency ?? spec?.priceCurrency ?? '') || undefined };
  }
  return {};
}
/** A página da Amazon tem dezenas de preços (parcela, acessórios, parecidos). Só vale o da caixa de compra; sem ele, melhor nenhum. */
const amazonPrice = (html: string): string | undefined => html.match(/name="items\[0\.base\]\[customerVisiblePrice\]\[amount\]"\s+value="([\d.]+)"/)?.[1]
  ?? html.match(/id="corePrice(?:Display)?_(?:desktop|mobile)_feature_div"[\s\S]{0,2500}?priceToPay([\s\S]{0,600})/)?.[1].replace(/<[^>]*>|\s/g, '').match(/R\$[\d.]+,\d{2}/)?.[0];
export function readPage(html: string, link: string): PageInfo {
  const meta = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\s[^>]*>/gi)) {
    const k = (attr(tag, 'property') ?? attr(tag, 'name') ?? attr(tag, 'itemprop'))?.toLowerCase(), v = attr(tag, 'content');
    if (k && v && !meta.has(k)) meta.set(k, v);
  }
  const p = [...html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)].flatMap((m) => { try { return products(JSON.parse(m[1].trim())); } catch { return []; } })[0] ?? {};
  const host = new URL(link).hostname;
  const amazon = /(^|\.)amazon\./.test(host);
  const site = meta.get('og:site_name');
  const store = site && site.length <= 30 && !STORES.some(([re]) => re.test(host)) ? site : storeName(link);
  const tidy = (t: string | undefined) => {
    const s = t && plain(t.replace(/<[^>]*>/g, ' ')).replace(/^Amazon\.[a-z.]+\s*[:|]\s*/i, '').replace(/\s+[|–—-]\s+[^|–—-]{2,40}$/, (end) => (end.toLowerCase().replace(/[^a-z0-9]/g, '').includes(store.toLowerCase().replace(/[^a-z0-9]/g, '')) || (meta.get('og:site_name') && end.includes(meta.get('og:site_name')!)) ? '' : end));
    return s && !WALL.test(s) && s.toLowerCase() !== store.toLowerCase() && !/^mercado li[bv]re( brasil)?$/i.test(s) && s !== meta.get('og:site_name') ? s.slice(0, 200) : undefined;
  };
  const title = tidy(typeof p.name === 'string' ? p.name : undefined) ?? (amazon ? tidy(html.match(/id="productTitle"[^>]*>([\s\S]*?)<\//)?.[1]) : undefined)
    ?? tidy(meta.get('og:title')) ?? tidy(meta.get('twitter:title')) ?? tidy(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  if (!title) return {};
  const src = picture(p.image) ?? meta.get('og:image:secure_url') ?? meta.get('og:image') ?? meta.get('twitter:image') ?? (amazon ? html.match(/data-old-hires="(https:[^"]+)"/)?.[1] : undefined);
  let image: string | undefined;
  try { const u = src ? new URL(plain(src), link) : undefined; if (u && /^https?:$/.test(u.protocol)) { u.protocol = 'https:'; image = u.href; } } catch { /* sem imagem */ }
  const o = offer(p);
  const price = o.price ?? meta.get('product:sale_price:amount') ?? meta.get('product:price:amount') ?? meta.get('og:price:amount') ?? meta.get('price') ?? (amazon ? amazonPrice(html) : undefined);
  const currency = (o.currency ?? meta.get('product:sale_price:currency') ?? meta.get('product:price:currency') ?? meta.get('og:price:currency') ?? meta.get('pricecurrency') ?? (/\.br$/.test(host) ? 'BRL' : '')).toUpperCase();
  const cents = priceCents(price);
  return { title, image, store, ...(cents && currency === 'BRL' ? { cents } : cents && /^[A-Z]{3}$/.test(currency) ? { abroad: (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency }) } : {}) };
}

/* ---------- tipo ---------- */
/** Primeiro o que fica guardado, depois o nome que aparece. */
export const WISH_TYPES: [string, string][] = [['K-pop', 'Álbuns e photocards'], ['Casa', 'Casa'], ['Roupas', 'Roupas'], ['Presentes', 'Presentes'], ['Livros', 'Livros'], ['Jogos', 'Jogos'], ['Cuidados', 'Cuidados'], ['Eletrônicos', 'Eletrônicos'], ['Outros', 'Outros']];
export const typeName = (k: string) => WISH_TYPES.find(([v]) => v === k)?.[1] ?? k;
const GUESS: [string, RegExp][] = [
  ['K-pop', /\b(k-?pop|photocards?|light ?stick|weverse|ktown4u|álbum|album|mini album|season'?s greetings)\b/i],
  ['Jogos', /\b(nintendo|switch|playstation|ps[45]|xbox|steam|jogo (?:para|de) (?:ps|xbox|nintendo|pc))\b/i],
  ['Livros', /\b(livros?|capa dura|capa comum|editora|mangá|box de livros)\b/i],
  ['Roupas', /\b(vestido|camisetas?|camisa|blusa|saia|calça|casaco|moletom|jaqueta|t[êe]nis|sapato|sandália|bolsa|pijama|shein)\b/i],
  ['Cuidados', /\b(shampoo|condicionador|hidratante|sérum|serum|protetor solar|skincare|perfume|batom|maquiagem|máscara capilar)\b/i],
  ['Casa', /\b(panelas?|lençol|edredom|toalhas?|tapete|cortina|luminária|abajur|almofada|organizador|prateleira|caneca|cadeira|mesa|colchão|travesseiro|cozinha)\b/i],
  ['Eletrônicos', /\b(fone|headphone|teclado|mouse|monitor|celular|iphone|ipad|kindle|notebook|carregador|smart ?tv)\b/i],
];
/** Só quando o nome deixa claro. Na dúvida, fica sem tipo. */
export const guessType = (title: string, link?: string): string | undefined => {
  const text = `${title} ${link ? new URL(link).hostname.replace(/[.-]/g, ' ') : ''}`.replace(/_/g, ' ');
  return GUESS.find(([, re]) => new RegExp(`(?<![\\p{L}\\d])(?:${re.source.replace(/^\\b|\\b$/g, '')})(?![\\p{L}\\d])`, 'iu').test(text))?.[0];
};

/* ---------- esperar antes de comprar ---------- */
export const REST_DAYS = 7;
export const restUntil = (today: Day, days = REST_DAYS): Day | undefined => (days > 0 ? addDays(today, days) : undefined);
const undecided = (w: Wish) => w.status === 'want' || w.status === 'research';
export const isResting = (w: Wish, today: Day) => undecided(w) && !!w.restUntil && w.restUntil > today;
/** Um por vez, o que descansou há mais tempo. Quem já tem reserva já foi decidido. */
export const askAgain = (db: Db, today: Day): Wish | undefined => {
  const saving = new Set(all(db, 'jar').map((j) => j.wishId));
  return all(db, 'wish').filter((w) => undecided(w) && w.restUntil && w.restUntil <= today && !saving.has(w.id)).sort((a, b) => a.restUntil!.localeCompare(b.restUntil!))[0];
};
/** Só completa o que está vazio: o que a pessoa escreveu nunca é trocado. */
export function fillWish(w: Wish, info: PageInfo & { photo?: string }, auto?: string): Partial<Wish> {
  const out: Partial<Wish> = {};
  if (info.title && auto !== undefined && w.title === auto) out.title = info.title;
  if (info.photo && !w.image) out.image = info.photo;
  if (info.store && !w.store) out.store = info.store;
  if (info.cents && !w.cents) out.cents = info.cents;
  if (info.abroad && !w.cents) out.abroad = info.abroad;
  if (!w.category) { const k = guessType(out.title ?? w.title, w.link); if (k) out.category = k; }
  return out;
}
export const sameLink = (db: Db, link: string): Wish | undefined => all(db, 'wish').find((w) => w.link === link && w.status !== 'got' && w.status !== 'removed');
