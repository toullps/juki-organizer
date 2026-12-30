/** Datas sempre locais, no formato AAAA-MM-DD. Nunca usar toISOString para o dia: em Brasília ele vira o dia seguinte à noite. */
export type Day = string;
const pad = (n: number) => String(n).padStart(2, '0');

export const toDay = (d: Date): Day => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toDate = (day: Day): Date => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
export const isDay = (s: unknown): s is Day =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toDay(toDate(s)) === s;
export const addDays = (day: Day, n: number): Day => {
  const d = toDate(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
};
export const daysBetween = (a: Day, b: Day): number => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86_400_000);
export const weekday = (day: Day): number => toDate(day).getDay();
export const lastDayOfMonth = (y: number, m1: number): number => new Date(y, m1, 0).getDate();
/** Domingo da semana de `day`. */
export const weekStart = (day: Day): Day => addDays(day, -weekday(day));
export const monthStart = (day: Day): Day => `${day.slice(0, 7)}-01`;
export const addMonths = (day: Day, n: number): Day => {
  const [y, m, d] = day.split('-').map(Number);
  const first = new Date(y, m - 1 + n, 1, 12);
  const last = lastDayOfMonth(first.getFullYear(), first.getMonth() + 1);
  return `${first.getFullYear()}-${pad(first.getMonth() + 1)}-${pad(Math.min(d, last))}`;
};
export const range = (from: Day, to: Day): Day[] => {
  const out: Day[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
export const clock = (d: Date): string => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const minutesOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const longDay = (day: Day): string => `${WEEKDAYS[weekday(day)]}, ${Number(day.slice(8))} de ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
export const shortDay = (day: Day): string => `${Number(day.slice(8))}/${day.slice(5, 7)}`;
/** "hoje", "amanhã", "quinta" (próximos 6 dias) ou "12/03". */
export const relativeDay = (day: Day, today: Day): string => {
  const n = daysBetween(today, day);
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanhã';
  if (n === -1) return 'ontem';
  if (n > 1 && n < 7) return WEEKDAYS[weekday(day)];
  return day.slice(0, 4) === today.slice(0, 4) ? shortDay(day) : `${shortDay(day)}/${day.slice(0, 4)}`;
};
export const niceTime = (time: string): string => (time.endsWith(':00') ? `${Number(time.slice(0, 2))}h` : `${Number(time.slice(0, 2))}h${time.slice(3)}`);
