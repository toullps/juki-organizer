import { addDays, type Day } from './dates';
import { all, get, isApart, settingsOf, type CalEvent, type Db, type Habit, type HabitLog, type Occurrence, type Rule, type Task } from './model';
import { nextOccurrence, occursOn } from './recurrence';
import { isWaterHabit, WATER, waterFirst } from './water';

/** Uma tarefa em um dia. Tarefas que se repetem viram um item por ocorrência, sem duplicar o registro. */
export interface TaskItem {
  key: string;
  task: Task;
  /** Dia original da ocorrência, quando a tarefa se repete. */
  occ?: Day;
  day?: Day;
  /** Horário desta vez: o da tarefa, ou o que foi mudado só neste dia. */
  time?: string;
  done: boolean;
}
export const occId = (taskId: string, date: Day) => `occ:${taskId}:${date}`;
export const occurrenceOf = (db: Db, taskId: string, date: Day): Occurrence | undefined => get(db, 'occurrence', occId(taskId, date));
export const isLive = (t: Task) => t.status === 'open' || t.status === 'doing';

const occItem = (task: Task, occ: Day, o?: Occurrence): TaskItem => ({ key: `${task.id}@${occ}`, task, occ, day: o?.movedTo ?? occ, time: o?.time ?? task.time, done: o?.status === 'done' });
/** Tarefa ou compromisso de vários dias seguidos. */
export const lastDay = (r: { date?: Day; endDate?: Day; rule?: unknown }): Day | undefined => (!r.rule && r.date && r.endDate && r.endDate > r.date ? r.endDate : r.date);
export const covers = (r: { date?: Day; endDate?: Day; rule?: unknown }, day: Day): boolean => !!r.date && r.date <= day && day <= lastDay(r)!;
const plainItem = (task: Task): TaskItem => ({ key: task.id, task, day: task.date, time: task.time, done: task.status === 'done' });

/** A viagem em que o dia cai, se houver. */
export const tripOn = (db: Db, day: Day) => settingsOf(db).trips?.find((t) => day >= t.from && day <= t.to);
/** Na viagem, as rotinas da casa esperam. O que tem data marcada à mão continua. */
const waits = (t: Task, trip: unknown) => !!trip && t.area === 'Casa';

export function itemsOn(db: Db, day: Day): TaskItem[] {
  const out: TaskItem[] = [], trip = tripOn(db, day);
  const moved = new Map<string, Occurrence[]>();
  for (const o of all(db, 'occurrence')) {
    if ((o.movedTo ?? o.date) !== day || o.status === 'skipped') continue;
    moved.set(o.taskId, [...(moved.get(o.taskId) ?? []), o]);
  }
  for (const t of all(db, 'task')) {
    if (!t.rule || !t.date) {
      if ((isLive(t) && covers(t, day)) || (t.status === 'done' && (t.date ? covers(t, day) : t.doneOn === day))) out.push(plainItem(t));
      continue;
    }
    const records = moved.get(t.id) ?? [];
    for (const o of records) if (o.status === 'done' || isLive(t)) out.push(occItem(t, o.date, o));
    if (isLive(t) && !waits(t, trip) && !occurrenceOf(db, t.id, day) && occursOn(t.rule, t.date, day)) out.push(occItem(t, day));
  }
  return out.sort(byDay);
}
/** Acontece quase todo dia (quatro vezes por semana ou mais). No mês vira uma linha só, em vez de encher os quadradinhos. */
export const frequent = (r: { rule?: Rule }): boolean => !!r.rule && r.rule.every === 1 && (r.rule.freq === 'day' || (r.rule.freq === 'week' && (r.rule.weekdays?.length ?? 0) >= 4));
/** Esta vez está igual às outras: no dia e no horário de sempre. */
export const usual = (i: TaskItem): boolean => i.day === i.occ && i.time === i.task.time;
/** Vezes que saíram do padrão e ainda estão por vir: puladas, em outro dia ou em outro horário. */
export const changedTimes = (db: Db, t: Task, from: Day): Occurrence[] =>
  all(db, 'occurrence').filter((o) => o.taskId === t.id && o.status !== 'done' && (o.movedTo && o.movedTo > o.date ? o.movedTo : o.date) >= from && (o.status === 'skipped' || (!!o.movedTo && o.movedTo !== o.date) || (!!o.time && o.time !== t.time))).sort((a, b) => a.date.localeCompare(b.date));
