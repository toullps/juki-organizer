import { categoryOf, toneOf } from './category';
import { completeTask, logFocus, makeCtx, newNote, newWish, setHabit, setHabitAmount, type Change, type Ctx } from './actions';
import { acceptBank, newBank, pendingBank } from './bank';
import { addDays, longDay, minutesOf, niceTime, range, relativeDay, toDate, WEEKDAYS, weekday, type Day } from './dates';
import { houseOf, turnIn } from './house';
import { eventsOn, frequent, habitCounts, habits, habitsOn, isLive, itemByKey, itemsOn, logOf, nextEvent, usual } from './items';
import { active, newMedia, where } from './library';
import { faceOf, facesOf, families, firstDay, habitFacts, habitTone, meterText, onDay } from './meter';
import { findLink, guessType, restUntil } from './link';
import { eventOf, kpopItems, labelOf, nameOf, tours, upcoming, whoIn, KNOWN, type Item } from './kpop';
import { all, get, isApart, settingsOf, type CalEvent, type Db, type Energy, type Habit, type HabitLog, type Rec, type Task } from './model';
import { brl, jarBalance, jarOfWish, newMoney, overview, parseMoney } from './money';
import { daySummary } from './reminders';
import { kindOf } from './statement';
import { busyNow, suggest, type Suggestion } from './suggest';
import { agreed, type UsRow, nextTime } from './us';
import { addWater, liters, WATER, waterGoal, waterOn } from './water';
import { homeOf, phraseOf } from './widgets';

/** O que atalhos, widgets e perguntas à Siri podem pedir. Aqui só há regras; quem fala com o banco é functions/api/porta.ts. */

