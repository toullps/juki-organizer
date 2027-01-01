import { addDays, daysBetween, lastDayOfMonth, monthStart, range, weekStart, type Day } from './dates';
import { habitCounts, habitDue, logOf, tripOn } from './items';
import { all, type Db, type Habit } from './model';
import { streak } from './us';

/** Os medidores da página de hábitos: o que pintar em cada dia e os números curtos do rodapé. */
export type Span = 'day' | 'month' | 'half' | 'year';
export const HALF = 26;
/** Ordem das cores de quem ainda não escolheu, para vizinhos não ficarem iguais. Os números são os tons das etiquetas. */
const TURN = [0, 4, 1, 7, 6, 2, 8, 3, 9];
/** Na conta gótica os mesmos números têm outras cores (ver styles.css), e o sangue, o cinza e o vinho vêm primeiro. */
const GOTH_TURN = [0, 5, 8, 3, 6, 1, 4, 7, 9];
export const GOTH_NAMES = ['Sangue', 'Aço', 'Musgo', 'Osso', 'Ametista', 'Cinza', 'Ferrugem', 'Petróleo', 'Vinho', 'Meia-noite'];
export const habitTone = (h: Habit, goth = false): number => { const t = goth ? GOTH_TURN : TURN; return h.tone ?? t[((Math.trunc(h.order) % t.length) + t.length) % t.length]; };

/** Semanas inteiras, de domingo a sábado. Em 6 meses, quem começou há pouco vê a grade se encher para a frente. */
export function weeksOf(span: Exclude<Span, 'day' | 'month'>, today: Day, first: Day): { from: Day; weeks: number } {
  if (span === 'year') {
    const from = weekStart(`${today.slice(0, 4)}-01-01`);
    return { from, weeks: Math.floor(daysBetween(from, `${today.slice(0, 4)}-12-31`) / 7) + 1 };
  }
  const back = addDays(weekStart(today), -7 * (HALF - 1)), start = weekStart(first > today ? today : first);
  return { from: start > back ? start : back, weeks: HALF };
}
export const monthOf = (today: Day): Day[] => range(monthStart(today), `${today.slice(0, 7)}-${lastDayOfMonth(Number(today.slice(0, 4)), Number(today.slice(5, 7)))}`);
/** O primeiro dia com história: o começo de um hábito ou um registro feito para trás. */
export function firstDay(db: Db, list: Habit[], today: Day): Day {
  const ids = new Set(list.map((h) => h.id));
  return [...list.map((h) => h.start), ...all(db, 'habitLog').filter((l) => ids.has(l.habitId) && habitCounts(l)).map((l) => l.date)].reduce((a, b) => (b < a ? b : a), today);
}
/** Quanto do dia foi feito, de 0 a 1. Sem quantidade, feito é 1; a versão mínima conta igual. */
export function fillOf(db: Db, h: Habit, day: Day): number {
  const log = logOf(db, h.id, day);
  if (!habitCounts(log)) return 0;
  return h.target && log?.amount !== undefined ? Math.min(1, Math.max(0.15, log.amount / h.target)) : 1;
}
export interface Facts { week: number; weekDue: number; month: number; total: number; row: number; best: number }
export function habitFacts(db: Db, h: Habit, today: Day): Facts {
  const days = all(db, 'habitLog').filter((l) => l.habitId === h.id && habitCounts(l) && l.date <= today).map((l) => l.date).sort();
  const from = weekStart(today), week = range(from, addDays(from, 6)), done = new Set(days);
  const isDue = (d: Day) => habitDue(h, d), rests = (d: Day) => logOf(db, h.id, d)?.level === 'rest' || !!tripOn(db, d);
  let best = 0, run = 0;
  if (days.length) for (let d = days[0]; d <= today; d = addDays(d, 1)) {
    if (done.has(d)) best = Math.max(best, ++run);
    else if (d !== today && isDue(d) && !rests(d)) run = 0;
  }
  return {
    week: week.filter((d) => done.has(d)).length, weekDue: week.filter((d) => done.has(d) || (isDue(d) && !rests(d))).length,
    month: days.filter((d) => d.startsWith(today.slice(0, 7))).length, total: days.length, row: streak(isDue, (d) => done.has(d), rests, today), best,
  };
}
/** Os hábitos de um dia: os que caem nele e os que foram feitos mesmo fora da vez. */
export const onDay = (db: Db, list: Habit[], day: Day): Habit[] => list.filter((h) => (habitDue(h, day) && !tripOn(db, day)) || habitCounts(logOf(db, h.id, day)));
/** O medidor em texto, para o widget: um caractere por dia até hoje. 0 é em branco, 9 é completo, r é descanso. */
export function meterText(db: Db, h: Habit, today: Day, first: Day): string {
  return range(weeksOf('half', today, first).from, today).map((d) => (logOf(db, h.id, d)?.level === 'rest' ? 'r' : Math.ceil(fillOf(db, h, d) * 9))).join('');
}
