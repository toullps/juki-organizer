// Utilitários de data sem dependência de fuso: trabalhamos sempre com horário local.
import type { ISODate, ISODateTime, Time } from '@/types';

export const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function toISODateTime(d: Date): ISODateTime {
  return `${toISODate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function toTime(d: Date): Time {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function parseDate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function parseDateTime(s: ISODateTime): Date {
  const [date, time = '00:00'] = s.split('T');
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}
export function combine(date: ISODate, time?: Time): ISODateTime {
  return `${date}T${time ?? '00:00'}`;
}
export function today(): ISODate {
  return toISODate(new Date());
}
export function nowISO(): ISODateTime {
  return toISODateTime(new Date());
}
export function addDays(date: ISODate, n: number): ISODate {
  const d = parseDate(date);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}
export function addMinutesDT(dt: ISODateTime, n: number): ISODateTime {
  const d = parseDateTime(dt);
  d.setMinutes(d.getMinutes() + n);
  return toISODateTime(d);
}
export function addHoursDT(dt: ISODateTime, n: number): ISODateTime {
  return addMinutesDT(dt, n * 60);
}
export function daysInMonth(year: number, month0: number) {
  return new Date(year, month0 + 1, 0).getDate();
}
/** Soma meses mantendo o dia, limitado ao último dia do mês. */
export function addMonths(date: ISODate, n: number, anchorDay?: number): ISODate {
  const d = parseDate(date);
  const day = anchorDay ?? d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const dim = daysInMonth(target.getFullYear(), target.getMonth());
  target.setDate(Math.min(day, dim));
  return toISODate(target);
}
export function diffDays(a: ISODate, b: ISODate): number {
  // a - b em dias
  const ms = parseDate(a).getTime() - parseDate(b).getTime();
  return Math.round(ms / 86400000);
}
export function diffMinutes(a: ISODateTime, b: ISODateTime): number {
  return Math.round((parseDateTime(a).getTime() - parseDateTime(b).getTime()) / 60000);
}
export function weekday(date: ISODate): number {
  return parseDate(date).getDay();
}
export function startOfWeek(date: ISODate, weekStartsOn: 0 | 1 = 1): ISODate {
  const wd = weekday(date);
  const diff = (wd - weekStartsOn + 7) % 7;
  return addDays(date, -diff);
}
export function startOfMonth(date: ISODate): ISODate {
  return date.slice(0, 8) + '01';
}
export function monthKey(date: ISODate): string {
  return date.slice(0, 7);
}
export function addMonthKey(key: string, n: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
export function rangeDays(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  let cur = from;
  while (cur <= to) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

// ---------- Formatação pt-BR ----------
const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const WEEKDAYS_LETTER = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function fmtDate(date?: ISODate): string {
  if (!date) return '';
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}
export function fmtDateTime(dt?: ISODateTime): string {
  if (!dt) return '';
  const [date, time] = dt.split('T');
  return `${fmtDate(date)} às ${time}`;
}
export function fmtWeekday(date: ISODate): string {
  return WEEKDAYS[weekday(date)];
}
export function fmtMonthYear(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS[m - 1]} de ${y}`;
}
export function fmtMonthShort(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS_SHORT[m - 1]}/${String(y).slice(2)}`;
}
export function fmtLongDate(date: ISODate): string {
  const d = parseDate(date);
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]} de ${d.getFullYear()}`;
}
export function fmtDayMonth(date: ISODate): string {
  const d = parseDate(date);
  return `${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

/** Rótulo relativo e explícito: "hoje", "amanhã", "ontem", "seg, 09/12/2026" */
export function relativeDayLabel(date: ISODate, ref: ISODate = today()): string {
  const diff = diffDays(date, ref);
  if (diff === 0) return 'hoje';
  if (diff === 1) return 'amanhã';
  if (diff === -1) return 'ontem';
  return `${WEEKDAYS_SHORT[weekday(date)]}, ${fmtDate(date)}`;
}

/** "em 2 horas", "em 3 dias", "há 1 dia" */
export function timeUntil(target: ISODateTime, ref: ISODateTime = nowISO()): string {
  const mins = diffMinutes(target, ref);
  const abs = Math.abs(mins);
  let txt: string;
  if (abs < 1) return 'agora';
  if (abs < 60) txt = `${abs} min`;
  else if (abs < 60 * 24) {
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    txt = m && h < 5 ? `${h} h ${m} min` : `${h} h`;
  } else {
    const days = Math.round(abs / (60 * 24));
    txt = `${days} ${days === 1 ? 'dia' : 'dias'}`;
  }
  return mins > 0 ? `em ${txt}` : `há ${txt}`;
}

export function countdownLabel(date: ISODate, ref: ISODate = today()): string {
  const d = diffDays(date, ref);
  if (d === 0) return 'É hoje!';
  if (d === 1) return 'É amanhã!';
  if (d < 0) return d === -1 ? 'Foi ontem' : `Foi há ${-d} dias`;
  return `Faltam ${d} dias`;
}

export function greeting(d: Date = new Date()): string {
  const h = d.getHours();
  if (h < 5) return 'Boa noite';
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}
