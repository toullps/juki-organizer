/** O que cada conta ouviu por último no Last.fm. A chave fica só aqui, e só responde a quem tem conta no app. */
import { search, type SpotifyEnv } from './musica';
interface Env extends SpotifyEnv { LASTFM_KEY?: string }
interface Raw { name?: string; url?: string; artist?: { '#text'?: string; name?: string }; '@attr'?: { nowplaying?: string }; date?: { uts?: string } }
export interface Heard { title: string; artist: string; link: string; /** Capa e endereço no Spotify. As imagens do Last.fm não podem ser usadas em outros apps. */ cover?: string; listen?: string; now?: boolean; at?: string }
export interface Listener { user: string; tracks: Heard[]; top: string[]; error?: 'hidden' | 'missing' | 'busy' }
// Endereço e chave pública, os mesmos que o navegador já conhece.
const AUTH = 'https://olqblfpcouvwqsmfloea.supabase.co/auth/v1/user', PUBLIC_KEY = 'sb_publishable_it38Ey928hySnEYgoINWuQ_-MKU';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const list = <T>(x?: T | T[]): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
export const heardOf = (r: Raw): Heard | undefined => {
  if (!r.name || !/^https:\/\/www\.last\.fm\//.test(r.url ?? '')) return undefined;
  const uts = Number(r.date?.uts);
  return { title: r.name, artist: r.artist?.['#text'] ?? r.artist?.name ?? '', link: r.url!, now: r['@attr']?.nowplaying === 'true' || undefined, at: uts ? new Date(uts * 1000).toISOString() : undefined };
};

const kept = new Map<string, { until: number; value: Listener }>();
async function ask<T>(key: string, method: string, user: string, extra: Record<string, string>): Promise<T & { error?: number }> {
  const r = await fetch(`https://ws.audioscrobbler.com/2.0/?${new URLSearchParams({ method, user, api_key: key, format: 'json', ...extra })}`, { headers: { 'User-Agent': 'organizador-pessoal/1.0' }, signal: AbortSignal.timeout(8000) });
  return await r.json() as T & { error?: number };
}
async function hear(env: Env, key: string, user: string): Promise<Listener> {
  const id = user.toLowerCase(), old = kept.get(id);
  if (old && old.until > Date.now()) return old.value;
  const [recent, week] = await Promise.all([
    ask<{ recenttracks?: { track?: Raw | Raw[] } }>(key, 'user.getrecenttracks', user, { limit: '5' }),
    ask<{ topartists?: { artist?: { name: string } | { name: string }[] } }>(key, 'user.gettopartists', user, { period: '7day', limit: '3' }).catch(() => undefined),
  ]);
  const value: Listener = recent.error ? { user, tracks: [], top: [], error: recent.error === 17 ? 'hidden' : recent.error === 6 ? 'missing' : 'busy' }
    : { user, tracks: list(recent.recenttracks?.track).flatMap((t) => heardOf(t) ?? []).slice(0, 5), top: list(week?.topartists?.artist).map((a) => a.name) };
  const first = value.tracks[0];
  if (first) {
    const before = old?.value.tracks[0], found = before?.link === first.link ? { image: before.cover, link: before.listen } : await search(env, `${first.title} ${first.artist}`, 'track', 1).then((l) => l[0], () => undefined);
    first.cover = found?.image; first.listen = found?.link;
  }
  if (kept.size > 50) kept.clear();
  if (value.error !== 'busy') kept.set(id, { until: Date.now() + 25_000, value });
  return value;
}
export async function onRequestGet({ request, env }: { request: Request; env: Env }): Promise<Response> {
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return json({ error: 'só pelo app' }, 403);
  const auth = request.headers.get('authorization') ?? '', users = new URL(request.url).searchParams.getAll('u').filter((u) => /^[A-Za-z][\w-]{1,14}$/.test(u)).slice(0, 2);
  try {
    const who = await fetch(AUTH, { headers: { apikey: PUBLIC_KEY, Authorization: auth }, signal: AbortSignal.timeout(8000) });
    if (!auth || !who.ok) return json({ error: 'login' }, 401);
    const key = env.LASTFM_KEY;
    if (!key) return json({ error: 'chave' }, 503);
    return json({ people: await Promise.all(users.map((u) => hear(env, key, u).catch((): Listener => ({ user: u, tracks: [], top: [], error: 'busy' })))) });
  } catch { return json({ error: 'busca' }, 502); }
}
