import type { Change, Ctx } from './actions';
import type { Day } from './dates';
import { NUTRI, nutriOf, type Per, type TacoRow } from './food';
import { all, type Db, type Meal, type MealTime } from './model';

/** Diário do que a pessoa comeu. As calorias são opcionais. Sem meta, pontos ou aviso de falta. */
export const MEALS: [MealTime, string][] = [['morning', 'Café da manhã'], ['lunch', 'Almoço'], ['snack', 'Lanche'], ['dinner', 'Jantar']];
export const mealAt = (time: string): MealTime => (time >= '04:00' && time < '10:30' ? 'morning' : time >= '11:00' && time < '14:30' ? 'lunch' : time >= '18:00' && time < '23:00' ? 'dinner' : 'snack');
export const mealsOn = (db: Db, day: Day): Meal[] => all(db, 'meal').filter((m) => m.date === day).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export const newMeal = (c: Ctx, text: string, date: Day, at: MealTime, more: Pick<Meal, 'image' | 'kcal' | 'amount' | 'per' | 'cut' | 'plate' | 'scene'> = {}): Change => (text.trim() || more.image ? [{ ...c.base(), kind: 'meal', text: text.trim().slice(0, 500), date, at, ...more }] : []);
/** O que ela mais repete nesta refeição, para anotar com um toque, com a quantidade da última vez. O que já está no dia não aparece. */
export function usual(db: Db, at: MealTime, day: Day, max = 4): Meal[] {
  const has = new Set(mealsOn(db, day).map((m) => m.text.toLowerCase())), seen = new Map<string, { meal: Meal; n: number }>();
  for (const m of all(db, 'meal')) {
    const key = m.text.toLowerCase();
    if (m.at !== at || !key || key.length > 60 || has.has(key)) continue;
    const old = seen.get(key);
    seen.set(key, { n: (old?.n ?? 0) + 1, meal: old && old.meal.createdAt > m.createdAt ? old.meal : m });
  }
  return [...seen.values()].sort((a, b) => b.n - a.n || b.meal.createdAt.localeCompare(a.meal.createdAt)).slice(0, max).map((x) => x.meal);
}
/** Soma só o que tem calorias e conta o que ficou de fora, para o total não parecer completo quando não é. */
export const sumKcal = (list: Meal[]): { kcal: number; known: number; missing: number } => { const known = list.filter((m) => m.kcal !== undefined); return { kcal: known.reduce((n, m) => n + m.kcal!, 0), known: known.length, missing: list.length - known.length }; };
/** Os outros valores de um item. O que foi anotado antes de eles existirem é achado pelo nome na tabela. */
export function mealNutri(m: Meal, table: TacoRow[] = []): Per | undefined {
  const per = m.per ?? (m.amount ? table.find((r) => r[0] === m.text)?.slice(2) as Per | undefined : undefined);
  return per && m.amount ? nutriOf(per, m.amount) : undefined;
}
/** Soma do dia. partial avisa quando algum valor faltou, para a soma não parecer completa. */
export function sumNutri(list: Meal[], table: TacoRow[] = []): { total: Per; partial: boolean } {
  const all = list.map((m) => mealNutri(m, table));
  const total = NUTRI.map((_, i) => { const have = all.flatMap((v) => (v?.[i] == null ? [] : [v[i]!])); return have.length ? have.reduce((a, b) => a + b, 0) : null; });
  return { total, partial: all.some((v) => !v || v.some((x) => x == null)) };
}
/** Os dias do mês em que algo foi anotado. Só diz que houve registro, nunca quanto: não existe dia ruim. */
export const mealDays = (db: Db): Set<Day> => new Set(all(db, 'meal').map((m) => m.date));
/** Os nomes de uma refeição em uma frase, sem quantidade nem calorias. */
export const mealWords = (list: Meal[]): string => [...new Set(list.map((m) => m.text.split(',')[0].trim()).filter(Boolean))].join(', ');
