import { describe, expect, it } from 'vitest';
import { makeCtx } from './actions';
import { makeBackup, readBackup } from './backup';
import { mealAt, mealsOn, newMeal, usual } from './meals';
import type { Db, Rec } from './model';
import { search } from './search';

let n = 0;
const c = makeCtx(new Date('2027-01-04T12:00:00'), () => `m${++n}`);
const db = (...r: Rec[][]): Db => new Map(r.flat().map((x) => [x.id, x]));
describe('diário do que comi', () => {
  it('a refeição vem da hora', () => expect(['07:00', '12:30', '16:00', '20:00', '01:00'].map(mealAt)).toEqual(['morning', 'lunch', 'snack', 'dinner', 'snack']));
  it('anota, acha na busca, entra no backup e repete o mais comum', () => {
    const d = db(newMeal(c, 'Pão com ovo', '2027-01-02', 'morning'), newMeal(c, 'pão com ovo', '2027-01-03', 'morning'), newMeal(c, 'Iogurte', '2027-01-03', 'morning'), newMeal(c, 'Café', '2027-01-04', 'morning'), newMeal(c, 'Sopa', '2027-01-03', 'dinner'));
    expect(newMeal(c, '  ', '2027-01-04', 'snack')).toEqual([]);
    expect(mealsOn(d, '2027-01-03')).toHaveLength(3);
    expect(usual(d, 'morning', '2027-01-04').map((m) => m.text.toLowerCase())).toEqual(['pão com ovo', 'iogurte']);
    expect(search(d, 'sopa')[0]).toMatchObject({ kind: 'meal', to: '/alimentacao' });
    expect(readBackup(JSON.stringify(makeBackup(d, c.now)))).toHaveLength(5);
  });
});
