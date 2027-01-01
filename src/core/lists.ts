import type { Change, Ctx } from './actions';
import type { Day } from './dates';
import { actOf, catalogItem, laterId, labelOf, type Item } from './kpop';
import { setStatus, shelfOf } from './library';
import { all, get, type CalEvent, type Db, type Media } from './model';
import { plain } from './search';
import { agreed, eventCard, keep, keptId, LISTS, local, mediaCard, nextTime, of, type Data, type UsRow } from './us';

/** Listas do us. Cada coisa tem uma origem só, a biblioteca ou o kpop, e aparece nos dois lugares. */
export const listName = (list: string) => ({ Filmes: 'Filmes e séries', 'Para fazer online': 'Para fazer' })[list] ?? list;
const SHELF: Record<string, string> = { show: 'Filmes', game: 'Jogos', book: 'Para ler', fic: 'Para ler', music: 'Músicas', kpop: 'K-pop' };
export const listFor = (shelf: string) => SHELF[shelf] ?? 'Para fazer online';
/** A prateleira de algo escrito direto na lista. */
export const shelfFrom = (list?: string) => ({ Filmes: 'show', Jogos: 'game', 'Para ler': 'book', Músicas: 'music', 'K-pop': 'kpop' })[list ?? ''] ?? 'make';
const DONE: Record<string, string> = { Filmes: 'Já vimos', 'K-pop': 'Já vimos', Jogos: 'Já jogamos', 'Para ler': 'Já lemos', Músicas: 'Já ouvimos' };
export const doneName = (list?: string) => DONE[list ?? ''] ?? 'Já fizemos';
const DO: Record<string, string> = { game: 'Jogar', show: 'Ver', book: 'Ler', fic: 'Ler', music: 'Ouvir', kpop: 'Ver', make: 'Fazer' };
export const doWith = (shelf: string) => DO[shelf] ?? 'Ver';

export const listRows = (items: UsRow[]) => of(items, 'item').filter((i) => LISTS.includes(i.data.list ?? ''));

/* ---------- de onde vem ---------- */
const KP = 'kp:', LATER = laterId('');
/** A linha de uma coisa da biblioteca. Uma data de kpop guardada para depois usa a linha da própria data. */
export const rowId = (me: string, m: Media) => m.usItem ?? (m.id.startsWith(LATER) ? KP + m.id.slice(LATER.length) : `lib:${me}:${m.id}`);
export const mediaRow = (me: string, m: Media, items: UsRow[]) => listRows(items).find((i) => i.id === rowId(me, m));
/** O que vai para a outra pessoa: nome, capa e ficha. Nota, avanço e anotação ficam de fora. */
export const mediaData = (m: Media): Data => ({ list: listFor(m.shelf), title: m.title.slice(0, 200), card: mediaCard(m, shelfOf(m.shelf).one, false) });
/** Uma linha que já existe com o mesmo nome é a mesma coisa. */
export const sameRow = (m: Media, items: UsRow[]) => listRows(items).find((i) => !i.data.done && i.data.list === listFor(m.shelf) && !i.id.startsWith(KP) && plain(i.data.title?.trim() ?? '') === plain(m.title.trim()));

/** A linha de uma data de kpop. A do catálogo é a mesma nas duas contas. */
export const kpopRowId = (me: string, i: Item) => (i.own ? `ev:${me}:${i.id}` : KP + i.id);
export const kpopRow = (me: string, i: Item): { id: string; data: Data } => ({
  id: kpopRowId(me, i),
  data: { list: 'K-pop', title: labelOf(i).slice(0, 200), card: eventCard({ title: i.title, date: i.day, endDate: i.end, time: i.end ? undefined : i.time }, '', false, i.src, true) },
});
/** O que pôr na lista a partir da biblioteca, com a linha da data quando é kpop. */
export function rowFor(me: string, m: Media): { id: string; data: Data } {
  const id = rowId(me, m), date = id.startsWith(KP) ? catalogItem(id.slice(KP.length)) : undefined;
  return date ? kpopRow(me, date) : { id, data: mediaData(m) };
}
export const dateOf = (row: UsRow): Item | undefined => (row.id.startsWith(KP) ? catalogItem(row.id.slice(KP.length)) : undefined);

/** Uma cópia na própria biblioteca, ligada à linha. */
export function keepRow(c: Ctx, row: UsRow): Media {
  const shelf = shelfFrom(row.data.list), got = keep(c, row.id, { type: 'media', title: row.data.title ?? '', copy: { shelf, ...(row.data.card?.type === 'media' || row.data.card?.type === 'music' ? row.data.card.copy : {}) } as Partial<Media> }) as Media;
  return { ...got, id: keptId(row.id), usItem: row.id, ...(row.data.done ? { status: 'done', finishes: [c.today] } : {}) };
}

