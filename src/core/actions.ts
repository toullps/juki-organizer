import { addDays, clock, daysBetween, toDay, type Day } from './dates';
import { habitCounts, itemsOn, lastDay, logId, logOf, occId, occurrenceOf, type TaskItem } from './items';
import { newGoal } from './goals';
import { grant, revoke } from './ledger';
import { findLink, restUntil } from './link';
import { lastShelf, newMedia } from './library';
import {
  all, DEFAULT_SETTINGS, get, SETTINGS_ID, settingsOf,
  type Base, type CalEvent, type DayState, type Db, type Focus, type Habit, type HabitLog, type Inbox, type Note, type Occurrence, type Project, type Rec, type Rule, type Settings, type Step, type Task, type Wish,
} from './model';
import { nextOccurrence } from './recurrence';

/** Regras de negócio puras: recebem os dados e devolvem os registros que mudam. Quem salva é a loja. */
export interface Ctx { now: string; today: Day; time: string; id: () => string; base: (id?: string) => Base }
export function makeCtx(date = new Date(), id: () => string = () => crypto.randomUUID()): Ctx {
  const now = date.toISOString();
  return { now, today: toDay(date), time: clock(date), id, base: (x) => ({ id: x ?? id(), createdAt: now, updatedAt: now }) };
}
export type Change = Rec[];
const first = (text: string) => text.trim().split('\n')[0].trim();

export const newTask = (c: Ctx, title: string, extra: Partial<Task> = {}): Task => ({ ...c.base(), kind: 'task', status: 'open', ...extra, title: title.trim() });
export const newEvent = (c: Ctx, title: string, date: Day, extra: Partial<CalEvent> = {}): CalEvent => ({ ...c.base(), kind: 'event', date, ...extra, title: title.trim() });
export const newProject = (c: Ctx, name: string): Project => ({ ...c.base(), kind: 'project', name: name.trim(), status: 'open', stages: [] });
export const newNote = (c: Ctx, text: string): Note => ({ ...c.base(), kind: 'note', text });
export const newHabit = (db: Db, c: Ctx, name: string, extra: Partial<Habit> = {}): Habit => ({
  ...c.base(), kind: 'habit', rule: { freq: 'day', every: 1 }, start: c.today, order: Math.max(-1, ...all(db, 'habit').filter((h) => h.id !== 'agua').map((h) => h.order)) + 1, ...extra, name: name.trim(),
});
export const step = (c: Ctx, title: string): Step => ({ id: c.id(), title: title.trim(), done: false });

