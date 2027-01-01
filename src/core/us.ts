import type { Change, Ctx } from './actions';
import { remove } from './actions';
import { addDays, clock, daysBetween, toDate, toDay, weekday, type Day } from './dates';
import { worksOn } from './folgas';
import { eventsOn, itemsOn } from './items';
import { newMedia } from './library';
import { goalWalk } from './walk';
import type { DrBit, DrHead } from './drs';
import { settingsOf, type Entry, type Head, topicArea, type CalEvent, type Db, type Media, type Rec, type Rule, type Wish } from './model';

/** "us": o que duas contas mandam uma para a outra. Fica fora dos registros pessoais; aqui só chegam cópias do que alguém quis mandar. */
export type UsKind = 'post' | 'reply' | 'react' | 'plan' | 'answer' | 'item' | 'watch' | 'progress' | 'note' | 'wish' | 'gift' | 'busy' | 'focus' | 'goal' | 'voucher';
export type CardType = 'media' | 'wish' | 'event' | 'kpop' | 'music' | 'win';
/** Cópia de algo do app. `copy` leva só os campos que servem para guardar do outro lado. */
export interface UsCard { type: CardType; title: string; sub?: string; link?: string; cover?: string; copy?: Partial<Media> | Partial<Wish> | Partial<CalEvent> }
export interface Data {
  text?: string; photo?: string; card?: UsCard; pin?: boolean; important?: boolean; emoji?: string;
  title?: string; link?: string; note?: string; list?: string; done?: boolean; shelf?: string; unit?: string; target?: number; price?: string; used?: boolean;
  start?: string; end?: string; yes?: boolean; /** Quem propôs o horário atual: é a outra pessoa que aceita. */ by?: string; off?: boolean; spans?: [string, string][]; until?: string; minutes?: number;
  /** Projeto dos dois: o alto dele ou uma coisa de dentro. */ head?: Omit<Head, 'name'>; entry?: Partial<Omit<Entry, 'id' | 'title' | 'photo'>>;
  /** Dr dos dois: o alto dela ou uma coisa de dentro. */ dr?: DrHead; bit?: DrBit;
  /** Plano que acontece toda semana, e as vezes que ficaram de fora. */ weekly?: boolean; skips?: string[]; /** Ocasião do desejo. */ occasion?: string;
  /** Quem mexeu por último, no que os dois podem mudar. */ who?: string;
  /** No perfil: mostrar a foto no lugar do bonequinho. */ pic?: boolean; /** No caminho das metas: onde a pessoa está, sem dizer quais são. */ steps?: number;
  /** Refeição mandada para o feed: o nome dela e o que tinha, sem calorias nem quantidade. */ meal?: { name: string; what?: string };
}
export interface UsRow { id: string; kind: UsKind; mine: boolean; data: Data; openAt?: string | null; parent?: string | null; ep?: number | null; total?: number; at: string; updatedAt: string; deleted?: boolean }
export interface Person { id: string; name: string; symbol: string; groups: string; utts: string }
export interface Locked { kind: UsKind; openAt?: string | null; parent?: string | null; ep?: number | null }
export interface UsSnap { state: 'none' | 'off' | 'invited' | 'on'; pair?: string; mine?: boolean; other?: Person | null; quiet?: boolean; items: UsRow[]; locked: Locked[] }
export const EMPTY: UsSnap = { state: 'none', items: [], locked: [] };

