import type { Change, Ctx } from './actions';
import type { Day } from './dates';
import { grant, revoke } from './ledger';
import { all, get, type Db, type Energy, type Media, type MediaStatus, type Rec, type Wish } from './model';

export interface Shelf { id: string; name: string; one: string; unit: string; units: string[]; verb: 'play' | 'watch' | 'read' | 'make' | 'other'; status: Record<MediaStatus, string>; wish?: string }
const words = (want: string, doing: string, done: string, again: string): Record<MediaStatus, string> => ({ want, waiting: 'Aguardando lançamento', doing, paused: 'Em pausa', done, dropped: 'Deixei de lado', again });
export const SHELVES: Shelf[] = [
  { id: 'game', name: 'Jogos', one: 'Jogo', unit: '%', units: ['%'], verb: 'play', status: words('Quero jogar', 'Jogando', 'Finalizado', 'Jogando de novo'), wish: 'Jogos' },
  { id: 'show', name: 'Séries e filmes', one: 'Série ou filme', unit: 'episódios', units: ['episódios'], verb: 'watch', status: words('Quero ver', 'Vendo', 'Visto', 'Revendo') },
  { id: 'fic', name: 'Fanfics', one: 'Fanfic', unit: 'capítulos', units: ['capítulos'], verb: 'read', status: words('Quero ler', 'Lendo', 'Lida', 'Relendo') },
  { id: 'book', name: 'Livros', one: 'Livro', unit: 'páginas', units: ['páginas', 'capítulos'], verb: 'read', status: words('Quero ler', 'Lendo', 'Lido', 'Relendo'), wish: 'Livros' },
  { id: 'kpop', name: 'K-pop e álbuns', one: 'Álbum ou item', unit: 'músicas', units: ['músicas'], verb: 'other', status: words('Quero conhecer', 'Ouvindo', 'Ouvido', 'Ouvindo de novo'), wish: 'K-pop' },
  { id: 'music', name: 'Músicas e álbuns', one: 'Música ou álbum', unit: 'músicas', units: ['músicas'], verb: 'other', status: words('Quero ouvir', 'Ouvindo', 'Ouvido', 'Ouvindo de novo') },
  { id: 'make', name: 'Criativo', one: 'Projeto criativo', unit: 'partes', units: ['partes'], verb: 'make', status: words('Quero fazer', 'Fazendo', 'Feito', 'Fazendo de novo') },
];
export const shelfOf = (id: string): Shelf => SHELVES.find((s) => s.id === id) ?? { id, name: id, one: 'Item', unit: 'capítulos', units: ['capítulos', 'episódios', 'partes'], verb: 'other', status: words('Quero conhecer', 'Em andamento', 'Terminado', 'De novo') };
export const shelfFor = (category: string | undefined) => (category ? SHELVES.find((s) => s.wish === category) : undefined);
export const statusName = (m: Media) => shelfOf(m.shelf).status[m.status];

