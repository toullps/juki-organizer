import type { Change, Ctx } from './actions';
import type { Day } from './dates';
import { all, get, settingsOf, type Db, type Habit, type HabitLog } from './model';

/** Água do dia, em mL. Fica guardada no formato dos hábitos, sempre em pausa e sem nível, para os widgets já saberem ler e marcar sem mudar o banco. Aparece em Hábitos com um cartão próprio, mas não conta como hábito nem dá pontos. */
export const WATER = 'agua', CUPS = [250, 500, 750] as const;
const MOST = 20_000, GOAL = 2000;
const idOn = (day: Day) => `log:${WATER}:${day}`;
export const waterGoal = (db: Db): number => get(db, 'habit', WATER)?.target ?? GOAL;
export const waterOn = (db: Db, day: Day): number => get(db, 'habitLog', idOn(day))?.amount ?? 0;
const base = (db: Db, c: Ctx, target?: number): Habit => ({ ...(get(db, 'habit', WATER) ?? { ...c.base(WATER), kind: 'habit', name: 'Água', rule: { freq: 'day', every: 1 }, start: c.today, order: 999, unit: 'mL', target: GOAL }), paused: true, ...(target ? { target } : {}) });
export function setWater(db: Db, c: Ctx, day: Day, ml: number): Change {
  const log: HabitLog = { ...(get(db, 'habitLog', idOn(day)) ?? c.base(idOn(day))), kind: 'habitLog', habitId: WATER, date: day, level: 'none', amount: Math.min(MOST, Math.max(0, Math.round(ml) || 0)) };
  return [...(get(db, 'habit', WATER) ? [] : [base(db, c)]), log];
}
export const addWater = (db: Db, c: Ctx, day: Day, ml: number): Change => setWater(db, c, day, waterOn(db, day) + ml);
export const setWaterGoal = (db: Db, c: Ctx, ml: number): Change => [base(db, c, Math.min(MOST, Math.max(250, Math.round(ml) || GOAL)))];
/** 750 mL, 1 litro, 2,4 litros. Por extenso porque, em minúsculas, "l" parece o número um. */
export const liters = (ml: number): string => (ml < 1000 ? `${ml} mL` : `${(ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${ml < 2000 ? 'litro' : 'litros'}`);
/** Lê o que a pessoa escreve: "300", "300 ml", "1,5 l" ou "1,5". */
export function parseWater(text: string): number | undefined {
  const m = text.trim().toLowerCase().match(/^(\d+(?:[.,]\d+)?)\s*(ml|l|litros?)?$/);
  if (!m) return undefined;
  const n = Number(m[1].replace(',', '.')), ml = m[2] === 'ml' || (!m[2] && n >= 20) ? n : n * 1000;
  return ml > 0 && ml <= MOST ? Math.round(ml) : undefined;
}
/** Quem foi convidado monta a própria tela: nada da água aparece ou some sozinho para essa conta. */
export const waterFirst = (db: Db): boolean => { const s = settingsOf(db); return !!get(db, 'habit', WATER) || (s.kpop?.groups === undefined && s.kpop?.utts === undefined); };
/** O primeiro dia com água, para a grade começar junto com a história. */
export const waterSince = (db: Db, today: Day): Day => all(db, 'habitLog').reduce((a, l) => (l.habitId === WATER && l.amount && l.date < a ? l.date : a), today);
/** O hábito antigo de beber água sai das listas, sem ser apagado: o cartão da água fica no lugar. */
export const isWaterHabit = (h: Habit): boolean => /^((beber|tomar) )?[aá]gua$/i.test(h.name.trim().normalize('NFC'));
