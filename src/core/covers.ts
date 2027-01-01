import type { Media } from './model';

/** Uma capa encontrada pelo nome. A imagem vem de fora e só é guardada quando a pessoa fica com ela. */
export interface Hit { title: string; by?: string; image: string }
/** Onde dá para procurar. Fanfic, criativo e coleções próprias ficam com a capa desenhada pelo app. */
export const SEARCH: Record<string, 'book' | 'show' | 'game' | 'music'> = { book: 'book', show: 'show', game: 'game', kpop: 'music', music: 'music' };

const text = (v: unknown, max = 160) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const https = (v: unknown) => { const u = text(v, 600)?.replace(/^http:/, 'https:'); return u?.startsWith('https://') ? u : undefined; };
const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => !!x && typeof x === 'object') : []);
const hit = (title: unknown, image: unknown, by?: unknown): Hit[] => { const t = text(title), i = https(image); return t && i ? [{ title: t, image: i, by: text(by) }] : []; };
type Raw = Record<string, unknown> | undefined;

export const fromOpenLibrary = (d: Raw): Hit[] => rows(d?.docs).flatMap((b) => (typeof b.cover_i === 'number' && b.cover_i > 0 ? hit(b.title, `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg`, Array.isArray(b.author_name) ? b.author_name[0] : undefined) : []));
/** Livros e filmes da loja da Apple. A miniatura de 100 tem uma irmã maior no mesmo endereço. */
export const fromApple = (d: Raw): Hit[] => rows(d?.results).flatMap((r) => hit(r.trackName ?? r.collectionName, text(r.artworkUrl100, 600)?.replace(/\/\d+x\d+(bb)?(-\d+)?\.(jpg|png)$/, '/600x900bb.jpg'), r.kind === 'feature-movie' ? undefined : r.artistName));
export const fromTvmaze = (d: unknown): Hit[] => rows(d).flatMap((r) => { const s = r.show as Raw, i = s?.image as Raw; return hit(s?.name, i?.original ?? i?.medium); });
export const fromSteam = (d: Raw): { id: number; title: string }[] => rows(d?.items).flatMap((g) => { const t = text(g.name); return t && typeof g.id === 'number' ? [{ id: g.id, title: t }] : []; });

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** Um de cada fonte por vez, sem repetir, com os nomes iguais na frente. */
export function blend(q: string, ...lists: Hit[][]): Hit[] {
  const out: Hit[] = [], seen = new Set<string>();
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) for (const l of lists) if (l[i] && !seen.has(l[i].image)) { seen.add(l[i].image); out.push(l[i]); }
  const same = (h: Hit) => plain(h.title) === plain(q);
  return [...out.filter(same), ...out.filter((h) => !same(h))];
}
/** A capa certa sem perguntar: só com o nome igual e, quando há autor dos dois lados, o mesmo autor. Na dúvida, nenhuma. */
export function sure(m: Pick<Media, 'title' | 'creator'>, list: Hit[]): Hit | undefined {
  const want = plain(m.title), who = plain(m.creator ?? '');
  if (!want) return undefined;
  const named = list.filter((h) => plain(h.title) === want || plain(h.title.split(/[:(]/)[0]) === want);
  const by = (h: Hit) => { const b = plain(h.by ?? ''); return !who || !b || b.includes(who) || who.includes(b); };
  return named.find((h) => by(h) && plain(h.title) === want) ?? named.find(by);
}
/** Um número sempre igual para o mesmo texto, bem espalhado. */
export const mixed = (t: string) => { let n = 2166136261; for (const c of t) n = Math.imul(n ^ c.codePointAt(0)!, 16777619); n ^= n >>> 15; n = Math.imul(n, 2246822507); return (n ^ (n >>> 13)) >>> 0; };
const TONES = [0, 1, 2, 3, 4, 6, 7, 8, 9];
/** Cor da capa desenhada e da lombada: sempre a mesma para o mesmo nome. */
export const coverTone = (title: string) => TONES[mixed(title) % TONES.length];