/* ---------- fuso ---------- */
/** O servidor vive em outro fuso: a hora da parede é a de quem criou a chave. */
export function wall(at: Date, tz: string): Date {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
export function ctxAt(at: Date, tz: string, id?: () => string): Ctx {
  const c = makeCtx(wall(at, tz), id), now = at.toISOString();
  return { ...c, now, base: (x) => ({ id: x ?? c.id(), createdAt: now, updatedAt: now }) };
}
const pad = (n: number) => String(n).padStart(2, '0');
const hereIn = (tz: string) => (at: string) => { const d = wall(new Date(at), tz); return { day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }; };
/** O instante em que o relógio de lá marca este dia e hora. */
export function instantIn(tz: string, day: Day, time: string): Date {
  const want = Date.parse(`${day}T${time}:00Z`);
  let t = want;
  for (let i = 0; i < 3; i++) { const h = hereIn(tz)(new Date(t).toISOString()); t += want - Date.parse(`${h.day}T${h.time}:00Z`); }
  return new Date(t);
}
const minus = (cents: number) => brl(Math.abs(cents));

/* ---------- acrescentar ---------- */
export type Added = { recs: Rec[]; say: string };
const flat = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** O mesmo aviso entregue duas vezes seguidas não vira dois gastos. */
export function stamp(text: string, at: Date, minutes = 3): string {
  let a = 0x811c9dc5, b = 0x1000193;
  for (const ch of `${Math.floor(at.getTime() / (minutes * 60_000))}|${text}`) { const k = ch.codePointAt(0)!; a = Math.imul(a ^ k, 0x01000193); b = Math.imul(b + k, 0x5bd1e995) ^ (b >>> 13); }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}
export function addNotice(c: Ctx, title: string, body: string): Added {
  const b = newBank(c, title, body, `bank:${stamp(`${title}|${body}`, new Date(c.now))}`);
  if (!b) return { recs: [], say: 'Esse aviso não é uma compra. Não anotei nada.' };
  return { recs: [b], say: `${b.title || 'Aviso do banco'}, ${brl(b.cents!)}. Está para conferir em Dinheiro.` };
}
export function addNote(c: Ctx, text: string, image?: string): Added {
  if (!text.trim() && !image) return { recs: [], say: 'Não veio nada escrito.' };
  return { recs: [{ ...newNote(c, text.trim().slice(0, 20_000)), ...(image ? { image } : {}) }], say: 'Guardado em Anotações.' };
}
export function addSpend(c: Ctx, text: string): Added {
  const p = parseMoney(text, c.today);
  if (!p.cents) return { recs: [], say: 'Faltou o valor. Diga, por exemplo, mercado 45,90.' };
  const title = p.title || 'Gasto';
  return { recs: [newMoney(c, { title, cents: p.cents, flow: 'out', date: p.date, category: kindOf(title) })], say: `${title}, ${brl(p.cents)}. Anotado.` };
}
export function addWish(c: Ctx, link: string, info: { title?: string; store?: string; cents?: number; abroad?: string }): Added {
  const title = info.title ?? `Item da ${info.store}`;
  return { recs: [{ ...newWish(c, title, { link, store: info.store, cents: info.cents, abroad: info.abroad, category: guessType(title, link), restUntil: restUntil(c.today) }), id: `wish:${stamp(link, new Date(c.now), 1440)}` }], say: `${title} está na Wishlist.` };
}
/** Aviso de outro app com o nome de um artista. Sem artista, nada é guardado. */
export function addToSee(c: Ctx, title: string, body: string): Added {
  const text = [title, body].map((t) => t.trim()).filter(Boolean).join(': '), who = whoIn(text, KNOWN);
  if (!who.length) return { recs: [], say: 'Nenhum artista nesse aviso.' };
  return { recs: [{ ...newMedia(c, 'kpop', text.slice(0, 140), { creator: nameOf(who[0]), link: findLink(text), tags: 'para ver' }), id: `media:${stamp(text, new Date(c.now), 1440)}` }], say: `Guardado para ver, ${nameOf(who[0])}.` };
}

/* ---------- perguntas ---------- */
const stepText = (s: Suggestion) => [s.title, s.step && (s.type === 'habit' ? `${s.step} já conta` : `Primeiro passo: ${s.step}`), s.minutes && `Uns ${s.minutes} minutos`].filter(Boolean).join('. ') + '.';
export const nowList = (db: Db, c: Ctx, energy?: Energy, skip: string[] = []): Suggestion[] => suggest(db, { today: c.today, time: c.time, energy }).filter((s) => !skip.includes(s.key));
export function sayNow(db: Db, c: Ctx, energy?: Energy): string {
  const busy = busyNow(db, c), s = nowList(db, c, energy)[0];
  if (busy && !energy) return `Agora é hora de ${busy === 'trabalho' ? 'trabalho' : busy}. O resto pode esperar.`;
  return s ? stepText(s) : 'Nada pedindo para agora. Pode descansar.';
}
export function sayDay(db: Db, c: Ctx, day: Day): string {
  const text = daySummary(db, day, c.today);
  return day === c.today ? text : text.replace('Vence hoje', 'Vence amanhã').replace('Nada marcado para hoje', 'Nada marcado para amanhã');
}
export function sayMoney(db: Db, c: Ctx): string {
  const o = overview(db, c.today), n = pendingBank(db).length;
  const known = all(db, 'money').some((m) => m.adjust) || o.free > 0;
  const wait = n ? ` Há ${n === 1 ? 'um gasto' : `${n} gastos`} para conferir, ainda fora dessa conta.` : '';
  if (!known) return `Ainda não sei o seu saldo. Escreva quanto você tem em Dinheiro.${wait}`;
  return `${o.after >= 0 ? `Devem sobrar ${brl(o.after)}` : `Vão faltar ${minus(o.after)}`} até o fim do mês.${wait}`;
}
const kpopOf = (db: Db, tz: string) => kpopItems(db, hereIn(tz));
export function sayKpop(db: Db, c: Ctx, tz: string): string {
  const list = kpopOf(db, tz), today = list.filter((i) => !i.month && i.day <= c.today && (i.end ?? i.day) >= c.today);
  if (today.length) return `Hoje: ${today.slice(0, 5).map((i) => `${labelOf(i)}${i.time ? ` às ${niceTime(i.time)}` : ''}`).join('; ')}.`;
  const next = upcoming(list, c.today)[0];
  return next ? `Hoje não tem nada. O próximo é ${labelOf(next)}, ${relativeDay(next.day, c.today)}.` : 'Hoje não tem nada marcado.';
}
/** Ao pôr para carregar à noite: um cuidado que falta e a primeira coisa de amanhã. */
export function sayNight(db: Db, c: Ctx): string {
  const care = careOf(db, c).find((h) => !h.done), day = addDays(c.today, c.time < '05:00' ? 0 : 1), first = [...eventsOn(db, day).filter((e) => !e.block).map((e) => ({ title: e.title, time: e.time })), ...itemsOn(db, day).filter((i) => !i.done).map((i) => ({ title: i.task.title, time: i.time }))].sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'))[0];
  return [care && `Antes de dormir: ${care.name}.`, first ? `Amanhã começa com ${first.title}${first.time ? ` às ${niceTime(first.time)}` : ''}.` : 'Amanhã está livre.', 'Boa noite.'].filter(Boolean).join(' ');
}

/* ---------- marcar ---------- */
export interface Care { id: string; name: string; done: boolean; amount?: number; target?: number; tone: number; icon?: string }
const careFrom = (db: Db, c: Ctx, h: Habit, goth: boolean): Care => { const l = logOf(db, h.id, c.today); return { id: h.id, name: h.name, tone: habitTone(h, goth), icon: h.icon, done: (h.target ?? 1) > 1 ? l?.level === 'full' : habitCounts(l), ...((h.target ?? 1) > 1 ? { amount: l?.amount ?? 0, target: h.target } : {}) }; };
export const careOf = (db: Db, c: Ctx, goth = false): Care[] => { const face = facesOf(habits(db).filter((h) => !h.paused)); return habitsOn(db, c.today).map((h) => careFrom(db, c, face.get(h.id) ?? h, goth)); };
/** Pelo id ou pelo nome, sem ligar para acento: "agua" acha "Beber água". */
export function habitBy(db: Db, text: string): Habit | undefined {
  const t = flat(text), list = all(db, 'habit').filter((h) => !h.paused && h.id !== WATER);
  return get(db, 'habit', text) ?? list.find((h) => flat(h.name) === t) ?? (t.length > 2 ? list.find((h) => flat(h.name).includes(t) || t.includes(flat(h.name))) : undefined);
}
/** Um toque soma um. Tocar em algo já completo só desmarca quando `flip` pede. */
export function markCare(db: Db, c: Ctx, text: string, flip = false): { recs: Change; say: string } {
  if (/^((beber|tomar) )?agua$/.test(flat(text)) && (get(db, 'habit', WATER) || !habitBy(db, text))) return drink(db, c, 250);
  const h = habitBy(db, text);
  if (!h) return { recs: [], say: `Não achei o cuidado "${text}" no pearl.` };
  const log = logOf(db, h.id, c.today);
  if ((h.target ?? 1) > 1) {
    const n = (log?.amount ?? 0) + 1;
    if (log?.level === 'full') return { recs: flip ? setHabitAmount(db, c, h, c.today, 0) : [], say: flip ? `${h.name} voltou para zero.` : `${h.name} já está completo hoje.` };
    return { recs: setHabitAmount(db, c, h, c.today, n), say: `${h.name}: ${n} de ${h.target}${h.unit ? ` ${h.unit}` : ''}.` };
  }
  if (habitCounts(log)) return { recs: flip ? setHabit(db, c, h, c.today, 'none') : [], say: flip ? `${h.name} desmarcado.` : `${h.name} já estava feito.` };
  return { recs: setHabit(db, c, h, c.today, 'full', h.target), say: `${h.name}, feito.` };
}
/** O widget só soma depois do primeiro copo anotado no app: a porta não pode criar a água. */
export function drink(db: Db, c: Ctx, ml: number): { recs: Change; say: string } {
  if (!get(db, 'habit', WATER)) return { recs: [], say: 'Anote o primeiro copo em Hábitos, no pearl. Depois funciona por aqui.' };
  if (!(ml > 0 && ml <= 5000)) return { recs: [], say: 'Diga quantos mL foram.' };
  const recs = addWater(db, c, c.today, ml), n = recs.find((r) => r.kind === 'habitLog');
  return { recs, say: `Água: ${liters(n?.kind === 'habitLog' ? n.amount ?? 0 : 0)} de ${liters(waterGoal(db))}.` };
}
export function markDone(db: Db, c: Ctx, key: string): { recs: Change; say: string } {
  const i = itemByKey(db, key);
  if (i && !i.done && isLive(i.task)) return { recs: completeTask(db, c, i), say: `${i.task.title}, feito.` };
  if (i) return { recs: [], say: 'Essa já estava feita.' };
  return get(db, 'habit', key) ? markCare(db, c, key) : { recs: [], say: 'Não achei essa tarefa.' };
}
export function confirm(db: Db, c: Ctx, id?: string): { recs: Change; say: string } {
  const b = id ? get(db, 'bank', id) : pendingBank(db)[0];
  if (!b) return { recs: [], say: 'Nada para conferir.' };
  const recs = acceptBank(db, c, b);
  return { recs, say: `${b.title || 'Gasto'}, ${brl(b.cents ?? 0)}. Conferido.` };
}
export const focus = (db: Db, c: Ctx, minutes: number, label: string): { recs: Change; say: string } => {
  const n = Math.min(600, Math.round(minutes));
  return n >= 1 ? { recs: logFocus(db, c, label.trim() || 'Foco', n), say: `${n} minutos de foco registrados.` } : { recs: [], say: 'Diga quantos minutos foram.' };
};

/* ---------- widgets ---------- */
/** Os dias marcados de cada hábito, que o banco manda resumidos: [dia, nível, quantidade]. */
export type Marks = Record<string, [Day, HabitLog['level'], number | null][]>;
/** Junta os dias antigos aos registros, sem passar por cima do que já veio inteiro. */
export function withMarks(db: Db, marks: Marks): Db {
  const out = new Map(db);
  for (const [habitId, days] of Object.entries(marks)) for (const [date, level, amount] of days) { const id = `log:${habitId}:${date}`; if (!out.has(id)) out.set(id, { id, kind: 'habitLog', habitId, date, level, amount: amount ?? undefined, createdAt: date, updatedAt: date }); }
  return out;
}
/** Um medidor por hábito, com a mesma cor da página. Em várias horas no dia, o toque marca a próxima que falta. Sem o histórico do banco, não há o que desenhar. */
export function metersOf(db: Db, c: Ctx, goth: boolean, marks?: Marks) {
  if (!marks) return undefined;
  const full = withMarks(db, marks), list = habits(full).filter((h) => !h.paused).slice(0, 12), first = firstDay(full, list, c.today);
  return families(list).map((fam) => {
    const f = habitFacts(full, fam.parts, c.today), face = faceOf(fam), mine = onDay(full, fam.parts, c.today), cares = mine.map((h) => careFrom(full, c, h, goth)), n = cares.filter((x) => x.done).length;
    const one = fam.parts.length < 2 ? careFrom(full, c, fam.parts[0], goth) : { id: (cares.find((x) => !x.done) ?? cares[cares.length - 1])?.id ?? fam.id, name: fam.name, tone: habitTone(face, goth), icon: face.icon, done: n > 0 && n === cares.length, ...(cares.length > 1 ? { amount: n, target: cares.length } : {}) };
    return { ...one, unit: fam.parts.length < 2 ? face.unit : 'hoje', map: meterText(full, fam.parts, c.today, first), week: f.week, due: f.weekDue, row: f.row };
  });
}
export interface UsRaw { name?: string; post?: { id: string; text?: string; photo?: string; card?: string; at: string }; plans?: UsRow[] }
const kpopLine = (i: Item, today: Day) => ({ who: i.act ?? (i.who[0] ? nameOf(i.who[0]) : ''), name: i.own ? i.title : [eventOf(i), i.city].filter(Boolean).join(', '), when: relativeDay(i.day < today ? today : i.day, today), time: i.time ? niceTime(i.time) : undefined, day: i.day });
/** Tudo que os cartões da tela do celular mostram, em uma resposta só. Nada de atrasadas, porcentagem ou contagem. */
export function board(db: Db, c: Ctx, tz: string, goth: boolean, us?: UsRaw | null, marks?: Marks) {
  const s = settingsOf(db), busy = busyNow(db, c), now = nowList(db, c), items = itemsOn(db, c.today), next = nextEvent(db, c.today, c.time, 30);
  const o = overview(db, c.today), known = all(db, 'money').some((m) => m.adjust) || o.free > 0;
  const bank = pendingBank(db), wishes = all(db, 'wish').filter((w) => !['got', 'removed', 'redeemed'].includes(w.status)).sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || b.createdAt.localeCompare(a.createdAt));
  const loved = wishes.filter((w) => w.favorite), pool = loved.length ? loved : wishes, wish = pool[Math.floor(toDate(c.today).getTime() / 86_400_000) % (pool.length || 1)];
  const jar = wish && jarOfWish(db, wish.id), media = all(db, 'media').filter(active).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const home = homeOf(s, true), memo = home.find((w) => w.type === 'memo' && w.text?.trim())?.text?.trim();
  const tone = (r: Task | CalEvent) => toneOf(db, categoryOf(db, r));
  const here = hereIn(tz), plan = (us?.plans ?? []).filter((p) => p.kind === 'plan' && !p.data.off && agreed(us!.plans!, p)).flatMap((p) => { const t = nextTime(p, c.now); return t ? [{ title: p.data.title, start: t[0] }] : []; }).sort((a, b) => a.start.localeCompare(b.start))[0];
  return {
    v: 1, goth, at: c.now, today: longDay(c.today),
    busy: busy && (busy === 'trabalho' ? 'Hora do trabalho. O resto pode esperar.' : `Agora: ${busy}`),
    now: now.slice(0, 6).map((x) => ({ key: x.key, title: x.title, step: x.step, minutes: x.minutes, care: x.type === 'habit' })),
    care: careOf(db, c, goth).slice(0, 8), meters: metersOf(db, c, goth, marks),
    water: { ready: !!get(db, 'habit', WATER), ml: waterOn(db, c.today), goal: waterGoal(db), now: liters(waterOn(db, c.today)), of: liters(waterGoal(db)) },
    tasks: items.filter((i) => !i.done).slice(0, 8).map((i) => ({ key: i.key, title: i.task.title, time: i.time ? niceTime(i.time) : undefined, tone: tone(i.task) })), any: items.length > 0,
    next: next && { title: next.event.title, tone: tone(next.event), when: [relativeDay(next.day, c.today), next.event.time && niceTime(next.event.time)].filter(Boolean).join(', '), short: next.event.time && next.day === c.today ? niceTime(next.event.time) : relativeDay(next.day, c.today) },
    // O que se repete quase todo dia aparece só em hoje, como na agenda. Assim o que é diferente na semana não fica escondido.
    week: range(c.today, addDays(c.today, 6)).map((day) => ({ day, name: WEEKDAYS[weekday(day)].slice(0, 3), n: Number(day.slice(8)), items: [...eventsOn(db, day).filter((e) => !e.block && (day === c.today || !frequent(e))).map((e) => ({ id: e.id, title: e.title, event: true, time: e.time && niceTime(e.time), tone: tone(e) })), ...itemsOn(db, day).filter((i) => !i.done && (day === c.today || !frequent(i.task) || !usual(i))).map((i) => ({ id: i.key, title: i.task.title, event: false, time: i.time && niceTime(i.time), tone: tone(i.task) }))].slice(0, 6) })),
    // Uma turnê com várias cidades ocupa uma linha só, com a mais perto.
    kpop: tours(upcoming(kpopOf(db, tz), c.today)).slice(0, 7).map((t) => kpopLine(t.item, c.today)),
    house: homeOn(db, c),
    money: known ? { label: o.after >= 0 ? 'Deve sobrar' : 'Vai faltar', value: minus(o.after) } : { label: 'Dinheiro', value: 'Falta o saldo' },
    bank: { count: bank.length, first: bank[0] && { id: bank[0].id, title: bank[0].title || 'Aviso do banco', value: brl(bank[0].cents ?? 0), in: bank[0].flow === 'in' } },
    wish: wish && { id: wish.id, title: wish.title, price: wish.cents ? brl(wish.cents) : wish.abroad, saved: jar ? brl(jarBalance(db, jar.id)) : undefined },
    media: media && { id: media.id, title: media.title, sub: where(media) || undefined },
    memo, phrase: phraseOf(home.find((w) => w.type === 'quote')?.text, c.today), photo: home.filter((w) => w.type === 'photo').map((w) => `photo:w-${w.id}`)[0],
    us: us ? { name: us.name || 'us', post: us.post && { id: us.post.id, text: us.post.text || us.post.card || '', photo: us.post.photo, when: (() => { const h = here(us.post!.at); return h.day === c.today ? niceTime(h.time) : relativeDay(h.day, c.today); })() }, plan: plan && { title: plan.title ?? 'Plano', when: (() => { const h = here(plan.start); return `${relativeDay(h.day, c.today)}, ${niceTime(h.time)}`; })() } } : null,
  };
}
/** As tarefas da casa: uma por cômodo que pede algo hoje e, se sobrar lugar, o que vem depois. */
export function homeOn(db: Db, c: Ctx) {
  const rooms = houseOf(db, c.today), line = (r: (typeof rooms)[number], now: boolean) => { const i = turnIn(db, r); return i && { key: i.key, title: i.task.title, room: r.name, now, time: now && i.time ? niceTime(i.time) : undefined }; };
  const busy = rooms.filter((r) => r.today).map((r) => line(r, true)), later = rooms.filter((r) => !r.today).map((r) => line(r, false));
  return { left: rooms.reduce((n, r) => n + r.today, 0), shining: rooms.filter((r) => r.shining).length, items: [...busy, ...later].filter((x) => !!x).slice(0, 6) };
}
export type Board = ReturnType<typeof board>;