export const newMedia = (c: Ctx, shelf: string, title: string, extra: Partial<Media> = {}): Media => ({ ...c.base(), kind: 'media', shelf, status: 'want', finishes: [], ...extra, title: title.trim() });
/** A última prateleira usada vira a sugestão do próximo cadastro. */
export const lastShelf = (db: Db): string => [...all(db, 'media')].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.shelf ?? 'game';
export const active = (m: Media) => m.status === 'doing' || m.status === 'again';
export const unitOf = (m: Media) => m.unit ?? shelfOf(m.shelf).unit;
export const totalOf = (m: Media) => m.total ?? (unitOf(m) === '%' ? 100 : undefined);
/** De 0 a 1. Sem episódios anotados, usa as temporadas. */
export function progress(m: Media): number | undefined {
  const total = totalOf(m);
  if (total && m.at !== undefined) return Math.min(1, m.at / total);
  if (m.seasons && m.season) return m.status === 'done' ? 1 : Math.min(1, (m.season - 1) / m.seasons);
  return undefined;
}
export function where(m: Media): string {
  const total = totalOf(m), u = unitOf(m);
  const at = m.at === undefined ? '' : u === '%' ? `${m.at}%` : total ? `${m.at} de ${total} ${u}` : `${m.at} ${m.at === 1 ? u.replace(/s$/, '') : u}`;
  return [m.season && `temporada ${m.season}`, at].filter(Boolean).join(', ');
}
/** Guarda só o avanço do dia; a meta de leitura soma essas linhas. */
export function setAt(_db: Db, c: Ctx, m: Media, value: number): Change {
  const total = totalOf(m);
  const at = Math.max(0, total ? Math.min(total, Math.round(value)) : Math.round(value));
  const amount = at - (m.at ?? 0);
  if (!amount && m.at !== undefined) return [];
  const begins = amount > 0 && (m.status === 'want' || m.status === 'paused' || m.status === 'waiting' || m.status === 'dropped');
  return [
    { ...m, at, ...(begins ? { status: 'doing' as const } : {}), ...(amount > 0 && !m.startedOn ? { startedOn: c.today } : {}) },
    ...(amount ? [{ ...c.base(), kind: 'mediaLog' as const, mediaId: m.id, date: c.today, amount, unit: unitOf(m) }] : []),
  ];
}
export function setStatus(db: Db, c: Ctx, m: Media, status: MediaStatus): Change {
  if (status === m.status) return [];
  if (status === 'done') return finish(db, c, m);
  // Sair de "terminado" sem ser para repetir quer dizer que foi engano.
  const mistake = m.status === 'done' && status !== 'again';
  const next: Media = { ...m, status, ...(mistake ? { finishes: m.finishes.slice(0, -1) } : {}), ...(status === 'again' ? { at: m.at === undefined ? undefined : 0, season: m.season === undefined ? undefined : 1 } : {}), ...((status === 'doing' || status === 'again') && !m.startedOn ? { startedOn: c.today } : {}) };
  return [next, ...(mistake ? revoke(db, c, source(m, m.finishes.length)) : [])];
}
const source = (m: Media, time: number) => `media:${m.id}:${time}`;
export function finish(db: Db, c: Ctx, m: Media): Change {
  const total = totalOf(m);
  const [moved = m, ...logs] = total && m.at !== undefined && m.at < total ? setAt(db, c, m, total) : [];
  return [{ ...(moved as Media), status: 'done', season: m.seasons ?? m.season, finishes: [...m.finishes, c.today] }, ...logs, ...grant(db, c, 'hobby', source(m, m.finishes.length + 1), m.title, c.today)];
}
/** O que marcar em cada dia do calendário. Toque corrigido se anula, e o que voltou para "quero" não conta como começado. */
export function playedDays(db: Db, list: Media[]): Map<Day, Media> {
  const by = new Map(list.filter((m) => m.status !== 'want' && m.status !== 'waiting').map((m) => [m.id, m])), sums = new Map<string, { m: Media; day: Day; n: number }>();
  for (const l of [...all(db, 'mediaLog')].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const m = by.get(l.mediaId), k = `${l.date}|${l.mediaId}`, n = (sums.get(k)?.n ?? 0) + l.amount;
    if (m) { sums.delete(k); sums.set(k, { m, day: l.date, n }); }
  }
  const days = new Map<Day, Media>();
  for (const x of sums.values()) if (x.n > 0) days.set(x.day, x.m);
  for (const m of list) for (const d of m.finishes) days.set(d, m);
  return days;
}
export const releasesOn = (db: Db, day: Day): Media[] => all(db, 'media').filter((m) => m.follow && m.release === day);

export type Mood = 'play' | 'watch' | 'read' | 'make' | 'any';
export interface Choice { mood: Mood; minutes?: number; energy?: Energy; genre?: string; pick?: 'started' | 'fresh' | 'favorite' }
/** Só o que está na biblioteca e já dá para começar. Dado que falta não elimina ninguém. */
export function eligible(db: Db, o: Choice, today: Day): Media[] {
  return all(db, 'media').filter((m) => {
    if (m.status === 'done' || m.status === 'dropped') return false;
    if ((m.status === 'waiting' || (m.release && m.release > today)) && !(m.release && m.release <= today)) return false;
    if (o.mood !== 'any' && shelfOf(m.shelf).verb !== o.mood) return false;
    if (o.minutes && m.minutes && m.minutes > o.minutes) return false;
    if (o.energy && m.energy && m.energy > o.energy) return false;
    if (o.genre && m.genre !== o.genre) return false;
    if (o.pick === 'started') return active(m) || m.status === 'paused' || !!m.startedOn;
    if (o.pick === 'fresh') return !m.startedOn && !active(m);
    return o.pick !== 'favorite' || !!m.favorite;
  });
}
/** Sorteia sem repetir até passar por todos. */
export function draw(list: Media[], seen: string[], random = Math.random): Media | undefined {
  const left = list.filter((m) => !seen.includes(m.id));
  const from = left.length ? left : list.length > 1 ? list.filter((m) => m.id !== seen.at(-1)) : list;
  return from[Math.floor(random() * from.length)];
}

/** Wishlist e biblioteca mostram o mesmo item: nome e imagem mudam juntos. */
export function twin(db: Db, r: Media | Wish, fields: { title?: string; image?: string }): Rec[] {
  const other = r.kind === 'media' ? all(db, 'wish').find((w) => w.mediaId === r.id) : get(db, 'media', r.mediaId);
  return other ? [{ ...other, ...fields }] : [];
}
export const wishOf = (db: Db, m: Media): Wish | undefined => all(db, 'wish').find((w) => w.mediaId === m.id);
export const toWish = (c: Ctx, m: Media): Wish => ({ ...c.base(), kind: 'wish', status: 'want', title: m.title, image: m.image, link: m.link, mediaId: m.id, category: shelfOf(m.shelf).wish ?? 'Outros' });
export function toMedia(c: Ctx, w: Wish, shelf: string, owned = false): Change {
  const m = newMedia(c, shelf, w.title, { image: w.image, owned });
  return [m, { ...w, mediaId: m.id }];
}
