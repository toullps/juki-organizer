import { blend, fromOpenLibrary, fromSteam, fromTvmaze, fromWiki, type Hit } from '../../src/core/covers';

/** Procura capas de livros, séries, filmes e jogos pelo nome. Só repassa as palavras: nada sobre quem perguntou. */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': status === 200 ? 'private, max-age=86400' : 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const ask = (url: string, init: RequestInit = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json', 'User-Agent': 'PearlOrganizer/1.0' }, cf: { cacheTtl: 604800, cacheEverything: true } } as RequestInit);
const data = async <T>(url: string): Promise<T> => { const r = await ask(url); if (!r.ok) throw new Error(String(r.status)); return await r.json() as T; };
type Raw = Record<string, unknown>;

const films = async (q: string) => fromWiki(await data<Raw>(`https://pt.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrsearch: `${q} filme`, gsrlimit: '8', prop: 'pageimages', piprop: 'thumbnail', pilicense: 'any', pithumbsize: '500' })}`), q);
const books = async (q: string) => fromOpenLibrary(await data<Raw>(`https://openlibrary.org/search.json?${new URLSearchParams({ q, lang: 'pt', limit: '10', fields: 'title,author_name,cover_i,edition_count,editions,editions.title,editions.cover_i' })}`));
const shows = async (q: string) => fromTvmaze(await data<unknown>(`https://api.tvmaze.com/search/shows?${new URLSearchParams({ q })}`));
async function games(q: string): Promise<Hit[]> {
  const list = fromSteam(await data<Raw>(`https://store.steampowered.com/api/storesearch/?${new URLSearchParams({ term: q, l: 'brazilian', cc: 'BR' })}`)).slice(0, 8);
  // Nem todo jogo tem a capa em pé; aí vale a deitada.
  return Promise.all(list.map(async ({ id, title }) => {
    const base = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/`, tall = `${base}library_600x900.jpg`;
    const ok = await ask(tall, { method: 'HEAD' }).then((r) => r.ok, () => false);
    return { title, image: ok ? tall : `${base}header.jpg` };
  }));
}
export async function onRequestGet({ request }: { request: Request }): Promise<Response> {
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return json({ error: 'só pelo app' }, 403);
  const p = new URL(request.url).searchParams, q = p.get('q')?.trim().slice(0, 100), of = p.get('de');
  if (!q) return json({ error: 'vazio' }, 400);
  const from = of === 'book' ? [books(q)] : of === 'show' ? [shows(q), films(q)] : of === 'game' ? [games(q)] : undefined;
  if (!from) return json({ error: 'tipo' }, 400);
  const got = await Promise.allSettled(from);
  if (got.every((g) => g.status === 'rejected')) return json({ error: 'fora' }, 502);
  return json({ list: blend(q, ...got.map((g) => (g.status === 'fulfilled' ? g.value : []))).slice(0, 12) });
}
