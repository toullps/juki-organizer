import { addDays, daysBetween, lastDayOfMonth, monthStart, range, weekStart, type Day } from './dates';
import { counted, habitCounts, habitDue, logOf, tripOn } from './items';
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
/* ---------- o mesmo hábito em mais de uma hora ---------- */
/** "Skincare manhã" e "skincare da noite" são um hábito só, em duas horas: um cartão, um medidor e um botão para cada hora. */
export interface Family { id: string; name: string; parts: Habit[]; whens: string[] }
const ORDER = ['madrugada', 'acordar', 'manhã', 'café', 'almoço', 'tarde', 'jantar', 'noite', 'dormir'];
const TIME = /[\s,(:-]+(?:(?:antes|depois|logo|após|de|da|do|à|a|ao|pela|na|no|o)\s+)*(madrugada|acordar|manhã|café(?: da manhã)?|almoço|tarde|jantar|noite|dormir)\)?\s*$/iu;
const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** Da manhã para a noite; rotina com outro nome vem depois, e sem rotina por último. */
export const whenRank = (w?: string) => { if (!w) return 99; const i = ORDER.findIndex((o) => plain(w).includes(plain(o))); return i < 0 ? 50 : i; };
export const byWhen = (a: string, b: string) => whenRank(a) - whenRank(b) || a.localeCompare(b);
export function families(list: Habit[]): Family[] {
  const out: Family[] = [], open = new Map<string, Family>();
  for (const h of list) {
    const hit = h.name.match(TIME), base = hit ? h.name.slice(0, hit.index).trim() : h.name.trim();
    const when = h.routine?.trim().toLowerCase() || hit?.[1].toLowerCase(), key = plain(base), f = open.get(key);
    if (when && f && !f.whens.includes(when)) { f.parts.push(h); f.whens.push(when); continue; }
    const one = { id: h.id, name: base, parts: [h], whens: [when ?? ''] };
    out.push(one);
    if (when && !f) open.set(key, one);
  }
  return out.map((f) => {
    if (f.parts.length < 2) return { ...f, name: f.parts[0].name };
    const at = f.whens.map((w, i) => [w, f.parts[i]] as const).sort((a, b) => byWhen(a[0], b[0]));
    return { ...f, whens: at.map((x) => x[0]), parts: at.map((x) => x[1]) };
  });
}
/** A cor e o desenho são do conjunto: valem os da primeira hora que tiver escolha. */
export const faceOf = (f: Family): Habit => ({ ...f.parts[0], name: f.name, tone: f.parts.find((h) => h.tone !== undefined)?.tone, icon: f.parts.find((h) => h.icon)?.icon });

/** Cada hábito já com a cor e o desenho do conjunto. */
export const facesOf = (list: Habit[]): Map<string, Habit> => new Map(families(list).flatMap((f) => { const face = faceOf(f); return f.parts.map((h) => [h.id, { ...h, tone: face.tone, icon: face.icon, order: face.order }] as const); }));

/** Quanto do dia foi feito, de 0 a 1. Sem quantidade, feito é 1; a versão mínima conta igual. Com várias horas, a média delas. */
export function fillOf(db: Db, x: Habit | Habit[], day: Day): number {
  if (Array.isArray(x)) { const due = x.filter((h) => habitDue(h, day) || habitCounts(logOf(db, h.id, day))); return due.length ? due.reduce((n, h) => n + fillOf(db, h, day), 0) / due.length : 0; }
  const h = x;
  const log = logOf(db, h.id, day);
  if (!habitCounts(log)) return 0;
  return counted(h) && log?.amount !== undefined ? Math.min(1, Math.max(0.15, log.amount / h.target!)) : 1;
}
export const resting = (db: Db, parts: Habit[], day: Day) => parts.some((h) => logOf(db, h.id, day)?.level === 'rest');
export interface Facts { week: number; weekDue: number; month: number; total: number; row: number; best: number }
/** Um dia conta quando qualquer uma das horas foi feita. */
export function habitFacts(db: Db, x: Habit | Habit[], today: Day): Facts {
  const parts = Array.isArray(x) ? x : [x], ids = new Set(parts.map((h) => h.id));
  const days = [...new Set(all(db, 'habitLog').filter((l) => ids.has(l.habitId) && habitCounts(l) && l.date <= today).map((l) => l.date))].sort();
  const from = weekStart(today), week = range(from, addDays(from, 6)), done = new Set(days);
  const isDue = (d: Day) => parts.some((h) => habitDue(h, d)), rests = (d: Day) => resting(db, parts, d) || !!tripOn(db, d);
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
export function meterText(db: Db, x: Habit[], today: Day, first: Day): string {
  return range(weeksOf('half', today, first).from, today).map((d) => (resting(db, x, d) && !fillOf(db, x, d) ? 'r' : Math.ceil(fillOf(db, x, d) * 9))).join('');
}
