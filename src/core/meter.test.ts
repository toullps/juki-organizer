import { expect, it } from 'vitest';
import * as A from './actions';
import { addDays } from './dates';
import { fillOf, firstDay, habitFacts, habitTone, monthOf, weeksOf } from './meter';
import type { Db, Habit, Rec } from './model';

const c = A.makeCtx(new Date('2027-01-20T15:00:00'), () => 'x');
const put = (db: Db, recs: Rec[]): Db => new Map([...db, ...recs.map((r) => [r.id, r] as const)]);
const mark = (db: Db, h: Habit, day: string, level: 'full' | 'minimum' | 'rest' = 'full') => put(db, A.setHabit(db, c, h, day, level));
const h = A.newHabit(new Map(), c, 'Dentes', { id: 'd', start: '2027-01-10' });

it('6 meses: começa no primeiro registro e, com história longa, termina na semana de hoje', () => {
  expect(weeksOf('half', c.today, '2027-01-10')).toEqual({ from: '2027-01-10', weeks: 26 });
  const old = weeksOf('half', c.today, '2025-01-01');
  expect(addDays(old.from, 26 * 7 - 1)).toBe('2027-01-23');
  expect(firstDay(mark(put(new Map(), [h]), h, '2027-01-05'), [h], c.today)).toBe('2027-01-05');
});
it('ano e mês cobrem todos os dias', () => {
  const y = weeksOf('year', c.today, c.today);
  expect(y.from <= '2027-01-01' && addDays(y.from, y.weeks * 7 - 1) >= '2027-12-31').toBe(true);
  expect(monthOf('2028-02-10')).toHaveLength(29);
});
it('números: a mínima conta, o descanso não quebra e o dia de hoje em aberto também não', () => {
  let db = put(new Map(), [h]);
  for (const d of ['2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14', '2027-01-17', '2027-01-19']) db = mark(db, h, d, d.endsWith('12') ? 'minimum' : 'full');
  db = mark(db, h, '2027-01-18', 'rest');
  expect(habitFacts(db, h, c.today)).toEqual({ week: 2, weekDue: 6, month: 6, total: 6, row: 2, best: 4 });
});
it('quantidade enche aos poucos', () => {
  const r = { ...h, target: 20, unit: 'páginas' }, at = (n: number) => { const db = put(new Map(), [r]); return fillOf(put(db, A.setHabitAmount(db, c, r, c.today, n)), r, c.today); };
  expect([at(0), at(1), at(10), at(30)]).toEqual([0, 0.15, 0.5, 1]);
});
it('a cor escolhida vale mais que a da vez', () => { expect([habitTone({ ...h, order: 1 }), habitTone({ ...h, order: -1 }), habitTone({ ...h, tone: 5 })]).toEqual([4, 9, 5]); });