const taskSource = (i: TaskItem) => `task:${i.key}`;
/** `on` permite registrar depois algo que já foi feito, com a data certa. */
export function completeTask(db: Db, c: Ctx, i: TaskItem, on: Day = c.today): Change {
  const pts = grant(db, c, 'task', taskSource(i), i.task.title, on);
  if (!i.occ) return [{ ...i.task, status: 'done', doneOn: on }, ...pts];
  const o = occurrenceOf(db, i.task.id, i.occ);
  const rec: Occurrence = { ...(o ?? { ...c.base(occId(i.task.id, i.occ)), kind: 'occurrence', taskId: i.task.id, date: i.occ }), status: 'done', doneOn: on };
  // Começar de novo na próxima vez: etapas voltam a ficar abertas.
  const task: Task | undefined = i.task.status === 'doing' || i.task.steps?.some((s) => s.done)
    ? { ...i.task, status: i.task.status === 'doing' ? 'open' : i.task.status, steps: i.task.steps?.map((s) => ({ ...s, done: false })) } : undefined;
  return [rec, ...(task ? [task] : []), ...pts];
}
export function reopenTask(db: Db, c: Ctx, i: TaskItem): Change {
  const pts = revoke(db, c, taskSource(i));
  if (!i.occ) return [{ ...i.task, status: 'open', doneOn: undefined }, ...pts];
  const o = occurrenceOf(db, i.task.id, i.occ);
  return [...(o ? [{ ...o, status: 'open' as const, doneOn: undefined }] : []), ...pts];
}
export function moveItem(db: Db, c: Ctx, i: TaskItem, to: Day | undefined): Change {
  if (!i.occ) {
    // Repetição precisa de uma data de partida; sem data, ela deixa de se repetir.
    const long = lastDay(i.task);
    return [{ ...i.task, date: to, endDate: to && i.task.date && long !== i.task.date ? addDays(to, daysBetween(i.task.date, long!)) : undefined, ...(to ? {} : { time: undefined, rule: undefined }) }];
  }
  if (!to) return skipItem(db, c, i);
  const o = occurrenceOf(db, i.task.id, i.occ);
  return [{ ...(o ?? { ...c.base(occId(i.task.id, i.occ)), kind: 'occurrence' as const, taskId: i.task.id, date: i.occ, status: 'open' as const }), movedTo: to === i.occ ? undefined : to }];
}
/** Outro horário só nesta vez. Sem horário, ou com o de sempre, volta a seguir a tarefa. */
export function retimeItem(db: Db, c: Ctx, i: TaskItem, time: string | undefined): Change {
  if (!i.occ) return [];
  const o = occurrenceOf(db, i.task.id, i.occ);
  return [{ ...(o ?? { ...c.base(occId(i.task.id, i.occ)), kind: 'occurrence' as const, taskId: i.task.id, date: i.occ, status: 'open' as const }), time: !time || time === i.task.time ? undefined : time }];
}
/** Desfaz o que foi mudado só nesta vez. */
export const resetOccurrence = (o: Occurrence): Change => [{ ...o, status: 'open', movedTo: undefined, time: undefined, doneOn: undefined }];
export function skipItem(db: Db, c: Ctx, i: TaskItem): Change {
  if (!i.occ) return [];
  const o = occurrenceOf(db, i.task.id, i.occ);
  return [{ ...(o ?? { ...c.base(occId(i.task.id, i.occ)), kind: 'occurrence' as const, taskId: i.task.id, date: i.occ }), status: 'skipped' }];
}
/** Cópia aberta da tarefa, com tudo o que foi preenchido. O que já passou recomeça hoje; repetição continua da vez que estava aberta. */
export function duplicateTask(c: Ctx, i: TaskItem): Task {
  const { doneOn: _, ...t } = i.task;
  const copy: Task = { ...t, ...c.base(), status: 'open', steps: t.steps?.map((s) => step(c, s.title)) };
  if (copy.deadline && copy.deadline < c.today) copy.deadline = undefined;
  if (!t.date) return copy;
  if (t.rule) {
    const from = i.occ && i.occ > c.today ? i.occ : c.today;
    const next = nextOccurrence(t.rule, t.date, from);
    // Dia 31 cai antes nos meses curtos: a cópia começa na próxima vez que tem o dia certo.
    const exact = next && (t.rule.freq === 'month' || t.rule.freq === 'year') ? nextExact(t.rule, t.date, next) : next;
    return exact ? { ...copy, date: exact } : { ...copy, date: c.today, rule: undefined };
  }
  const date = t.date < c.today ? c.today : t.date;
  return { ...copy, date, endDate: t.endDate && addDays(date, daysBetween(t.date, t.endDate)) };
}
/** Muda o dia em que a tarefa começa. Um fim que ficaria antes do começo sai. */
export function startOn(t: Task, date: Day): Task {
  return { ...t, date, endDate: t.endDate && t.endDate > date ? t.endDate : undefined, rule: t.rule?.until && t.rule.until < date ? { ...t.rule, until: undefined } : t.rule };
}
function nextExact(rule: Rule, start: Day, next: Day): Day {
  for (let d: Day | undefined = next, n = 0; d && n < 12; n++, d = nextOccurrence(rule, start, addDays(d, 1))) if (d.slice(8) === start.slice(8)) return d;
  return next;
}
export const setTaskStatus = (t: Task, status: 'open' | 'doing' | 'archived' | 'cancelled'): Change => [{ ...t, status, doneOn: undefined }];

export function setHabit(db: Db, c: Ctx, h: Habit, date: Day, level: HabitLog['level'], amount?: number): Change {
  if (date > c.today) return [];
  const old = logOf(db, h.id, date);
  const log: HabitLog = { ...(old ?? { ...c.base(logId(h.id, date)), kind: 'habitLog', habitId: h.id, date }), level, amount };
  const source = `habit:${h.id}:${date}`;
  return [log, ...(habitCounts(log) ? grant(db, c, 'habit', source, h.name, date) : revoke(db, c, source))];
}
/** Registro por quantidade: qualquer avanço já conta como versão mínima. */
export const setHabitAmount = (db: Db, c: Ctx, h: Habit, date: Day, amount: number): Change => {
  const n = Math.max(0, amount);
  return setHabit(db, c, h, date, n === 0 ? 'none' : n >= (h.target ?? 1) ? 'full' : 'minimum', n);
};

export function toggleStage(db: Db, c: Ctx, p: Project, stageId: string): Change {
  const stage = p.stages.find((s) => s.id === stageId);
  if (!stage) return [];
  const source = `stage:${p.id}:${stageId}`;
  return [
    { ...p, stages: p.stages.map((s) => (s.id === stageId ? { ...s, done: !s.done } : s)) },
    ...(stage.done ? revoke(db, c, source) : grant(db, c, 'stage', source, stage.title, c.today)),
  ];
}
export function setProjectStatus(db: Db, c: Ctx, p: Project, status: Project['status']): Change {
  const source = `project:${p.id}`;
  const pts = status === 'done' ? grant(db, c, 'project', source, p.name, c.today) : p.status === 'done' && status !== 'archived' ? revoke(db, c, source) : [];
  return [{ ...p, status, doneOn: status === 'done' ? c.today : status === 'archived' ? p.doneOn : undefined }, ...pts];
}
/** Sessões de 5 minutos ou mais pontuam. Terminar o tempo nunca conclui a tarefa. */
export function logFocus(db: Db, c: Ctx, label: string, minutes: number, taskId?: string, projectId?: string): Change {
  if (minutes < 1) return [];
  const f: Focus = { ...c.base(), kind: 'focus', label, taskId, projectId, date: c.today, start: c.time, minutes: Math.round(minutes) };
  return [f, ...(minutes >= 5 ? grant(db, c, 'focus', `focus:${f.id}`, `Foco: ${label}`, c.today) : [])];
}

