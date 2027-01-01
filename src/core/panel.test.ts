import { describe, expect, it } from 'vitest';
import * as A from './actions';
import { brl, newMoney } from './money';
import type { Db, Rec } from './model';
import { daysOf, dueIn, lookAt, notices, perDay, running, scale } from './panel';

let n = 0;
const c = A.makeCtx(new Date('2027-03-10T15:00:00'), () => `p${++n}`);
const out = (title: string, cents: number, date: string, category?: string) => newMoney(c, { title, cents, flow: 'out', date, category, paid: true, paidOn: date });
const dbOf = (...r: Rec[]): Db => new Map(r.map((x) => [x.id, x]));
const T = '2027-03-10';

describe('painel do dinheiro', () => {
  const db = dbOf(out('a', 10000, '2027-02-03', 'Mercado'), out('b', 5000, '2027-02-20', 'Lazer'), out('c', 4000, '2027-03-02', 'Mercado'), out('d', 2000, '2027-03-09', 'Lazer'), newMoney(c, { title: 'salário', cents: 90000, flow: 'in', date: '2027-03-01', paid: true, paidOn: '2027-03-01' }));
  it('soma dia a dia sem contar o que entrou', () => {
    const days = daysOf('2027-03'), sum = running(lookAt(db, '2027-03', T).list, days);
    expect(days).toHaveLength(31);
    expect([sum[0], sum[1], sum[7], sum[8], sum[30]]).toEqual([0, 4000, 4000, 6000, 6000]);
  });
  it('compara com a mesma altura do mês anterior, e com ele inteiro quando o mês já acabou', () => {
    expect(lookAt(db, '2027-03', T)).toMatchObject({ total: 6000, prevSoFar: 10000, prevTotal: 15000, current: true });
    expect(lookAt(db, '2027-03', '2027-04-02')).toMatchObject({ prevSoFar: 15000, current: false });
  });
  it('só fala do que está anotado', () => {
    const l = lookAt(db, '2027-03', T);
    expect(notices(l, {})).toEqual([`${brl(4000)} a menos que fevereiro nesta altura.`, 'Mercado é para onde mais foi: 67% do mês.']);
    expect(notices(l, { Mercado: 3000 })[1]).toBe(`Mercado passou ${brl(1000)} do limite.`);
    expect(notices(l, { Lazer: 2100 })[1]).toBe(`Em Lazer ainda cabem ${brl(100)}.`);
    expect(notices(lookAt(dbOf(), '2027-03', T), {})).toEqual([]);
  });
  it('usa números redondos no gráfico e divide o que cabe', () => {
    expect(scale(81147)).toEqual({ top: 100000, ticks: [0, 25000, 50000, 75000, 100000] });
    expect(scale(0).top).toBe(1000);
    for (const v of [1, 999, 1234, 20001, 7654321]) expect(scale(v).top).toBeGreaterThanOrEqual(v);
    expect(perDay(22000, T)).toBe(1000);
    expect(perDay(-5, T)).toBe(0);
  });
  it('separa por mês de pagamento: a compra de dezembro vale em janeiro, quando a fatura vence', () => {
    const card: Rec = { ...c.base('k'), kind: 'card', name: 'Roxo', closeDay: 9, dueDay: 16 };
    const buy = (title: string, cents: number, date: string, times?: number) => newMoney(c, { title, cents, flow: 'out', date, cardId: 'k', times });
    const d = dbOf(card, buy('dezembro', 1000, '2026-12-20'), buy('parcelado', 3000, '2026-12-20', 3), buy('depois', 700, '2027-01-12'), newMoney(c, { title: 'luz', cents: 500, flow: 'out', date: '2027-01-20', paid: false }), newMoney(c, { title: 'salário', cents: 9000, flow: 'in', date: '2027-01-05', paid: false }));
    const names = (m: string) => dueIn(d, m).map((s) => [s.money.title, s.cents]);
    expect(names('2027-01')).toEqual([['luz', 500], ['dezembro', 1000], ['parcelado', 1000]]);
    expect(names('2027-02')).toEqual([['parcelado', 1000], ['depois', 700]]);
    expect(lookAt(d, '2027-01', '2027-01-01').list).toEqual([]);
    const late: Rec = { ...card, closeDay: 25, dueDay: 5 } as Rec;
    expect(dueIn(dbOf(late, buy('virada', 100, '2026-12-20')), '2027-01').map((s) => s.cents)).toEqual([100]);
  });
});
