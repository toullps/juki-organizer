import { completeTask, moveItem, setHabit, type Change, type Ctx } from './actions';
import { addDays, niceTime, range, toDate, toDay, clock, type Day } from './dates';
import { worksOn } from './folgas';
import { deadlinesOn, eventsOn, goalDeadlinesOn, leaveAt, habitCounts, habitsOn, isLive, itemByKey, itemsOn, logOf, occurrenceOf, projectDeadlinesOn } from './items';
import { releasesOn } from './library';
import { brl, pendingBills, pendingLines } from './money';
import { all, get, settingsOf, type Db, type Settings } from './model';
import { addWater, waterGoal, waterOn } from './water';

/** Avisos são sempre calculados dos registros. O servidor recebe só a lista pronta e envia na hora. */
export type NoticeKind = 'summary' | 'task' | 'event' | 'habit' | 'bill' | 'deadline' | 'media' | 'note' | 'water';
export interface Notice { ref: string; kind: NoticeKind; at: Date; title: string; body: string }
export const HORIZON = 30;
const INSIST_DAYS = 7;
const LIMIT = 500;
/** A água só é lembrada de dia. */
const WATER_FROM = 9, WATER_TO = 21;
const INSISTENT: NoticeKind[] = ['task', 'event', 'habit', 'bill'];