/* ---------- agenda para outros calendários ---------- */
const esc = (t: string) => t.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
/** Linhas de até 75 bytes, como o formato pede, sem partir uma letra ao meio. */
const fold = (line: string) => { const out = ['']; let size = 0; for (const ch of line) { const n = new TextEncoder().encode(ch).length; if (size + n > 73) { out.push(''); size = 1; } out[out.length - 1] += ch; size += n; } return out.join('\r\n '); };
export function calendar(db: Db, c: Ctx, tz: string): string {
  const from = addDays(c.today, -31), to = addDays(c.today, 366), z = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, ''), day = (d: Day) => d.replace(/-/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Juki//Agenda//PT', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:pearl', `X-WR-TIMEZONE:${tz}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  const seen = new Set<string>();
  for (const d of range(from, to)) for (const e of eventsOn(db, d)) {
    if (isApart(e.area)) continue;
    const long = !e.rule && e.endDate && e.endDate > e.date ? e.endDate : undefined, uid = e.rule ? `${e.id}-${d}` : e.id;
    if (seen.has(uid)) continue;
    seen.add(uid);
    const first = e.rule ? d : e.date;
    lines.push('BEGIN:VEVENT', `UID:${esc(uid)}@juki`, `DTSTAMP:${z(new Date(e.updatedAt || c.now))}`, `SUMMARY:${esc(e.title)}`);
    if (e.time && !long) {
      const a = instantIn(tz, first, e.time), len = e.endTime ? (minutesOf(e.endTime) - minutesOf(e.time) + 1440) % 1440 || 60 : 60;
      lines.push(`DTSTART:${z(a)}`, `DTEND:${z(new Date(a.getTime() + len * 60_000))}`);
    } else lines.push(`DTSTART;VALUE=DATE:${day(first)}`, `DTEND;VALUE=DATE:${day(addDays(long ?? first, 1))}`);
    lines.push('END:VEVENT');
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
/** Só o que tem valor segue para o banco. Nos campos do botão, o que falta aqui é apagado lá. */
export const settle = (r: Rec): Record<string, unknown> => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined));