export const newWish = (c: Ctx, title: string, extra: Partial<Wish> = {}): Wish => ({ ...c.base(), kind: 'wish', status: 'want', ...extra, title: title.trim() });
export type ConvertTo = 'task' | 'event' | 'project' | 'habit' | 'wish' | 'goal' | 'media';
/** Tudo que foi anotado, da mais nova para a mais antiga, com as favoritas antes. */
export const notesOf = (db: Db): (Note | Inbox)[] => [...all(db, 'note'), ...all(db, 'inbox')].sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || b.createdAt.localeCompare(a.createdAt));
export const isOpenNote = (n: Note | Inbox) => !n.status || n.status === 'open';
/** O texto original continua guardado, ligado ao registro novo. */
export function convertNote(db: Db, c: Ctx, item: Note | Inbox, to: ConvertTo, date?: Day): Change {
  const title = first(item.text);
  const rest = item.text.trim() === title ? undefined : item.text.trim();
  const made: Rec = to === 'task' ? newTask(c, title, { description: rest, date })
    : to === 'event' ? newEvent(c, title, date ?? c.today, { note: rest })
      : to === 'project' ? { ...newProject(c, title), description: rest }
        : to === 'habit' ? newHabit(db, c, title)
          : to === 'wish' ? newWish(c, title, { why: rest, link: findLink(item.text), restUntil: restUntil(c.today, settingsOf(db).rest) })
          : to === 'goal' ? { ...newGoal(c, title), why: rest }
          : { ...newMedia(c, lastShelf(db), title), note: rest };
  return [made, { ...item, status: 'converted', convertedTo: made.id }];
}

export const dayId = (d: Day) => `day:${d}`;
export function setDay(db: Db, c: Ctx, patch: Partial<Pick<DayState, 'energy' | 'mode' | 'priorities' | 'closed'>>): Change {
  const old = get(db, 'day', dayId(c.today));
  return [{ ...(old ?? { ...c.base(dayId(c.today)), kind: 'day', date: c.today }), ...patch }];
}
/** Recados da semana, guardados no registro do domingo. */
export function setMemo(db: Db, c: Ctx, sunday: Day, memo: string): Change {
  return [{ ...(get(db, 'day', dayId(sunday)) ?? { ...c.base(dayId(sunday)), kind: 'day', date: sunday }), memo: memo.trim() || undefined }];
}
export function togglePriority(db: Db, c: Ctx, key: string): Change {
  const now = get(db, 'day', dayId(c.today))?.priorities ?? [];
  return setDay(db, c, { priorities: now.includes(key) ? now.filter((k) => k !== key) : [...now, key].slice(-3) });
}
/** Até três: as escolhidas e, se sobrar lugar, as primeiras do dia. */
export function topThree(db: Db, today: Day): TaskItem[] {
  const list = itemsOn(db, today);
  const chosen = get(db, 'day', dayId(today))?.priorities ?? [];
  const rank = (i: TaskItem) => { const n = chosen.indexOf(i.key); return n < 0 ? 9 : n; };
  return [...list].sort((a, b) => rank(a) - rank(b)).slice(0, 3);
}
export const saveSettings = (db: Db, c: Ctx, patch: Partial<Settings>): Change => [{ ...(get(db, 'settings', SETTINGS_ID) ?? { ...DEFAULT_SETTINGS, ...c.base(SETTINGS_ID) }), ...settingsOf(db), ...c.base(SETTINGS_ID), ...patch }];
export const remove = (c: Ctx, ...recs: Rec[]): Change => recs.map((r) => ({ ...r, deletedAt: c.now }));

/** Espalha tarefas pelos próximos dias, poucas por dia. Só é aplicada depois de confirmar. */
export function spread(db: Db, today: Day, items: TaskItem[], perDay = 2, maxDay = 4): { item: TaskItem; to: Day }[] {
  const load = new Map<Day, number>();
  return items.map((item) => {
    for (let n = 1; ; n++) {
      const to = addDays(today, n);
      const added = load.get(to) ?? 0;
      if ((added < perDay && added + itemsOn(db, to).length < maxDay) || n > 60) {
        load.set(to, added + 1);
        return { item, to };
      }
    }
  });
}
