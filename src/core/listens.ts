import { addDays, daysBetween, type Day } from './dates';
import { local } from './us';

/** O que uma conta pública do ListenBrainz ouviu. Lido direto pelo aparelho, sem chave. */
export interface Heard { title: string; artist: string; link: string; cover?: string; now?: boolean; at?: string }
interface Meta { track_name?: string; artist_name?: string; release_name?: string; additional_info?: Record<string, unknown>; mbid_mapping?: { caa_id?: number; caa_release_mbid?: string; recording_mbid?: string; url_rels?: { url: string }[] } | null }
export interface Listen { listened_at?: number; track_metadata?: Meta }

const API = 'https://api.listenbrainz.org/1/user/', SPOTIFY = /^https:\/\/open\.spotify\.com\/track\/\w+/, MBID = /^[0-9a-f-]{36}$/;
export const profileOf = (user: string) => `https://listenbrainz.org/user/${encodeURIComponent(user)}/`;
export function heardOf(l: Listen, user: string, now = false): Heard | undefined {
  const t = l.track_metadata, m = t?.mbid_mapping, i = t?.additional_info;
  if (!t?.track_name) return undefined;
  const link = [i?.spotify_id, i?.origin_url, ...(m?.url_rels ?? []).map((u) => u.url)].find((u): u is string => typeof u === 'string' && (SPOTIFY.test(u) || FMLINK.test(u)));
  return {
    title: t.track_name, artist: t.artist_name ?? '', link: link ?? (MBID.test(m?.recording_mbid ?? '') ? `https://listenbrainz.org/track/${m!.recording_mbid}/` : profileOf(user)),
    cover: Number.isInteger(m?.caa_id) && MBID.test(m?.caa_release_mbid ?? '') ? `https://coverartarchive.org/release/${m!.caa_release_mbid}/${m!.caa_id}-250.jpg` : undefined,
    now: now || undefined, at: !now && l.listened_at ? new Date(l.listened_at * 1000).toISOString() : undefined,
  };
}
/** Só o que o app usa: o histórico fica guardado no aparelho e precisa ser leve. */
export function slim(l: Listen): Listen {
  const t = l.track_metadata, m = t?.mbid_mapping, h = heardOf(l, '');
  return { listened_at: l.listened_at, track_metadata: t && { track_name: t.track_name, artist_name: t.artist_name, release_name: t.release_name, additional_info: h && (SPOTIFY.test(h.link) || FMLINK.test(h.link)) ? { origin_url: h.link } : undefined, mbid_mapping: m && { caa_id: m.caa_id, caa_release_mbid: m.caa_release_mbid, recording_mbid: m.recording_mbid } } };
}
async function get(user: string, what: string): Promise<Listen[]> {
  const r = await fetch(`${API}${encodeURIComponent(user)}/${what}`, { signal: AbortSignal.timeout(15_000), referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error(String(r.status));
  return ((await r.json()) as { payload?: { listens?: Listen[] } }).payload?.listens ?? [];
}
// Serviço público que lê o Last.fm na hora e entrega só a última música.
const LAST = 'https://lastfm-last-played.biancarosa.com.br/', FMLINK = /^https:\/\/www\.last\.fm\/music\//;
export interface LastTrack { name?: string; url?: string; artist?: { '#text'?: string }; date?: { uts?: string }; '@attr'?: { nowplaying?: string } }
export function lastOf(t: LastTrack | undefined, user: string): Heard | undefined {
  const now = t?.['@attr']?.nowplaying === 'true', uts = Number(t?.date?.uts);
  if (!t?.name || (!now && !(uts > 0))) return undefined;
  return { title: t.name, artist: t.artist?.['#text'] ?? '', link: FMLINK.test(t.url ?? '') ? t.url! : `https://www.last.fm/user/${encodeURIComponent(user)}`, now: now || undefined, at: now ? undefined : new Date(uts * 1000).toISOString() };
}
const same = (a: Heard, b: Heard) => a.title.toLowerCase() === b.title.toLowerCase() && a.artist.toLowerCase() === b.artist.toLowerCase();
/** Junta o que veio na hora com a lista que chega depois, sem repetir a mesma audição. */
export function blend(live: Heard[], list: Heard[]): Heard[] {
  const t = (h: Heard) => (h.now ? Infinity : Date.parse(h.at ?? '') || 0), out: Heard[] = [];
  for (const h of [...live, ...list].sort((a, b) => t(b) - t(a))) {
    const i = out.findIndex((o) => same(o, h) && (o.now ? out.length === 1 && Date.now() - t(h) < 900_000 : t(o) - t(h) < 900_000));
    // A lista traz a capa e o link do Spotify; o aviso de "agora" continua.
    if (i >= 0) out[i] = { ...out[i], cover: out[i].cover ?? h.cover, link: FMLINK.test(out[i].link) ? h.link : out[i].link }; else out.push(h);
  }
  return out.filter((h, i) => !h.now || i === 0);
}
/** A música de agora ou a última. As vistas com o app aberto preenchem o espaço até a lista chegar. */
const seen = new Map<string, Heard[]>();
export async function live(user: string): Promise<Heard[]> {
  const old = seen.get(user) ?? [];
  try {
    const r = await fetch(`${LAST}${encodeURIComponent(user)}/latest-song`, { signal: AbortSignal.timeout(8000), referrerPolicy: 'no-referrer' });
    const h = r.ok ? lastOf(((await r.json()) as { track?: LastTrack }).track, user) : undefined;
    if (!h) return old.filter((o) => !o.now);
    const was = old.map((o) => (o.now ? { ...o, now: undefined, at: new Date().toISOString() } : o)).filter((o, i) => !(i === 0 && same(o, h)));
    const next = [h, ...was].slice(0, 5);
    seen.set(user, next);
    return next;
  } catch { return old.filter((o) => !o.now); }
}
/** O que o servidor anotou pelo Last.fm, mesmo com o app fechado. */
export interface Play { mine: boolean; at: string; title: string; artist: string; album: string; link: string }
export const listenOf = (p: Play): Listen => ({ listened_at: Math.floor(Date.parse(p.at) / 1000), track_metadata: { track_name: p.title, artist_name: p.artist, release_name: p.album || undefined, additional_info: p.link ? { origin_url: p.link } : undefined } });
/** O ListenBrainz vale até onde chegou; dali para a frente, o que foi anotado. */
export function fuse(list: Listen[], plays: Play[]): Listen[] {
  const last = list.reduce((m, l) => Math.max(m, l.listened_at ?? 0), 0), low = (t?: string) => (t ?? '').trim().toLowerCase();
  const near = list.filter((l) => (l.listened_at ?? 0) > last - 600);
  const more = plays.map(listenOf).filter((p) => p.listened_at! > last && !near.some((l) => p.listened_at! - l.listened_at! < 600 && low(l.track_metadata?.track_name) === low(p.track_metadata!.track_name) && low(l.track_metadata?.artist_name) === low(p.track_metadata!.artist_name)));
  return [...more, ...list];
}
/** O que está tocando agora no ListenBrainz, para quem não tem Last.fm. */
export async function playingNow(user: string): Promise<Heard[]> { const [l] = await get(user, 'playing-now').catch(() => []); const h = l && heardOf(l, user, true); return h ? [h] : []; }
/** As cinco últimas, de tudo o que já chegou. */
export const latest = (now: Heard[], plays: Play[], list: Listen[], user: string, lastfm?: string): Heard[] =>
  blend([...now, ...plays.slice(0, 8).flatMap((p) => heardOf(listenOf(p), lastfm ?? user) ?? [])], list.slice(0, 30).flatMap((l) => heardOf(l, user) ?? [])).slice(0, 5);

/** Uma linha do relatório: música, álbum ou artista, com quantas vezes tocou. */
export interface Count { key: string; name: string; artist: string; n: number; link?: string; cover?: string }
export interface Report {
  total: number; /** O período anterior, só quando o histórico chega até lá. */ before?: number;
  songs: Count[]; albums: Count[]; artists: Count[];
  days: number[]; /** Madrugada, manhã, tarde e noite. */ parts: number[];
  repeat?: Count & { day: Day }; fresh: string[]; last?: string;
}
const key = (...t: (string | undefined)[]) => t.map((x) => (x ?? '').trim().toLocaleLowerCase('pt-BR')).join('|');
/** Conta a partir de hoje, `days` dias para trás, no fuso de quem olha. */
export function reportOf(list: Listen[], user: string, today: Day, days: number): Report {
  const first = addDays(today, 1 - days), past = addDays(first, -days), at = (l: Listen) => local(new Date((l.listened_at ?? 0) * 1000).toISOString());
  const all = list.filter((l) => l.listened_at && l.track_metadata?.track_name).map((l) => ({ l, ...at(l) }));
  const now = all.filter((x) => x.day >= first && x.day <= today), old = all.filter((x) => x.day < first);
  const songs = new Map<string, Count>(), albums = new Map<string, Count>(), artists = new Map<string, Count>(), once = new Map<string, Count & { day: Day }>();
  const add = <T extends Count>(m: Map<string, T>, c: Omit<T, 'n'>) => { const x = m.get(c.key); if (x) { x.n++; x.cover ??= c.cover; } else m.set(c.key, { ...c, n: 1 } as T); };
  const r: Report = { total: now.length, songs: [], albums: [], artists: [], days: Array.from({ length: days }, () => 0), parts: [0, 0, 0, 0], fresh: [], last: all.map((x) => x.l.listened_at!).sort((a, b) => b - a).slice(0, 1).map((t) => new Date(t * 1000).toISOString())[0] };
  for (const { l, day, time } of now) {
    const h = heardOf(l, user)!, album = l.track_metadata!.release_name, song = { key: key(h.title, h.artist), name: h.title, artist: h.artist, link: h.link, cover: h.cover };
    add(songs, song); add(artists, { key: key(h.artist), name: h.artist, artist: '', cover: h.cover });
    if (album) add(albums, { key: key(album, h.artist), name: album, artist: h.artist, cover: h.cover });
    add(once, { ...song, key: `${day}|${song.key}`, day });
    r.days[daysBetween(first, day)]++; r.parts[Math.floor(Number(time.slice(0, 2)) / 6)]++;
  }
  const top = <T extends Count>(m: Map<string, T>) => [...m.values()].sort((a, b) => b.n - a.n);
  r.songs = top(songs); r.albums = top(albums); r.artists = top(artists);
  const most = top(once)[0]; if (most?.n >= 3) r.repeat = most;
  if (old.some((x) => x.day <= past)) r.before = old.filter((x) => x.day >= past).length;
  // "Novo" só vale com pelo menos duas semanas de histórico antes do período.
  if (old.some((x) => x.day <= addDays(first, -14))) { const known = new Set(old.map((x) => key(x.l.track_metadata!.artist_name))); r.fresh = r.artists.filter((a) => !known.has(a.key)).map((a) => a.name); }
  return r;
}
/** O que os dois ouviram, e quanto do que cada um ouve também é do outro, de 0 a 100. */
export function together(a: Report, b: Report): { artists: Count[]; songs: Count[]; match: number } {
  const both = (x: Count[], y: Count[]) => x.flatMap((i) => { const o = y.find((j) => j.key === i.key); return o ? [{ ...i, n: i.n + o.n, cover: i.cover ?? o.cover }] : []; }).sort((i, j) => j.n - i.n);
  const share = a.total && b.total ? a.artists.reduce((s, i) => s + Math.min(i.n / a.total, (b.artists.find((j) => j.key === i.key)?.n ?? 0) / b.total), 0) : 0;
  return { artists: both(a.artists, b.artists), songs: both(a.songs, b.songs), match: Math.round(share * 100) };
}
/** O histórico guardado: até onde vai para trás, quando foi lido e quando foi lido inteiro. */
export interface Shelf { days: number; at: number; full: number; list: Listen[] }
const DAY = 86_400, FULL = 86_400_000;
/** Traz o histórico. Com um guardado, pede só dali para a frente (com 2 dias de folga); inteiro, uma vez por dia. */
export async function catchUp(user: string, days: number, old?: Shelf): Promise<Shelf> {
  const at = Date.now(), until = at / 1000 - days * DAY, newest = old?.list[0]?.listened_at;
  if (old && newest && old.days >= days && at - old.full < FULL) {
    const from = newest - 2 * DAY, page = await get(user, `listens?count=1000&min_ts=${from}`);
    if (page.length < 1000) return { ...old, at, list: [...page.map(slim), ...old.list.filter((l) => (l.listened_at ?? 0) <= from && (l.listened_at ?? 0) >= at / 1000 - old.days * DAY)] };
  }
  const list: Listen[] = [], size = days > 7 ? 1000 : 100;
  for (let max = Math.ceil(at / 1000) + 60, i = 0; i < 3; i++) {
    const page = await get(user, `listens?count=${size}&max_ts=${max}`);
    list.push(...page.map(slim));
    max = page[page.length - 1]?.listened_at ?? 0;
    if (page.length < size || max < until) break;
  }
  return { days, at, full: at, list };
}