/** Dias em que uma tarefa frequente não vai acontecer, por ter sido pulada ou levada para outro dia. */
export const missedOn = (db: Db, day: Day): { task: Task; occ: Occurrence }[] => all(db, 'occurrence').flatMap((occ) => {
  if (occ.date !== day || (occ.status !== 'skipped' && (!occ.movedTo || occ.movedTo === day))) return [];
  const task = get(db, 'task', occ.taskId);
  return task?.date && isLive(task) && frequent(task) && occursOn(task.rule!, task.date, day) ? [{ task, occ }] : [];
});
/** Ordem dentro de um dia: em andamento, com horário, prioridade, mais antiga. */
export function byDay(a: TaskItem, b: TaskItem): number {
  return Number(a.done) - Number(b.done)
    || Number(b.task.status === 'doing') - Number(a.task.status === 'doing')
    || (a.time ?? '99').localeCompare(b.time ?? '99')
    || (a.task.priority ?? 4) - (b.task.priority ?? 4)
    || a.task.createdAt.localeCompare(b.task.createdAt);
}
export const notDone = (items: TaskItem[]): TaskItem[] => items.filter((i) => !i.done);
export function itemByKey(db: Db, key: string): TaskItem | undefined {
  const [id, occ] = key.split('@');
  const task = get(db, 'task', id);
  if (!task) return undefined;
  return occ ? occItem(task, occ, occurrenceOf(db, id, occ)) : plainItem(task);
}
/** Próxima vez de uma tarefa: a própria data, ou a primeira ocorrência ainda aberta a partir de `from`. */
export function nextItem(db: Db, t: Task, from: Day): TaskItem | undefined {
  if (!t.rule || !t.date) return plainItem(t);
  let d: Day | undefined = from;
  for (let i = 0; i < 60; i++) {
    d = nextOccurrence(t.rule, t.date, d!);
    if (!d) return undefined;
    const o = occurrenceOf(db, t.id, d);
    if ((!o || o.status === 'open') && !(o?.movedTo === undefined && waits(t, tripOn(db, d)))) return occItem(t, d, o);
    d = addDays(d, 1);
  }
  return undefined;
}

export type TaskView = 'today' | 'tomorrow' | 'week' | 'next' | 'undated' | 'review' | 'doing' | 'done' | 'archived';
/** Só tarefas avulsas ficam para rever. Uma repetição perdida apenas dá lugar à próxima. */
export const leftBehind = (db: Db, today: Day): TaskItem[] =>
  all(db, 'task').filter((t) => isLive(t) && !t.rule && ((t.date && lastDay(t)! < today) || (t.deadline && t.deadline < today))).map(plainItem);

export function taskView(db: Db, view: TaskView, today: Day): TaskItem[] {
  const tasks = all(db, 'task');
  const open = (i: TaskItem) => !i.done;
  switch (view) {
    case 'today': return itemsOn(db, today);
    case 'tomorrow': return itemsOn(db, addDays(today, 1)).filter(open);
    case 'week': return [...new Map(Array.from({ length: 7 }, (_, i) => itemsOn(db, addDays(today, i)).filter(open)).flat().reverse().map((i) => [i.key, i] as const)).values()].reverse();
    case 'next': {
      const from = addDays(today, 1);
      return tasks.filter((t) => isLive(t) && t.date && (t.rule || t.date >= from)).map((t) => nextItem(db, t, from)).filter((i) => !!i).sort((a, b) => a.day!.localeCompare(b.day!) || byDay(a, b));
    }
    case 'undated': return tasks.filter((t) => isLive(t) && !t.date).map(plainItem).sort(byDay);
    case 'review': return leftBehind(db, today).sort((a, b) => (b.day ?? '').localeCompare(a.day ?? ''));
    case 'doing': return tasks.filter((t) => t.status === 'doing').map((t) => nextItem(db, t, today) ?? plainItem(t));
    case 'done': return [
      ...tasks.filter((t) => t.status === 'done').map(plainItem),
      ...all(db, 'occurrence').filter((o) => o.status === 'done').flatMap((o) => { const t = get(db, 'task', o.taskId); return t ? [occItem(t, o.date, o)] : []; }),
    ].sort((a, b) => (doneDay(db, b) ?? '').localeCompare(doneDay(db, a) ?? ''));
    case 'archived': return tasks.filter((t) => t.status === 'archived' || t.status === 'cancelled').map(plainItem);
  }
}
export const doneDay = (db: Db, i: TaskItem): Day | undefined => (i.occ ? occurrenceOf(db, i.task.id, i.occ)?.doneOn : i.task.doneOn);

