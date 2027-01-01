import { daysBetween, minutesOf, type Day } from './dates';
import { worksOn } from './folgas';
import { blockers, eventsOn, habitCounts, habitsOn, isLive, itemsOn, logOf, nextStep, type TaskItem } from './items';
import { all, settingsOf, type Db, type Energy, type Habit } from './model';

export type Suggestion = { key: string; title: string; step?: string; minutes?: number } & ({ type: 'task'; item: TaskItem } | { type: 'habit'; habit: Habit });
export interface Moment { today: Day; time: string; energy?: Energy; minutes?: number }

/** À noite as sugestões começam pelo leve. */
export const defaultEnergy = (time: string): Energy => (time >= '18:00' ? 1 : 2);
export function busyNow(db: Db, m: Moment): string | undefined {
  const s = settingsOf(db), work = s.work;
  if (work && worksOn(s, m.today) && m.time >= work.start && m.time < work.end) return 'trabalho';
  return eventsOn(db, m.today).find((e) => e.time && e.time <= m.time && m.time < (e.endTime ?? e.time))?.title;
}
export function suggest(db: Db, m: Moment): Suggestion[] {
  const energy = m.energy ?? defaultEnergy(m.time);
  const now = minutesOf(m.time);
  const seen = new Set<string>();
  const scored: { s: Suggestion; score: number }[] = [];
  const consider = (item: TaskItem) => {
    const t = item.task;
    if (item.done || seen.has(item.key) || blockers(db, t).length) return;
    seen.add(item.key);
    if (m.minutes && t.minutes && t.minutes > m.minutes) return;
    // Cansaço corta o que foi marcado como pesado. Sem marcação, a tarefa continua valendo.
    if (t.energy && t.energy > energy) return;
    if (item.time && item.day === m.today && minutesOf(item.time) > now + 30) return;
    let score = 0;
    if (t.status === 'doing') score += 6;
    if (item.day === m.today) score += 5;
    if (t.priority) score += 5 - t.priority;
    if (t.deadline) score += Math.max(0, 6 - Math.max(0, daysBetween(m.today, t.deadline)));
    if (nextStep(t)) score += 1;
    if (t.energy === energy) score += 2;
    if (energy === 1) score += t.minutes ? (t.minutes <= 15 ? 3 : 0) : 0;
    if (m.minutes && t.minutes) score += 1;
    scored.push({ s: { type: 'task', key: item.key, item, title: t.title, step: nextStep(t), minutes: t.minutes }, score });
  };
  itemsOn(db, m.today).forEach(consider);
  for (const t of all(db, 'task')) if (isLive(t) && !t.rule && (!t.date || t.date < m.today)) consider({ key: t.id, task: t, day: t.date, done: false });
  for (const h of habitsOn(db, m.today)) {
    const log = logOf(db, h.id, m.today);
    if (habitCounts(log) || log?.level === 'rest') continue;
    if (h.time && minutesOf(h.time) > now + 30) continue;
    scored.push({ s: { type: 'habit', key: h.id, habit: h, title: h.name, step: h.minimum }, score: energy === 1 ? 6 : 2 });
  }
  return scored.sort((a, b) => b.score - a.score || a.s.title.localeCompare(b.s.title)).map((x) => x.s);
}
/** Soma do que foi planejado para o dia contra o tempo livre. Só avisa quando há duração informada. */
export function overload(db: Db, day: Day, freeMinutes = 240): number {
  const planned = itemsOn(db, day).filter((i) => !i.done).reduce((n, i) => n + (i.task.minutes ?? 0), 0);
  return Math.max(0, planned - freeMinutes);
}
