import { addDays, toDay, weekday, type Day } from './dates';
import type { Settings } from './model';

/** Feriados nacionais do Brasil. Carnaval, Corpus Christi e os da cidade não são nacionais: cada um cadastra os seus. */
const FIXED: Record<string, string> = { '01-01': 'Ano Novo', '04-21': 'Tiradentes', '05-01': 'Dia do Trabalho', '09-07': 'Independência', '10-12': 'Nossa Senhora Aparecida', '11-02': 'Finados', '11-15': 'Proclamação da República', '11-20': 'Consciência Negra', '12-25': 'Natal' };
/** Domingo de Páscoa, pela conta do calendário gregoriano. */
export function easter(y: number): Day {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return toDay(new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1, 12));
}
export const holidayOf = (day: Day): string | undefined => FIXED[day.slice(5)] ?? (day === addDays(easter(Number(day.slice(0, 4))), -2) ? 'Sexta-feira Santa' : undefined);
export interface DayOff { from: Day; to?: Day; name?: string }
type Work = Pick<Settings, 'work' | 'daysOff' | 'workHolidays'>;
/** Por que não há trabalho neste dia, quando é folga cadastrada ou feriado. */
export function offOn(s: Work, day: Day): string | undefined {
  const own = s.daysOff?.find((o) => day >= o.from && day <= (o.to ?? o.from));
  return own ? own.name || 'Folga' : s.workHolidays ? undefined : holidayOf(day);
}
export const worksOn = (s: Work, day: Day): boolean => !!s.work?.days.includes(weekday(day)) && !offOn(s, day);