/** O que está na fila deste aparelho aparece por cima do que veio do servidor. */
export function merge(items: UsRow[], queue: UsRow[]): UsRow[] {
  const map = new Map(items.map((i) => [i.id, i]));
  for (const q of queue) { const old = map.get(q.id); if (!old || q.updatedAt >= old.updatedAt) map.set(q.id, { ...q, mine: old?.mine ?? q.mine, total: old?.total ?? 0, at: old?.at ?? q.at }); }
  return [...map.values()].filter((i) => !i.deleted).sort((a, b) => a.at.localeCompare(b.at));
}
export const of = (items: UsRow[], kind: UsKind, parent?: string) => items.filter((i) => i.kind === kind && (parent === undefined || i.parent === parent));
/** No modo quietinho, o que o outro mandou depois de ligado espera. */
export const calm = (items: UsRow[], since?: string) => (since ? items.filter((i) => i.mine || i.at <= since) : items);
/** O que a outra pessoa recebe do servidor, do que é meu. As mesmas regras valem lá. */
export const seenByOther = (items: UsRow[], now: string) => items.filter((i) => i.mine && i.kind !== 'gift' && (!i.openAt || i.openAt <= now)
  && (i.kind !== 'note' || (of(items, 'progress', i.parent ?? '').find((p) => !p.mine)?.ep ?? -1) >= (i.ep ?? 0)));

/** O primeiro emoji do que foi digitado, inteiro. */
export function firstEmoji(text: string): string | undefined {
  const parts = 'Segmenter' in Intl ? [...new Intl.Segmenter('pt-BR', { granularity: 'grapheme' }).segment(text)].map((s) => s.segment) : [...text];
  return parts.find((p) => /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(p));
}

/** Dias seguidos até hoje. Hoje ainda em aberto não quebra a conta. */
export function streak(isDue: (d: Day) => boolean, isDone: (d: Day) => boolean, rests: (d: Day) => boolean, today: Day): number {
  let n = 0;
  for (let d = today, i = 0; i < 400; i++, d = addDays(d, -1)) {
    if (isDone(d)) n++;
    else if (d !== today && isDue(d) && !rests(d)) break;
  }
  return n;
}

