/** Busca de músicas e álbuns. A chave fica só aqui no servidor, e só responde a quem tem conta no app. */
interface Env { SPOTIFY_CLIENT_ID?: string; SPOTIFY_CLIENT_SECRET?: string }
interface Raw { name: string; type: string; artists?: { name: string }[]; external_urls?: { spotify?: string }; images?: { url: string; width: number }[]; album?: { images?: { url: string; width: number }[] } }
export interface Song { type: 'track' | 'album' | 'artist'; title: string; artist: string; image?: string; link: string }
// Endereço e chave pública, os mesmos que o navegador já conhece.
const AUTH = 'https://olqblfpcouvwqsmfloea.supabase.co/auth/v1/user';
export const PUBLIC_KEY = 'sb_publishable_it38Ey928hySnEYgoINWuQ_-MKUO3bP';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

let token: { value: string; until: number } | undefined;
async function keyOf(env: Env): Promise<string> {
  if (token && token.until > Date.now()) return token.value;
  const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', body: 'grant_type=client_credentials', signal: AbortSignal.timeout(8000), headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${btoa(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`)}` } });
  if (!r.ok) throw new Error('chave');
  const d = await r.json() as { access_token: string; expires_in: number };
  token = { value: d.access_token, until: Date.now() + (d.expires_in - 60) * 1000 };
  return token.value;
}
export const songOf = (r: Raw): Song | undefined => {
  const link = r.external_urls?.spotify, pics = [...(r.images ?? r.album?.images ?? [])].sort((a, b) => a.width - b.width);
  if (!link || (r.type !== 'track' && r.type !== 'album' && r.type !== 'artist')) return undefined;
  return { type: r.type, title: r.name, artist: r.type === 'artist' ? r.name : (r.artists ?? []).map((a) => a.name).join(', '), image: (pics.find((p) => p.width >= 250) ?? pics[pics.length - 1])?.url, link };
};
export async function onRequestGet({ request, env }: { request: Request; env: Env }): Promise<Response> {
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return json({ error: 'só pelo app' }, 403);
  const auth = request.headers.get('authorization') ?? '', q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 120);
  if (!q) return json({ songs: [] });
  const pasted = q.match(/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album)\/([A-Za-z0-9]+)/);
  try {
    const who = await fetch(AUTH, { headers: { apikey: PUBLIC_KEY, Authorization: auth }, signal: AbortSignal.timeout(8000) });
    if (!auth || !who.ok) return json({ error: 'login' }, 401);
    // Link colado: a página pública do Spotify já conta nome e capa, sem chave.
    if (pasted) {
      const link = `https://open.spotify.com/${pasted[1]}/${pasted[2]}`;
      const o = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(link)}`, { signal: AbortSignal.timeout(8000) });
      if (!o.ok) return json({ error: 'busca' }, 502);
      const d = await o.json() as { title?: string; thumbnail_url?: string };
      return json({ songs: d.title ? [{ type: pasted[1], title: d.title, artist: '', image: d.thumbnail_url, link }] : [] });
    }
    if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) return json({ error: 'chave' }, 503);
    const faces = new URL(request.url).searchParams.get('de') === 'artist';
    const r = await fetch(`https://api.spotify.com/v1/search?${new URLSearchParams({ q, type: faces ? 'artist' : 'track,album', limit: '6', market: 'BR' })}`, { headers: { Authorization: `Bearer ${await keyOf(env)}` }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) { if (r.status === 401) token = undefined; return json({ error: r.status === 429 ? 'limite' : 'busca', status: r.status }, 502); }
    const d = await r.json() as { tracks?: { items: (Raw | null)[] }; albums?: { items: (Raw | null)[] }; artists?: { items: (Raw | null)[] } };
    const list = (l?: { items: (Raw | null)[] }) => (l?.items ?? []).flatMap((x) => (x ? songOf(x) ?? [] : []));
    return json({ songs: [...list(d.tracks), ...list(d.albums), ...list(d.artists)] });
  } catch { return json({ error: 'busca' }, 502); }
}
