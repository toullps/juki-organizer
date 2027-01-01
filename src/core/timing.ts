import { completeTask, saveSettings, setHabit, type Change, type Ctx } from './actions';
import type { Day } from './dates';
import { itemByKey } from './items';
import { get, settingsOf, type Db, type Habit, type Task } from './model';

/** Quantas vezes o timer se oferece sozinho, até haver uma boa ideia do tempo. */
export const LEARN = 3;
const KEEP = 10, RECENT = 5;
/** Depois disso, quase sempre é timer esquecido ligado. */
export const TOO_LONG = 3 * 3600;
export type Timed = Habit | Task;
const NONE: number[] = [];
export const timesOf = (r: Timed): number[] => r.times ?? NONE;
/** Média das últimas medidas, em segundos. */
export const average = (times: number[]): number | undefined => { const t = times.slice(-RECENT); return t.length ? Math.round(t.reduce((a, b) => a + b, 0) / t.length) : undefined; };
export const sayTime = (seconds: number): string => {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`;
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};
export const clockOf = (seconds: number) => { const s = Math.max(0, Math.floor(seconds)), h = Math.floor(s / 3600); return `${h ? `${h}:` : ''}${h ? String(Math.floor((s % 3600) / 60)).padStart(2, '0') : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** Contar copos de água não tem duração; o resto tem. */
export const canTime = (r: Timed) => r.kind === 'task' || !r.target;
export const learning = (r: Timed) => canTime(r) && timesOf(r).length < LEARN;

export const startTimer = (db: Db, c: Ctx, of: string, key: string, date: Day): Change => saveSettings(db, c, { timer: { of, key, date, at: c.now } });
export const dropTimer = (db: Db, c: Ctx): Change => saveSettings(db, c, { timer: undefined });
/** Junta uma medida. Na tarefa, a média vira a duração usada no resto do app. */
export function addTime(db: Db, change: Change, id: string, seconds: number): Change {
  if (seconds < 1 || seconds > TOO_LONG) return change;
  const r = (change.find((x) => x.id === id) ?? db.get(id)) as Timed | undefined;
  if (r?.kind !== 'task' && r?.kind !== 'habit') return change;
  const times = [...timesOf(r), Math.round(seconds)].slice(-KEEP);
  return [...change.filter((x) => x.id !== id), r.kind === 'task' ? { ...r, times, minutes: Math.max(1, Math.round(average(times)! / 60)) } : { ...r, times }];
}
export const elapsed = (db: Db, now: number): number => { const t = settingsOf(db).timer; return t ? Math.max(0, (now - Date.parse(t.at)) / 1000) : 0; };
/** Se o que acabou de ser marcado estava com o timer ligado, guarda o tempo e desliga. */
export function withTimer(db: Db, c: Ctx, id: string, change: Change): Change {
  if (settingsOf(db).timer?.of !== id) return change;
  return [...addTime(db, change, id, elapsed(db, Date.parse(c.now))), ...dropTimer(db, c)];
}
export function finishTimer(db: Db, c: Ctx): Change {
  const t = settingsOf(db).timer;
  if (!t) return [];
  const h = get(db, 'habit', t.of), item = h ? undefined : itemByKey(db, t.key);
  const done = h ? setHabit(db, c, h, t.date, 'full') : item && !item.done ? completeTask(db, c, item) : [];
  return withTimer(db, c, t.of, done);
}
export const clearTimes = (r: Timed): Change => [{ ...r, times: undefined } as Timed];
