import { goodCode, readProduct, type Food } from '../../src/core/food';

/** Procura produtos no Open Food Facts, por código de barras ou nome. Só repassa o código ou as palavras: nada sobre quem perguntou. */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': status === 200 ? 'private, max-age=86400' : 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const FIELDS = 'product_name,product_name_pt,brands,nutriments,serving_quantity';
const open = (url: string) => fetch(url, { signal: AbortSignal.timeout(9000), headers: { Accept: 'application/json', 'User-Agent': 'PearlOrganizer/1.0' }, cf: { cacheTtl: 604800, cacheEverything: true } } as RequestInit);

export async function onRequestGet({ request }: { request: Request }): Promise<Response> {
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return json({ error: 'só pelo app' }, 403);
  const ask = new URL(request.url).searchParams, code = ask.get('codigo')?.trim(), words = ask.get('q')?.trim().slice(0, 80);
  try {
    if (code) {
      if (!goodCode(code)) return json({ error: 'codigo' }, 400);
      const res = await open(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`);
      if (res.status === 404) return json({ list: [] });
      if (!res.ok) return json({ error: 'fora' }, 502);
      const food = readProduct((await res.json() as { product?: unknown }).product);
      return json({ list: food ? [food] : [] });
    }
    if (!words) return json({ error: 'vazio' }, 400);
    const res = await open(`https://world.openfoodfacts.org/cgi/search.pl?${new URLSearchParams({ search_terms: words, json: '1', page_size: '24', action: 'process', tagtype_0: 'countries', tag_contains_0: 'contains', tag_0: 'brazil', fields: FIELDS })}`);
    if (!res.ok) return json({ error: 'fora' }, 502);
    const seen = new Set<string>(), list = ((await res.json() as { products?: unknown[] }).products ?? []).map(readProduct).filter((f): f is Food => !!f && !seen.has(f.name) && !!seen.add(f.name)).slice(0, 10);
    return json({ list });
  } catch { return json({ error: 'fora' }, 502); }
}
