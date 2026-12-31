/** O que uma conta pública do ListenBrainz ouviu. Lido direto pelo aparelho, sem chave. */
export interface Heard { title: string; artist: string; link: string; cover?: string; now?: boolean; at?: string }
export interface Listener { user: string; tracks: Heard[]; top: string[]; error?: 'missing' | 'busy' }
interface Meta { track_name?: string; artist_name?: string; additional_info?: Record<string, unknown>; mbid_mapping?: { caa_id?: number; caa_release_mbid?: string; recording_mbid?: string; url_rels?: { url: string }[] } | null }
export interface Listen { listened_at?: number; track_metadata?: Meta }

const API = 'https://api.listenbrainz.org/1/user/', SPOTIFY = /^https:\/\/open\.spotify\.com\/track\/\w+/, MBID = /^[0-9a-f-]{36}$/;
export const profileOf = (user: string) => `https://listenbrainz.org/user/${encodeURIComponent(user)}/`;
export function heardOf(l: Listen, user: string, now = false): Heard | undefined {
  const t = l.track_metadata, m = t?.mbid_mapping, i = t?.additional_info;
  if (!t?.track_name) return undefined;
  const link = [i?.spotify_id, i?.origin_url, ...(m?.url_rels ?? []).map((u) => u.url)].find((u): u is string => typeof u === 'string' && SPOTIFY.test(u));
  return {
    title: t.track_name, artist: t.artist_name ?? '', link: link ?? (MBID.test(m?.recording_mbid ?? '') ? `https://listenbrainz.org/track/${m!.recording_mbid}/` : profileOf(user)),
    cover: Number.isInteger(m?.caa_id) && MBID.test(m?.caa_release_mbid ?? '') ? `https://coverartarchive.org/release/${m!.caa_release_mbid}/${m!.caa_id}-250.jpg` : undefined,
    now: now || undefined, at: !now && l.listened_at ? new Date(l.listened_at * 1000).toISOString() : undefined,
  };
}
/** Os artistas mais ouvidos nos últimos 7 dias, sem números. */
export function weekOf(list: Listen[], nowMs: number): string[] {
  const n = new Map<string, number>();
  for (const l of list) if ((l.listened_at ?? 0) * 1000 > nowMs - 7 * 86_400_000 && l.track_metadata?.artist_name) n.set(l.track_metadata.artist_name, (n.get(l.track_metadata.artist_name) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([a]) => a);
}
async function get(user: string, what: string): Promise<Listen[]> {
  const r = await fetch(`${API}${encodeURIComponent(user)}/${what}`, { signal: AbortSignal.timeout(15_000), referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error(String(r.status));
  return ((await r.json()) as { payload?: { listens?: Listen[] } }).payload?.listens ?? [];
}
export async function hear(user: string): Promise<Listener> {
  try {
    const list = await get(user, 'listens?count=100'), on = await get(user, 'playing-now').catch(() => []);
    const now = on[0] && heardOf(on[0], user, true), past = list.flatMap((l) => heardOf(l, user) ?? []);
    if (now && past[0]?.title === now.title && past[0].artist === now.artist) past.shift();
    return { user, tracks: [...(now ? [now] : []), ...past].slice(0, 5), top: weekOf(list, Date.now()) };
  } catch (e) { return { user, tracks: [], top: [], error: (e as Error).message === '404' ? 'missing' : 'busy' }; }
}
