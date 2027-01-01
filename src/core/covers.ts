import type { Media } from './model';

/** Uma capa encontrada pelo nome. A imagem vem de fora e só é guardada quando a pessoa fica com ela. */
export interface Hit { title: string; by?: string; image: string; /** Versão leve, para a lista de resultados. */ thumb?: string; /** Quantas edições tem: com o mesmo nome, vale a obra mais conhecida. */ known?: number }
/** Onde dá para procurar. Fanfic, criativo e coleções próprias ficam com a capa desenhada pelo app. */
export const SEARCH: Record<string, 'book' | 'show' | 'game' | 'music'> = { book: 'book', show: 'show', game: 'game', kpop: 'music', music: 'music' };

const text = (v: unknown, max = 160) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const https = (v: unknown) => { const u = text(v, 600)?.replace(/^http:/, 'https:'); return u?.startsWith('https://') ? u : undefined; };
const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => !!x && typeof x === 'object') : []);
const hit = (title: unknown, image: unknown, by?: unknown): Hit[] => { const t = text(title), i = https(image); return t && i ? [{ title: t, image: i, by: text(by) }] : []; };
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
type Raw = Record<string, unknown> | undefined;

/** A edição em português vem antes da obra, porque o nome e a capa dela são os que a pessoa conhece. */
export const fromOpenLibrary = (d: Raw): Hit[] => rows(d?.docs).flatMap((b) => {
  const by = Array.isArray(b.author_name) ? b.author_name[0] : undefined, known = typeof b.edition_count === 'number' ? b.edition_count : undefined;
  // Edição sem capa fica com a da obra.
  const local = rows((b.editions as Raw)?.docs).slice(0, 1).map((e) => ({ title: e.title, cover_i: typeof e.cover_i === 'number' && e.cover_i > 0 ? e.cover_i : b.cover_i }));
  return [...local, ...(local[0]?.cover_i === b.cover_i && local[0] ? [] : [b])].flatMap((x) => (typeof x.cover_i === 'number' && x.cover_i > 0 ? hit(x.title, `https://covers.openlibrary.org/b/id/${x.cover_i}-L.jpg`, by).map((h) => ({ ...h, thumb: h.image.replace('-L.', '-M.'), known })) : []));
});
/** Cartaz de filme na Wikipédia. A busca traz também atores e diretores: fica quem tem o nome pedido ou um cartaz, que na Wikipédia em português é imagem em pé guardada lá mesmo. */
export const fromWiki = (d: Raw, q: string): Hit[] => rows(Object.values(((d?.query as Raw)?.pages as Raw) ?? {})).sort((a, b) => Number(a.index) - Number(b.index)).flatMap((p) => { const t = text(p.title)?.replace(/\s*\([^)]*\)$/, ''); const i = p.thumbnail as Raw, poster = /\/wikipedia\/pt\//.test(text(i?.source, 600) ?? '') && Number(i?.height) > Number(i?.width) * 1.2; return t && (poster || plain(t).includes(plain(q))) ? hit(t, i?.source) : []; });
export const fromTvmaze = (d: unknown): Hit[] => rows(d).flatMap((r) => { const s = r.show as Raw, i = s?.image as Raw; return hit(s?.name, i?.original ?? i?.medium).map((h) => ({ ...h, thumb: https(i?.medium) })); });
export const fromSteam = (d: Raw): { id: number; title: string }[] => rows(d?.items).flatMap((g) => { const t = text(g.name); return t && typeof g.id === 'number' ? [{ id: g.id, title: t }] : []; });

const famous = (a: Hit, b: Hit) => (b.known ?? 0) - (a.known ?? 0);
/** Um de cada fonte por vez, sem repetir, com os nomes iguais na frente. */
export function blend(q: string, ...lists: Hit[][]): Hit[] {
  const out: Hit[] = [], seen = new Set<string>();
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) for (const l of lists) if (l[i] && !seen.has(l[i].image)) { seen.add(l[i].image); out.push(l[i]); }
  const same = (h: Hit) => plain(h.title) === plain(q);
  return [...out.filter(same).sort(famous), ...out.filter((h) => !same(h))];
}
/** A capa certa sem perguntar: só com o nome igual e, quando há autor dos dois lados, o mesmo autor. Na dúvida, nenhuma. */
export function sure(m: Pick<Media, 'title' | 'creator'>, list: Hit[]): Hit | undefined {
  const want = plain(m.title), who = plain(m.creator ?? '');
  if (!want) return undefined;
  const named = list.filter((h) => plain(h.title) === want || plain(h.title.split(/[:(]/)[0]) === want).sort(famous);
  const by = (h: Hit) => { const b = plain(h.by ?? ''); return !who || !b || b.includes(who) || who.includes(b); };
  const got = named.find((h) => by(h) && plain(h.title) === want) ?? named.find(by);
  // Sem autor, um livro raro ao lado de um muito conhecido pode ser só um nome parecido com a tradução.
  return got?.known && !who && list.some((h) => (h.known ?? 0) > got.known! * 10) ? undefined : got;
}
/** Um número sempre igual para o mesmo texto, bem espalhado. */
export const mixed = (t: string) => { let n = 2166136261; for (const c of t) n = Math.imul(n ^ c.codePointAt(0)!, 16777619); n ^= n >>> 15; n = Math.imul(n, 2246822507); return (n ^ (n >>> 13)) >>> 0; };
const TONES = [0, 1, 2, 3, 4, 6, 7, 8, 9];
/** Cor da capa desenhada e da lombada: sempre a mesma para o mesmo nome. */
export const coverTone = (title: string, turn = 0) => TONES[(mixed(title) + turn) % TONES.length];
