import type { Change, Ctx } from './actions';
import type { Day } from './dates';
import { all, type Db, type Meal, type MealTime } from './model';

/** Diário do que a pessoa comeu. Só texto e foto: sem calorias, meta, pontos ou aviso de falta. */
export const MEALS: [MealTime, string][] = [['morning', 'Café da manhã'], ['lunch', 'Almoço'], ['snack', 'Lanche'], ['dinner', 'Jantar']];
export const mealAt = (time: string): MealTime => (time >= '04:00' && time < '10:30' ? 'morning' : time >= '11:00' && time < '14:30' ? 'lunch' : time >= '18:00' && time < '23:00' ? 'dinner' : 'snack');
export const mealsOn = (db: Db, day: Day): Meal[] => all(db, 'meal').filter((m) => m.date === day).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export const newMeal = (c: Ctx, text: string, date: Day, at: MealTime, image?: string): Change => (text.trim() || image ? [{ ...c.base(), kind: 'meal', text: text.trim().slice(0, 500), date, at, ...(image ? { image } : {}) }] : []);
/** O que ela mais repete nesta refeição, para anotar com um toque. O que já está no dia não aparece. */
export function usual(db: Db, at: MealTime, day: Day, max = 4): string[] {
  const has = new Set(mealsOn(db, day).map((m) => m.text.toLowerCase())), seen = new Map<string, { text: string; n: number; last: string }>();
  for (const m of all(db, 'meal')) {
    const key = m.text.toLowerCase();
    if (m.at !== at || !key || key.length > 40 || has.has(key)) continue;
    const old = seen.get(key);
    seen.set(key, { text: m.text, n: (old?.n ?? 0) + 1, last: old && old.last > m.createdAt ? old.last : m.createdAt });
  }
  return [...seen.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last)).slice(0, max).map((x) => x.text);
}