export const when = (day: Day, time: string): Date => { const d = toDate(day); d.setHours(Number(time.slice(0, 2)), Number(time.slice(3, 5)), 0, 0); return d; };
const plus = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000);
const nudgeId = (ref: string) => `nudge:${ref}`;
const list = (names: string[], max = 3) => names.length <= max ? names.join(names.length === 2 ? ' e ' : ', ') : `${names.slice(0, max).join(', ')} e mais ${names.length - max}`;
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Fim do período de silêncio ou de trabalho em que `at` cai, se cair em algum. */
export function holdUntil(s: Settings, at: Date): Date | undefined {
  const r = s.remind, day = toDay(at), time = clock(at);
  if (r.quiet && r.from !== r.to) {
    const over = r.from > r.to;
    if (over ? time >= r.from || time < r.to : time >= r.from && time < r.to) return when(over && time >= r.from ? addDays(day, 1) : day, r.to);
  }
  if (!r.atWork && s.work && worksOn(s, day) && time >= s.work.start && time < s.work.end) return when(day, s.work.end);
  return undefined;
}
function afterHold(s: Settings, at: Date): Date {
  let d = at;
  for (let i = 0; i < 4; i++) { const next = holdUntil(s, d); if (!next) break; d = next; }
  return d;
}
/** Resumo do dia: o que tem hora primeiro, poucas palavras. */
export function daySummary(db: Db, day: Day, today: Day): string {
  const events = eventsOn(db, day, true).filter((e) => !e.block).map((e) => (e.time ? `${e.title} às ${niceTime(e.time)}` : e.title));
  const tasks = itemsOn(db, day).filter((i) => !i.done).map((i) => i.task.title);
  const lines = pendingLines(db, day < today ? day : today, day).filter((l) => l.money.flow === 'out' && l.date === day).map((l) => l.money.title);
  const dues = [...lines, ...pendingBills(db, today, day).filter((b) => b.due === day).map((b) => `Fatura ${b.card.name}`), ...deadlinesOn(db, day).map((t) => t.title), ...[...projectDeadlinesOn(db, day), ...goalDeadlinesOn(db, day)].map((p) => p.name)];
  const parts = [
    events.length && `${list(events)}.`,
    tasks.length && `${tasks.length === 1 ? 'Uma tarefa' : `${tasks.length} tarefas`}: ${list(tasks)}.`,
    dues.length && `Vence hoje: ${list(dues)}.`,
  ].filter(Boolean);
  return cut(parts.join(' ') || 'Nada marcado para hoje.', 240);
}
/** Um aviso por item, no horário certo, já com adiamentos e respostas. */
export function notices(db: Db, from: Day, to: Day): Notice[] {
  const s = settingsOf(db), r = s.remind;
  const out: Notice[] = [];
  const add = (n: Notice, exact: boolean) => {
    const answer = get(db, 'nudge', nudgeId(n.ref));
    if (answer?.seen) return;
    // Horário marcado pela pessoa toca na hora, mesmo no silêncio. O resto espera o silêncio acabar.
    out.push({ ...n, at: answer?.until ? new Date(answer.until) : exact ? n.at : afterHold(s, n.at) });
  };
  for (const day of range(from, to)) {
    if (r.summary) add({ ref: `resumo|${day}`, kind: 'summary', at: when(day, r.summaryAt), title: 'Seu dia', body: daySummary(db, day, from) }, true);
    if (r.events) for (const e of eventsOn(db, day, true)) {
      const leave = e.block || (!e.rule && e.date !== day) ? undefined : leaveAt(e);
      if (leave) add({ ref: `leave|${e.id}|${day}|${e.time}`, kind: 'event', at: when(day, leave), title: e.title, body: `Hora de sair. Começa às ${niceTime(e.time!)}` }, true);
      // A hora de sair toma o lugar do aviso padrão; o escolhido à mão continua.
      const before = e.remind ?? (leave ? 'off' : r.before);
      // Em vários dias seguidos, só o primeiro avisa.
      if (!e.time || e.block || before === 'off' || (!e.rule && e.date !== day)) continue;
      add({ ref: `event|${e.id}|${day}|${e.time}`, kind: 'event', at: plus(when(day, e.time), -before), title: e.title, body: before >= 1440 ? `Amanhã às ${niceTime(e.time)}` : `Hoje às ${niceTime(e.time)}` }, true);
    }
    // Sem hora não há quando avisar no dia: o aviso vem na véspera. Rotina de toda semana fica só no resumo.
    if (r.events) for (const e of eventsOn(db, day, true)) {
      if (e.time || e.block || e.remind === 'off' || e.rule?.freq === 'day' || e.rule?.freq === 'week' || (!e.rule && e.date !== day)) continue;
      add({ ref: `day|${e.id}|${day}`, kind: 'deadline', at: when(addDays(day, -1), r.noticeAt), title: e.title, body: 'É amanhã' }, false);
    }
    if (r.tasks) for (const i of itemsOn(db, day)) {
      const before = i.task.remind ?? 0;
      if (i.done || !i.time || before === 'off' || (!i.occ && i.task.date !== day)) continue;
      add({ ref: `task|${i.key}|${day}|${i.time}`, kind: 'task', at: plus(when(day, i.time), -before), title: i.task.title, body: i.task.firstStep ? `Primeiro, ${i.task.firstStep}` : `Marcada para ${niceTime(i.time)}` }, true);
    }
    if (r.habits) for (const h of habitsOn(db, day)) {
      const log = logOf(db, h.id, day);
      if (!h.time || habitCounts(log) || log?.level === 'rest') continue;
      add({ ref: `habit|${h.id}|${day}|${h.time}`, kind: 'habit', at: when(day, h.time), title: h.name, body: h.minimum ? `${h.minimum} já conta` : 'Um pouquinho já conta' }, true);
    }
    if (r.dues) {
      const eve = addDays(day, -1);
      for (const t of deadlinesOn(db, day)) add({ ref: `deadline|${t.id}|${day}`, kind: 'deadline', at: when(eve, r.noticeAt), title: t.title, body: 'O prazo é amanhã' }, false);
      for (const p of projectDeadlinesOn(db, day)) add({ ref: `project|${p.id}|${day}`, kind: 'deadline', at: when(eve, r.noticeAt), title: p.name, body: 'O prazo do projeto é amanhã' }, false);
      for (const g of goalDeadlinesOn(db, day)) add({ ref: `goal|${g.id}|${day}`, kind: 'deadline', at: when(eve, r.noticeAt), title: g.name, body: 'O prazo da meta é amanhã' }, false);
    }
    if (r.releases) for (const m of releasesOn(db, day)) add({ ref: `media|${m.id}|${day}`, kind: 'media', at: when(day, r.noticeAt), title: m.title, body: 'Estreia hoje' }, false);
  }
  // O texto da anotação não vai no aviso: ele aparece com a tela bloqueada.
  if (r.notes) for (const n of all(db, 'note')) if (n.showOn && n.showOn >= from && n.showOn <= to && (!n.status || n.status === 'open')) add({ ref: `note|${n.id}|${n.showOn}`, kind: 'note', at: when(n.showOn, r.noticeAt), title: 'Uma anotação para hoje', body: 'Você pediu para ver de novo' }, false);
  // Só os próximos dias, para não tomar o lugar dos outros avisos. No silêncio ou no trabalho, esta vez é pulada.
  if (r.water > 0) for (const day of range(from, addDays(from, INSIST_DAYS) < to ? addDays(from, INSIST_DAYS) : to)) {
    if (waterOn(db, day) >= waterGoal(db)) continue;
    for (let h = WATER_FROM; h <= WATER_TO; h += r.water) { const time = `${String(h).padStart(2, '0')}:00`; if (!holdUntil(s, when(day, time))) add({ ref: `water|agua|${day}|${time}`, kind: 'water', at: when(day, time), title: 'Água', body: 'Hora de um copo' }, true); }
  }
  if (r.dues) {
    const due = (ref: string, day: Day, title: string, cents: number) => { if (day >= from) add({ ref, kind: 'bill', at: when(day, r.noticeAt), title, body: `Vence hoje, ${brl(cents)}` }, false); };
    for (const l of pendingLines(db, from, to)) if (l.money.flow === 'out' && !l.money.adjust) due(`bill|${l.money.id}|${l.date}`, l.date, l.money.title, l.cents);
    for (const b of pendingBills(db, from, to)) if (b.due <= to) due(`invoice|${b.key}`, b.due, `Fatura ${b.card.name}`, b.left);
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
export interface Queued { id: string; at: string; message: { title: string; body: string; tag: string; url: string; ask?: boolean; silent: boolean } }
/** Lista pronta para o servidor, com as repetições. As repetições vão até uma semana à frente; o primeiro aviso, até 30 dias. */
export function queue(db: Db, now: Date): Queued[] {
  const s = settingsOf(db), r = s.remind, today = toDay(now);
  if (!r.on) return [];
  const near = plus(now, INSIST_DAYS * 1440);
  const out: Queued[] = [], again: Queued[] = [];
  for (const n of notices(db, addDays(today, -1), addDays(today, HORIZON))) {
    const message = {
      title: r.discreet ? 'pearl' : cut(n.title, 80), body: r.discreet ? (n.kind === 'summary' ? 'O resumo do dia está pronto' : 'Você tem um aviso') : cut(n.body, 240),
      tag: n.ref, url: n.kind === 'summary' ? '/' : `/aviso/${encodeURIComponent(n.ref)}`, silent: r.silent, ...(n.kind === 'task' || n.kind === 'habit' || n.kind === 'water' ? { ask: true } : {}),
    };
    const repeats = r.insist && INSISTENT.includes(n.kind) && n.at < near ? r.times : 0;
    for (let i = 0; i <= repeats; i++) {
      const at = plus(n.at, i * r.every);
      // Depois que o compromisso começa, insistir não ajuda mais.
      if (n.kind === 'event' && i > 0 && at > eventStart(n.ref)) break;
      if (at <= now || (i > 0 && holdUntil(s, at))) continue;
      (i ? again : out).push({ id: `${n.ref}#${i}`, at: at.toISOString(), message });
    }
  }
  // O fim do foco foi pedido agora há pouco, então toca mesmo no silêncio.
  const f = s.focusEnd;
  if (f && new Date(f.at) > now) out.push({ id: `foco|${f.at}#0`, at: f.at, message: { title: r.discreet ? 'pearl' : 'Tempo!', body: r.discreet ? 'Você tem um aviso' : cut(f.title, 240), tag: 'foco', url: `/foco/${encodeURIComponent(f.key)}`, silent: r.silent } });
  const byTime = (a: Queued, b: Queued) => a.at.localeCompare(b.at);
  // Com muita coisa marcada, são as repetições mais distantes que ficam de fora, nunca o primeiro aviso de algo.
  const first = out.sort(byTime).slice(0, LIMIT);
  return [...first, ...again.sort(byTime).slice(0, LIMIT - first.length)].sort(byTime);
}
const eventStart = (ref: string) => { const [, , day, time] = ref.split('|'); return when(day, time); };
/** Aviso que já tocou nas últimas horas e ainda espera resposta. Um só, para não encher a tela. */
export function waiting(db: Db, now: Date): Notice | undefined {
  if (!settingsOf(db).remind.insist) return undefined;
  const today = toDay(now);
  return notices(db, addDays(today, -1), addDays(today, 1)).filter((n) => INSISTENT.includes(n.kind) && n.at <= now && n.at > plus(now, -180) && !(n.kind === 'event' && plus(eventStart(n.ref), 15) < now)).at(-1);
}

export function noticeOf(db: Db, ref: string): { kind: NoticeKind; title: string; body: string; id: string; open: boolean } | undefined {
  const [type, id, day, time] = ref.split('|');
  if (type === 'task') { const i = itemByKey(db, id); return !i || (i.occ && occurrenceOf(db, i.task.id, i.occ)?.status === 'skipped') ? undefined : { kind: 'task', id, title: i.task.title, body: time ? `Marcada para ${niceTime(time)}` : '', open: !i.done && isLive(i.task) }; }
  if (type === 'event' || type === 'day') { const e = get(db, 'event', id); return !e || e.skip?.includes(day) ? undefined : { kind: 'event', id, title: e.title, body: time ? `Às ${niceTime(time)}` : 'O dia todo', open: true }; }
  if (type === 'leave') { const e = get(db, 'event', id); return !e || e.skip?.includes(day) ? undefined : { kind: 'event', id, title: e.title, body: time ? `Hora de sair. Começa às ${niceTime(time)}` : '', open: true }; }
  if (type === 'habit') { const h = get(db, 'habit', id); return h && { kind: 'habit', id, title: h.name, body: h.minimum ? `${h.minimum} já conta` : '', open: !habitCounts(logOf(db, id, day)) }; }
  if (type === 'deadline') { const t = get(db, 'task', id); return t && { kind: 'deadline', id, title: t.title, body: 'O prazo é amanhã', open: isLive(t) }; }
  if (type === 'project') { const p = get(db, 'project', id); return p && { kind: 'deadline', id, title: p.name, body: 'O prazo do projeto está perto', open: p.status !== 'done' }; }
  if (type === 'goal') { const g = get(db, 'goal', id); return g && { kind: 'deadline', id, title: g.name, body: 'O prazo da meta está perto', open: g.status === 'open' || g.status === 'paused' }; }
  if (type === 'note') { const n = get(db, 'note', id); return n && { kind: 'note', id, title: 'Uma anotação para hoje', body: 'Você pediu para ver de novo', open: !n.status || n.status === 'open' }; }
  if (type === 'water') return { kind: 'water', id, title: 'Água', body: 'Hora de um copo', open: waterOn(db, day) < waterGoal(db) };
  if (type === 'media') { const m = get(db, 'media', id); return m && { kind: 'media', id, title: m.title, body: 'Estreia hoje', open: true }; }
  if (type === 'bill') { const m = get(db, 'money', id); return m && { kind: 'bill', id: m.id, title: m.title, body: 'Vence hoje', open: true }; }
  if (type === 'invoice') return { kind: 'bill', id: '', title: 'Fatura do cartão', body: 'Vence hoje', open: true };
  return undefined;
}
const answer = (db: Db, c: Ctx, ref: string, f: { seen?: boolean; until?: string }): Change => [{ ...(get(db, 'nudge', nudgeId(ref)) ?? { ...c.base(nudgeId(ref)), kind: 'nudge' as const, ref }), seen: undefined, until: undefined, ...f }];
export const seen = (db: Db, c: Ctx, ref: string): Change => answer(db, c, ref, { seen: true });
export const snooze = (db: Db, c: Ctx, ref: string, minutes: number): Change => answer(db, c, ref, { until: plus(new Date(c.now), minutes).toISOString() });
/** "Feito" conclui o item de verdade; o aviso some porque o item deixou de estar aberto. */
export function markDone(db: Db, c: Ctx, ref: string): Change {
  const [type, id, day] = ref.split('|');
  if (type === 'task') { const i = itemByKey(db, id); return i && !i.done && isLive(i.task) ? completeTask(db, c, i) : []; }
  if (type === 'habit') { const h = get(db, 'habit', id); return h && !habitCounts(logOf(db, id, day)) ? setHabit(db, c, h, day, 'full', h.target) : []; }
  if (type === 'water') return [...addWater(db, c, day, 250), ...seen(db, c, ref)];
  return seen(db, c, ref);
}
export function toTomorrow(db: Db, c: Ctx, ref: string): Change {
  const i = itemByKey(db, ref.split('|')[1]);
  return i ? moveItem(db, c, i, addDays(c.today, 1)) : [];
}