const pick = <T extends object, K extends keyof T>(o: T, keys: K[]): Partial<T> => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]])) as unknown as Partial<T>;
export const mediaCard = (m: Media, one: string, note: boolean): UsCard => ({ type: m.shelf === 'music' ? 'music' : 'media', title: m.title, sub: [one, m.creator].filter(Boolean).join(' · '), link: web(m.link), copy: { ...pick(m, ['shelf', 'creator', 'genre', 'platform', 'format', 'link', 'total', 'unit', 'seasons', 'fandom', 'ship', 'tags', 'ongoing', 'release', 'minutes']), ...(note && m.note ? { note: m.note } : {}) } });
/** Uma frase do livro ou da fanfic. Quem recebe pode guardar a obra na própria biblioteca. */
export const quoteCard = (m: Media, one: string, q: { text: string; at?: string }): UsCard => ({ ...mediaCard(m, one, false), sub: [`“${q.text.slice(0, 800)}”`, q.at].filter(Boolean).join('\n') });
export const wishCard = (w: Wish, price: string | undefined, note: boolean): UsCard => ({ type: 'wish', title: w.title, sub: [price, w.store].filter(Boolean).join(' · '), link: web(w.link), copy: { ...pick(w, ['category', 'link', 'store', 'cents', 'abroad']), ...(note && w.why ? { why: w.why } : {}) } });
export const eventCard = (e: Pick<CalEvent, 'title' | 'date' | 'endDate' | 'time' | 'endTime' | 'note'>, sub: string, note: boolean, link?: string, kpop = false): UsCard => ({ type: kpop ? 'kpop' : 'event', title: e.title, sub, link: web(link), copy: { ...pick(e, ['date', 'endDate']), ...(e.time ? { at: instant(e.date, e.time), ...(e.endTime ? { endAt: instant(e.date, e.endTime) } : {}) } : {}), ...(note && e.note ? { note: e.note } : {}) } as UsCard['copy'] });
export const web = (link?: string) => (link && /^https?:\/\//i.test(link) ? link : undefined);

/** Dia e hora daqui viram um instante; do outro lado, o instante vira o dia e a hora de lá. */
export function instant(day: Day, time: string): string { const d = toDate(day); d.setHours(Number(time.slice(0, 2)), Number(time.slice(3, 5)), 0, 0); return d.toISOString(); }
export const local = (iso: string): { day: Day; time: string } => { const d = new Date(iso); return { day: toDay(d), time: clock(d) }; };

export const keptId = (id: string) => `us:${id}`;
/** Uma cópia própria, que não volta para quem mandou. */
export function keep(c: Ctx, id: string, card: UsCard): Rec | undefined {
  const base = c.base(keptId(id));
  if (card.type === 'media' || card.type === 'music') { const m = card.copy as Partial<Media> | undefined; return { ...newMedia(c, m?.shelf ?? (card.type === 'music' ? 'music' : 'show'), card.title, { ...m }), id: base.id }; }
  if (card.type === 'wish') return { ...base, kind: 'wish', status: 'want', ...(card.copy as Partial<Wish>), title: card.title } as Wish;
  if (card.type === 'event' || card.type === 'kpop') {
    const { at, endAt, ...e } = (card.copy ?? {}) as Partial<CalEvent> & { at?: string; endAt?: string };
    const when = at ? local(at) : undefined, end = endAt ? local(endAt) : undefined;
    return { ...base, kind: 'event', ...e, title: card.title, date: when?.day ?? e.date ?? c.today, time: when?.time, endTime: end && end.day === when?.day ? end.time : undefined, ...(card.type === 'kpop' ? { area: topicArea() } : {}) } as CalEvent;
  }
  return undefined;
}

/** O trabalho em horário fixo deste dia. Se termina no dia seguinte, passa da meia-noite. */
export function workSpan(db: Db, day: Day): [string, string] | undefined {
  const w = settingsOf(db).work;
  return w && w.start !== w.end && worksOn(settingsOf(db), day) ? [instant(day, w.start), instant(w.end > w.start ? day : addDays(day, 1), w.end)] : undefined;
}
/** Um pedaço do dia desta conta, com nome e tudo. Nunca sai daqui: para o outro lado vai só o que `busySpans` devolve. */
export interface Block { key: string; id: string; type: 'work' | 'event' | 'task'; title: string; start: string; end: string; done?: boolean }
const HOUR = 60;
/** O que começa neste dia e ocupa lugar: trabalho fixo, compromissos e tarefas com hora. Sem duração marcada, vale uma hora. */
export function blocksOn(db: Db, day: Day): Block[] {
  const out: Block[] = [], work = workSpan(db, day), after = (a: string, m: number) => new Date(Date.parse(a) + m * 60_000).toISOString();
  if (work) out.push({ key: `work:${day}`, id: 'work', type: 'work', title: 'Trabalho', start: work[0], end: work[1] });
  for (const e of eventsOn(db, day, true)) {
    if (!e.time && !e.block) continue;
    const start = instant(day, e.time ?? '00:00');
    out.push({ key: `${e.id}:${day}`, id: e.id, type: 'event', title: e.title, start, end: !e.time ? instant(addDays(day, 1), '00:00') : e.endTime && e.endTime > e.time ? instant(day, e.endTime) : after(start, HOUR) });
  }
  for (const i of itemsOn(db, day)) if (i.time) { const start = instant(day, i.time); out.push({ key: `${i.key}:${day}`, id: i.key, type: 'task', title: i.task.title, start, end: after(start, i.task.minutes || HOUR), done: i.done }); }
  return out;
}
/** Períodos ocupados, sem nenhum motivo: só início e fim, já juntos quando encostam. Tarefa feita libera o horário. `but` deixa um compromisso de fora. */
export function busySpans(db: Db, from: Day, days: number, but?: string): [string, string][] {
  const raw: [string, string][] = [], first = instant(from, '00:00');
  // Começa um dia antes: o que passa da meia-noite também ocupa o dia seguinte.
  for (let i = -1; i < days; i++) for (const b of blocksOn(db, addDays(from, i))) if (!b.done && b.id !== but && b.end > first) raw.push([b.start < first ? first : b.start, b.end]);
  return join(raw);
}
/** O que cai na mesma hora fica lado a lado: em que coluna, e de quantas. O que é curto conta como meia hora, para caber o nome. */
export function lanes(blocks: Block[]): (Block & { lane: number; of: number })[] {
  const out: (Block & { lane: number; of: number })[] = [], ends: number[] = [];
  let group: typeof out = [];
  const close = () => { for (const g of group) g.of = ends.length; group = []; ends.length = 0; };
  for (const b of [...blocks].sort((x, y) => x.start.localeCompare(y.start) || y.end.localeCompare(x.end))) {
    const a = Date.parse(b.start), z = Math.max(Date.parse(b.end), a + 1_800_000);
    if (ends.every((e) => e <= a)) close();
    const free = ends.findIndex((e) => e <= a), lane = free < 0 ? ends.length : free, placed = { ...b, lane, of: 1 };
    ends[lane] = z; group.push(placed); out.push(placed);
  }
  close();
  return out;
}
/** Os próximos espaços bons para os dois, o maior de cada dia. */
export function bestSpans(busy: [string, string][], from: Day, until: Day, hours: [number, number], now: string, max = 4, minutes = 120): [string, string][] {
  const out: [string, string][] = [], size = ([a, b]: [string, string]) => Date.parse(b) - Date.parse(a);
  for (let d = from; d < until && out.length < max; d = addDays(d, 1)) { const big = freeSpans(busy, d, hours, minutes, now).sort((a, b) => size(b) - size(a))[0]; if (big) out.push(big); }
  return out;
}
export function join(raw: [string, string][]): [string, string][] {
  const out: [string, string][] = [];
  for (const [a, b] of [...raw].sort((x, y) => x[0].localeCompare(y[0]))) { const last = out[out.length - 1]; if (last && a <= last[1]) last[1] = b > last[1] ? b : last[1]; else out.push([a, b]); }
  return out;
}
/** Espaços livres dos dois, entre 9h e 23h daqui, no máximo um por parte do dia. */
export function freeSlots(busy: [string, string][], from: Day, days: number, minutes: number, now: string, part?: 'day' | 'night'): string[] {
  const out: string[] = [];
  for (let i = 0; i < days && out.length < 8; i++) for (const hours of part === 'day' ? [[9, 18]] : part === 'night' ? [[18, 23]] : [[9, 18], [18, 23]]) {
    const day = addDays(from, i), last = Date.parse(instant(day, `${String(hours[1]).padStart(2, '0')}:00`));
    for (let t = Date.parse(instant(day, `${String(hours[0]).padStart(2, '0')}:00`)); t + minutes * 60_000 <= last; t += 1_800_000) {
      const a = new Date(t).toISOString(), b = new Date(t + minutes * 60_000).toISOString();
      if (a > now && !busy.some(([x, y]) => x < b && a < y)) { out.push(a); break; }
    }
  }
  return out;
}
/** Tudo o que sobra de um dia entre duas horas, em espaços de pelo menos `minutes`. O que já passou não conta. */
export function freeSpans(busy: [string, string][], day: Day, hours: [number, number], minutes: number, now: string): [string, string][] {
  const at = (h: number) => instant(day, `${String(h).padStart(2, '0')}:00`), half = 1_800_000, last = at(hours[1]), out: [string, string][] = [];
  let from = at(hours[0]);
  if (now > from) from = new Date(Math.ceil(Date.parse(now) / half) * half).toISOString();
  const put = (a: string, b: string) => { if (Date.parse(b) - Date.parse(a) >= minutes * 60_000) out.push([a, b]); };
  for (const [a, b] of join(busy.map(([x, y]) => [x, y]))) { if (b <= from || a >= last) continue; put(from, a); from = b; }
  put(from, last);
  return out;
}
/** Aceito quando a outra pessoa disse sim para este mesmo horário. */
export const agreed = (items: UsRow[], p: UsRow) => of(items, 'answer', p.id).some((a) => !!a.data.yes && a.data.start === p.data.start && a.id !== `answer:${p.id}:${p.data.by}`);

/** As vezes em que um plano acontece entre dois instantes. Toda semana segue o dia e a hora daqui. */
export function timesIn(p: UsRow, from: string, to: string, max = 60): [string, string][] {
  const { start, end, weekly, skips, until } = p.data;
  if (!start) return [];
  const last = end ?? new Date(Date.parse(start) + 7_200_000).toISOString(), size = Date.parse(last) - Date.parse(start);
  if (!weekly) return start < to && last > from ? [[start, last]] : [];
  const at = local(start), out: [string, string][] = [];
  const jump = Math.max(0, Math.floor((Date.parse(from) - Date.parse(last)) / 604_800_000) - 1);
  for (let i = jump; out.length < max; i++) {
    const a = i ? instant(addDays(at.day, i * 7), at.time) : start, b = new Date(Date.parse(a) + size).toISOString();
    if (a >= to || (until && a > until)) break;
    if (b > from && !skips?.includes(a)) out.push([a, b]);
  }
  return out;
}
/** A próxima vez, contando a que está acontecendo agora. */
export const nextTime = (p: UsRow, now: string): [string, string] | undefined => timesIn(p, now, new Date(Date.parse(now) + 400 * 86_400_000).toISOString(), 1)[0];
/** Propostas da outra conta que ainda esperam a minha resposta. */
export const waiting = (items: UsRow[], me: string, now: string) => of(items, 'plan').filter((p) => !p.data.off && !!p.data.start && (p.data.weekly ? !!nextTime(p, now) : p.data.start > now) && p.data.by !== me && !of(items, 'answer', p.id).some((a) => a.id === `answer:${p.id}:${me}` && a.data.start === p.data.start));

/** Os perfis de música dos dois, um item para cada serviço. Quem criou escreve em `title`; a outra conta, em `note`. */
export const LASTFM = 'lastfm', LISTENBRAINZ = 'listenbrainz';
type Service = typeof LASTFM | typeof LISTENBRAINZ;
/** Aceita o nome ou o link do perfil. */
export function profileName(service: Service, text: string): string | undefined {
  const t = text.trim(), u = t.match(service === LASTFM ? /last\.fm\/(?:[a-z]{2}\/)?user\/([\w-]+)/i : /listenbrainz\.org\/user\/([^/?#]+)/i)?.[1];
  const name = u ? decodeURIComponent(u) : t.replace(/^@/, '');
  return (service === LASTFM ? /^[A-Za-z][\w-]{1,14}$/ : /^[^/?#:]{1,64}$/).test(name) ? name : undefined;
}
export function profiles(items: UsRow[], service: Service): { row?: UsRow; mine?: string; theirs?: string } {
  const row = items.find((i) => i.id === service && i.kind === 'item');
  const [a, b] = [row?.data.title || undefined, row?.data.note || undefined];
  return { row, mine: row?.mine ? a : b, theirs: row?.mine ? b : a };
}
export const LISTS = ['Filmes', 'K-pop', 'Jogos', 'Para ler', 'Músicas', 'Para fazer online'];
/** Foto e recado curto de cada conta, no alto do us. */
export const faceId = (user: string) => `face:${user}`;
export const faces = (items: UsRow[]): { mine?: UsRow; theirs?: UsRow } => { const all = of(items, 'item').filter((i) => i.id.startsWith('face:')); return { mine: all.find((i) => i.mine), theirs: all.find((i) => !i.mine) }; };
/** Onde cada conta está no caminho das metas, quando quis mostrar. */
const walkId = (user: string) => `walk:${user}`;
export const walkOf = (items: UsRow[]): UsRow | undefined => of(items, 'item').find((i) => i.id.startsWith('walk:') && !i.mine);
/** Até onde os horários ocupados são mandados. */
export const AHEAD = 42;
/** Quando apareceu para quem lê: a cápsula conta do dia em que abre. */
export const shownAt = (p: UsRow) => (p.openAt && p.openAt > p.at ? p.openAt : p.at);

/** O que esta conta escolheu manter aberto, conferido a cada sincronização. Devolve o que gravar e o que tirar. */
export function upkeep(db: Db, items: UsRow[], me: string, opts: { busy?: boolean; walk?: boolean }, today: Day, price: (w: Wish) => string | undefined): { put: { id: string; kind: UsKind; data: Data; parent?: string; ep?: number }[]; drop: UsRow[] } {
  const put: { id: string; kind: UsKind; data: Data; parent?: string; ep?: number }[] = [], drop: UsRow[] = [];
  const busy = items.find((i) => i.id === `busy:${me}`);
  if (opts.busy) { const data = { spans: busySpans(db, today, AHEAD), until: addDays(today, AHEAD) }; if (!busy || !same(busy.data, data)) put.push({ id: `busy:${me}`, kind: 'busy', data }); } else if (busy) drop.push(busy);
  const walk = items.find((i) => i.id === walkId(me));
  if (opts.walk) { const w = goalWalk(db, today), data = { list: 'walk', steps: Math.round(w.at * 100) / 100, target: w.stops.length }; if (!walk || !same(walk.data, data)) put.push({ id: walkId(me), kind: 'item', data }); } else if (walk) drop.push(walk);
  // Partes que saíram do us: o que era desta conta para de aparecer do outro lado.
  drop.push(...items.filter((i) => i.mine && (i.kind === 'progress' || i.kind === 'focus')));
  for (const i of of(items, 'wish')) if (i.mine) {
    const w = db.get(i.id.slice(5)); // aparelho novo ainda pode não ter o desejo: aí não mexe
    if (w?.kind !== 'wish') continue;
    if (w.deletedAt || w.status === 'got' || w.status === 'removed') { drop.push(i); continue; }
    const data = { ...wishData(w, price(w)), ...(i.data.photo ? { photo: i.data.photo } : {}) };
    if (!same(i.data, data)) put.push({ id: i.id, kind: 'wish', data });
  }
  return { put, drop };
}
const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const sorted = (v: unknown): unknown => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => a.localeCompare(b))) : v);
export const wishData = (w: Wish, price?: string): Data => ({ title: w.title, link: web(w.link), price, note: w.store, occasion: w.occasion });
export const OCCASIONS = ['Aniversário', 'Natal', 'Dia da Amizade', 'Qualquer dia'];
/** "Para o aniversário", do jeito que se fala. */
export const forWhen = (o?: string) => (!o ? undefined : o === 'Aniversário' ? 'para o aniversário' : o === 'Natal' ? 'para o Natal' : o === 'Dia da Amizade' ? 'para o Dia da Amizade' : o === 'Qualquer dia' ? 'para qualquer dia' : `para ${o}`);

/** O plano entra na agenda de cada um quando os dois aceitam, já no horário de quem lê. Repetir não duplica. */
export function planEvents(db: Db, c: Ctx, items: UsRow[]): Change {
  const out: Rec[] = [];
  for (const p of of(items, 'plan')) {
    const id = keptId(p.id), old = db.get(id), yes = agreed(items, p);
    if (p.data.off) { if (old?.kind === 'event' && !old.deletedAt) out.push(...remove(c, { ...old, usOff: true })); continue; }
    if (!yes || !p.data.start || !p.data.title) continue;
    const at = local(p.data.start), end = p.data.end ? local(p.data.end) : undefined;
    const end2 = p.data.until ? local(p.data.until) : undefined, rule: Rule | undefined = p.data.weekly ? { freq: 'week', every: 1, weekdays: [weekday(at.day)], ...(end2 ? { until: end2.time >= at.time ? end2.day : addDays(end2.day, -1) } : {}) } : undefined;
    const skip = p.data.weekly && p.data.skips?.length ? p.data.skips.map((x) => local(x).day) : undefined;
    const next = { rule, skip, title: p.data.title, date: at.day, time: at.time, endTime: end?.day === at.day ? end.time : undefined, note: [p.data.link, p.data.note].filter(Boolean).join('\n') || undefined };
    // Quem apagou da própria agenda não vê voltar, a menos que o horário mude.
    if (old?.kind === 'event' && !old.usOff && old.date === next.date && old.time === next.time && (!!old.deletedAt || (same(old.rule, rule) && same(old.skip, skip)))) continue;
    out.push({ ...(old?.kind === 'event' ? { ...old, deletedAt: undefined, usOff: undefined } : { ...c.base(id), kind: 'event' as const }), ...next });
  }
  return out;
}

/* ---------- toda semana ---------- */
/** Uma pergunta boba por semana, igual para os dois. */
export const QUESTIONS = [
  'Qual foi a última coisa que fez você rir sozinho?', 'Se a gente abrisse uma loja, o que ela venderia?', 'Qual comida você comeria todo dia sem enjoar?', 'Que superpoder inútil você queria ter?', 'Qual música gruda na sua cabeça e não sai?',
  'Se você virasse um bicho por um dia, qual seria?', 'Qual palavra você acha engraçada?', 'O que você compraria com dez reais agora?', 'Qual filme você finge que já viu?', 'Qual seria o nome da nossa banda?',
  'Qual é a pior combinação de comida que você gosta?', 'Em que jogo você moraria?', 'Que barulho resume a sua semana?', 'Qual foi a compra mais inútil que você já fez?', 'O que você faria com uma terça-feira inteira livre?',
  'Que personagem seria um péssimo vizinho?', 'Qual emoji você usa demais?', 'Doce ou salgado, para sempre?', 'Qual moda antiga deveria voltar?', 'Qual é o seu talento secreto?',
  'Que cheiro lembra a sua infância?', 'Se chover três dias seguidos, qual é o plano?', 'Qual show você veria de novo amanhã?', 'O que nunca falta na sua geladeira?', 'Qual apelido você nunca contou?',
  'Que coisa simples deixa o seu dia melhor?', 'Qual foi o seu sonho mais estranho?', 'Você prefere acordar cedo ou dormir tarde?', 'Que idioma você aprenderia em um estalo?', 'Qual lugar você quer conhecer primeiro?',
  'O que você faria se fosse invisível por uma hora?', 'Qual desenho você assistia todo dia?', 'Que lanche salva qualquer tarde?', 'Qual frase você fala sem perceber?', 'Se a sua vida tivesse uma abertura de anime, qual música seria?',
  'Que objeto seu tem a melhor história?', 'Qual é a sua opinião mais boba e mais firme?', 'O que você levaria para uma ilha com internet?', 'Qual foi a última coisa que você pesquisou?', 'Que estação do ano é a sua cara?',
  'Qual feriado você inventaria?', 'Qual coreografia você ainda vai aprender?', 'Que pergunta você queria que alguém fizesse?', 'Qual é o seu lugar preferido da casa?', 'Que coisa todo mundo ama e você não entende?',
  'Se tivesse que trocar de nome, qual seria?', 'Qual foi o melhor presente que você já deu?', 'O que você colecionaria se coubesse?', 'Qual pizza vence todas?', 'Que conselho você daria para o seu eu de ontem?',
  'Qual foi a melhor parte do seu ano até aqui?', 'O que você quer contar e ainda não contou?',
];
const weekNo = (week: Day) => Math.round(daysBetween('2027-01-03', week) / 7);
export const questionOf = (week: Day): string => { const n = QUESTIONS.length; return QUESTIONS[((weekNo(week) % n) + n) % n]; };
export type Weekly = 'ask' | 'song';
export const weeklyId = (list: Weekly, week: Day, user: string) => `${list}:${week}:${user}`;
/** O que cada um pôs em uma semana. */
export function weekOf(items: UsRow[], list: Weekly, week: Day): { mine?: UsRow; theirs?: UsRow } {
  const all = of(items, 'item').filter((i) => i.data.list === list && i.id.startsWith(`${list}:${week}:`));
  return { mine: all.find((i) => i.mine), theirs: all.find((i) => !i.mine) };
}
/** Semanas que já têm algo, da mais nova para a mais antiga. */
export const weeksWith = (items: UsRow[], list: Weekly): Day[] => [...new Set(of(items, 'item').filter((i) => i.data.list === list).map((i) => i.id.split(':')[1]))].sort().reverse();
