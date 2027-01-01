import { addDays, daysBetween, lastDayOfMonth, weekStart, weekday, WEEKDAYS, type Day } from './dates';
import type { Rule } from './model';

/** Diz se uma regra ancorada em `start` acontece em `day`. Dia 31 cai no último dia dos meses curtos. */
export function occursOn(rule: Rule, start: Day, day: Day): boolean {
  if (day < start || (rule.until && day > rule.until)) return false;
  const every = Math.max(1, Math.floor(rule.every) || 1);
  if (rule.freq === 'day') return daysBetween(start, day) % every === 0;
  if (rule.freq === 'week') {
    const days = rule.weekdays?.length ? rule.weekdays : [weekday(start)];
    return days.includes(weekday(day)) && (daysBetween(weekStart(start), weekStart(day)) / 7) % every === 0;
  }
  const [y0, m0, d0] = start.split('-').map(Number);
  const [y, m, d] = day.split('-').map(Number);
  if (d !== Math.min(d0, lastDayOfMonth(y, m))) return false;
  if (rule.freq === 'month') return ((y - y0) * 12 + m - m0) % every === 0;
  return m === m0 && (y - y0) % every === 0;
}
export function nextOccurrence(rule: Rule, start: Day, from: Day, limit = 800): Day | undefined {
  for (let i = 0, d = from < start ? start : from; i < limit; i++, d = addDays(d, 1)) if (occursOn(rule, start, d)) return d;
  return undefined;
}
/** Nome curto do ritmo de uma repetição frequente, para a linha do mês. */
export const rhythm = (rule: Rule): string => (rule.freq === 'day' || rule.weekdays?.length === 7 ? 'todo dia' : describeRule(rule).replace('toda semana, ', ''));
export function describeRule(rule: Rule): string {
  const n = rule.every;
  if (rule.freq === 'day') return n === 1 ? 'todo dia' : `a cada ${n} dias`;
  if (rule.freq === 'month') return n === 1 ? 'todo mês' : `a cada ${n} meses`;
  if (rule.freq === 'year') return n === 1 ? 'todo ano' : `a cada ${n} anos`;
  const days = [...(rule.weekdays ?? [])].sort();
  const names = days.join() === '1,2,3,4,5' ? 'de segunda a sexta' : days.map((d) => WEEKDAYS[d].slice(0, 3)).join(', ');
  return `${n === 1 ? 'toda semana' : `a cada ${n} semanas`}${names ? `, ${names}` : ''}`;
}