/** Compromissos do dia. Os de K-pop só vêm quando pedidos: na agenda eles tomariam o lugar dos outros. */
export const eventsOn = (db: Db, day: Day, kpop = false): CalEvent[] =>
  all(db, 'event').filter((e) => (kpop || !isApart(e.area)) && !e.skip?.includes(day) && (covers(e, day) || (e.rule && occursOn(e.rule, e.date, day)))).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
/** Hora de sair de casa, quando há tempo de caminho. Vale só no mesmo dia. */
export function leaveAt(e: Pick<CalEvent, 'time' | 'travel'>): string | undefined {
  if (!e.time || !e.travel) return undefined;
  const m = Number(e.time.slice(0, 2)) * 60 + Number(e.time.slice(3, 5)) - e.travel;
  return m < 0 ? undefined : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
export const deadlinesOn = (db: Db, day: Day): Task[] => all(db, 'task').filter((t) => isLive(t) && t.deadline === day && t.date !== day);
export const projectDeadlinesOn = (db: Db, day: Day) => all(db, 'project').filter((p) => (p.status === 'open' || p.status === 'paused') && p.deadline === day);
export const goalDeadlinesOn = (db: Db, day: Day) => all(db, 'goal').filter((g) => (g.status === 'open' || g.status === 'paused') && g.deadline === day);
export function nextEvent(db: Db, today: Day, time: string, horizon = 60): { event: CalEvent; day: Day } | undefined {
  for (let i = 0; i <= horizon; i++) {
    const day = addDays(today, i);
    const e = eventsOn(db, day).find((x) => !x.block && (i > 0 || !x.time || (x.endTime ?? x.time) >= time));
    if (e) return { event: e, day };
  }
  return undefined;
}

export const logId = (habitId: string, date: Day) => `log:${habitId}:${date}`;
export const logOf = (db: Db, habitId: string, date: Day): HabitLog | undefined => get(db, 'habitLog', logId(habitId, date));
export const habitDue = (h: Habit, day: Day) => !h.paused && occursOn(h.rule, h.start, day);
/** Com botões de mais e menos. "1 vez por dia" é só marcar. */
export const counted = (h: Habit) => (h.target ?? 1) > 1;
export const habitCounts = (l?: HabitLog) => l?.level === 'minimum' || l?.level === 'full';
export const habits = (db: Db): Habit[] => { const apart = waterFirst(db); return all(db, 'habit').filter((h) => h.id !== WATER && !(apart && isWaterHabit(h))).sort((a, b) => a.order - b.order); };
export const habitsOn = (db: Db, day: Day): Habit[] => habits(db).filter((h) => (habitDue(h, day) && !tripOn(db, day)) || habitCounts(logOf(db, h.id, day)));

export const blockers = (db: Db, t: Task): Task[] => (t.dependsOn ?? []).map((id) => get(db, 'task', id)).filter((x): x is Task => !!x && isLive(x));
export const nextStep = (t: Task): string | undefined => t.steps?.find((s) => !s.done)?.title ?? (t.steps?.length ? undefined : t.firstStep);
export function projectProgress(db: Db, projectId: string): { done: number; total: number } {
  const p = get(db, 'project', projectId);
  const tasks = all(db, 'task').filter((t) => t.projectId === projectId && t.status !== 'cancelled' && t.status !== 'archived' && !t.rule);
  const stages = p?.stages ?? [];
  return { done: stages.filter((s) => s.done).length + tasks.filter((t) => t.status === 'done').length, total: stages.length + tasks.length };
}
/** Dias inteiros desde a última vez que algo foi registrado. */
export function lastTouch(db: Db): string | undefined {
  let last: string | undefined;
  for (const r of db.values()) if (r.kind !== 'settings' && r.updatedAt && (!last || r.updatedAt > last)) last = r.updatedAt;
  return last;
}