/* ---------- o que foi marcado vale nos dois lugares ---------- */
/** Como estavam, na última conferência, a linha e a ficha. */
export type Pairs = Record<string, [row: boolean, media: boolean]>;
export function linked(db: Db, items: UsRow[], me: string): { row: UsRow; media: Media }[] {
  const by = new Map(listRows(items).map((i) => [i.id, i]));
  return by.size ? all(db, 'media').flatMap((media) => { const row = by.get(rowId(me, media)); return row ? [{ row, media }] : []; }) : [];
}
/** Rever não conta como ainda não visto. */
const seen = (m: Media) => m.status === 'done' || m.status === 'again';
/** Só o que mudou desde a última vez passa adiante. Algo já visto antes pode entrar na lista para ver de novo. */
export function pairing(db: Db, items: UsRow[], me: string, was: Pairs): { next: Pairs; rows: { row: UsRow; done: boolean }[]; change: (c: Ctx) => Change } {
  const next: Pairs = {}, rows: { row: UsRow; done: boolean }[] = [], set: { media: Media; done: boolean }[] = [];
  for (const { row, media } of linked(db, items, me)) {
    const r = !!row.data.done, m = seen(media), old = was[media.id];
    if (old && r !== old[0]) { if (m !== r) set.push({ media, done: r }); next[media.id] = [r, r]; }
    else if (old && m !== old[1]) { if (m !== r) rows.push({ row, done: m }); next[media.id] = [m, m]; }
    else next[media.id] = [r, m];
  }
  return { next, rows, change: (c) => set.flatMap(({ media, done }) => setStatus(db, c, media, done ? 'done' : media.startedOn ? 'doing' : 'want')) };
}

/** Nome e ficha acompanham a origem. O que foi apagado da origem sai da lista, menos o que os dois já viram. */
export function rowUpkeep(db: Db, items: UsRow[], me: string): { put: { row: UsRow; data: Partial<Data> }[]; drop: UsRow[] } {
  const put: { row: UsRow; data: Partial<Data> }[] = [], drop: UsRow[] = [], lib = `lib:${me}:`, ev = `ev:${me}:`;
  for (const row of listRows(items)) {
    const from = row.id.startsWith(lib) ? row.id.slice(lib.length) : row.id.startsWith(ev) ? row.id.slice(ev.length) : undefined, rec = from && db.get(from);
    if (!rec) continue; // aparelho novo ainda pode não ter a ficha
    if (rec.deletedAt) { if (!row.data.done) drop.push(row); continue; }
    const data = rec.kind === 'media' ? mediaData(rec) : rec.kind === 'event' ? kpopRow(me, eventItem(rec)).data : undefined;
    if (data && flat([row.data.title, row.data.card]) !== flat([data.title, data.card])) put.push({ row, data: { title: data.title, card: data.card } });
  }
  return { put, drop };
}
const eventItem = (e: CalEvent): Item => ({ id: e.id, who: [], type: 'event', title: e.title, day: e.date, end: e.endDate && e.endDate > e.date ? e.endDate : undefined, time: e.time, src: e.note?.match(/https?:\/\/[^\s<>"]+/)?.[0], own: true });
/** Texto igual para o mesmo conteúdo, em qualquer ordem e sem os campos vazios. */
const flat = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => y !== undefined).sort(([a], [b]) => a.localeCompare(b))) : x));

/* ---------- quando ---------- */
export interface When { day: Day; end?: Day; time?: string; /** Proposta ou plano aceito, no lugar da data do evento. */ plan?: UsRow; ok?: boolean }
/** O horário combinado vem antes da data do evento. O que já passou ou não tem dia certo fica sem data. */
export function whenRow(row: UsRow, items: UsRow[], now: string, today: Day): When | undefined {
  const next = of(items, 'plan', row.id).filter((p) => !p.data.off).flatMap((plan) => { const t = nextTime(plan, now); return t ? [{ plan, at: t[0] }] : []; }).sort((a, b) => a.at.localeCompare(b.at))[0];
  if (next) return { ...local(next.at), plan: next.plan, ok: agreed(items, next.plan) };
  const i = dateOf(row);
  if (i?.month) return undefined;
  const copy = row.data.card?.copy as (Partial<CalEvent> & { at?: string }) | undefined, at = !i && copy?.at ? local(copy.at) : undefined;
  const day = i?.day ?? at?.day ?? (row.data.card?.type === 'kpop' ? copy?.date : undefined), end = i ? i.end : copy?.endDate;
  return day && (end ?? day) >= today ? { day, end, time: i ? (i.end ? undefined : i.time) : at?.time } : undefined;
}
/** Quem canta, para a cor do cartão. */
export const whoOf = (row: UsRow): string | undefined => { const i = dateOf(row); return i && (i.who[0] ?? actOf(i)); };
export const eventRec = (db: Db, me: string, row: UsRow) => (row.id.startsWith(`ev:${me}:`) ? get(db, 'event', row.id.slice(`ev:${me}:`.length)) : undefined);
