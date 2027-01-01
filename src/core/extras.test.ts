import { expect, test } from 'vitest';
import { makeCtx } from './actions';
import * as X from './extras';
import { newGoal } from './goals';
import type { Db, Goal, Money, Rec } from './model';
import { newMoney, setAccount } from './money';

const c = makeCtx(new Date('2027-01-22T12:00:00'));
const dbOf = (...r: Rec[]): Db => new Map(r.map((x) => [x.id, x]));
const goal = (f: Partial<Goal>): Goal => ({ ...newGoal(c, 'Ler'), type: 'number', from: '2027-01-01', ...f });

test('ritmo da meta fala em semana, mês ou intervalo', () => {
  const p = (f: Partial<Goal>) => { const g = goal(f); return X.pace(dbOf(g), g, c.today); };
  expect(p({ source: 'book', target: 12, deadline: '2027-12-31' })).toBe('cerca de 2 livros por mês');
  expect(p({ source: 'pages', target: 1000, deadline: '2027-06-30' })).toMatch(/páginas por semana/);
  expect(p({ source: 'book', target: 3, deadline: '2027-12-31' })).toBe('cerca de 1 livro a cada 3 meses');
  expect(p({ source: 'book', target: 12 })).toBeUndefined();
  expect(p({ source: 'book', target: 12, deadline: '2027-01-02' })).toBeUndefined();
  expect(p({ source: 'book', target: 3, quarter: 1 })).toMatch(/por mês/);
});
test('o que dá para gastar hoje cai com o gasto de hoje, e não com uma conta prevista', () => {
  const start = setAccount(dbOf(), c, 100000);
  const bill: Money = newMoney(c, { title: 'Luz', cents: 10000, flow: 'out', date: '2027-01-25' });
  expect(X.dayMoney(dbOf(...start, bill), c.today)).toEqual({ cents: 9000, spent: 0, days: 10 });
  expect(X.dayMoney(dbOf(...start, { ...bill, paid: true, paidOn: c.today }), c.today).cents).toBe(9000);
  const snack = newMoney(c, { title: 'Lanche', cents: 4000, flow: 'out' });
  expect(X.dayMoney(dbOf(...start, bill, snack), c.today)).toEqual({ cents: 5000, spent: 4000, days: 10 });
});
test('assinaturas somam o ano e percebem o que repete no cartão', () => {
  const m = (title: string, date: string, cents: number): Money => ({ ...newMoney(c, { title, cents, flow: 'out', date, cardId: 'k' }) });
  const rent = newMoney(c, { title: 'Academia', cents: 9000, flow: 'out', date: '2027-01-05', rule: { freq: 'month', every: 1 } });
  const list = X.subscriptions(dbOf(rent, m('Música', '2026-11-03', 2390), m('Música', '2026-12-03', 2390), m('Música', '2027-01-03', 2390), m('Padaria', '2026-11-03', 900), m('Padaria', '2026-12-03', 2390), m('Padaria', '2027-01-03', 4000)), c.today);
  expect(list.map((s) => [s.money.title, s.year, !!s.guess])).toEqual([['Academia', 108000, false], ['Música', 28680, true]]);
});
test('surpresa só sorteia o que os pontos pagam', () => {
  const treat = (title: string, points: number): Rec => ({ ...c.base(), kind: 'treat', title, points });
  const pts: Rec = { ...c.base(), kind: 'ledger', source: 's', label: '', date: c.today, xp: 50, points: 50 };
  const db = dbOf(treat('Filme', 40), treat('Viagem', 400), pts);
  expect(X.surprise(db)?.title).toBe('Filme');
});
