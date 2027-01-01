import { expect, test } from 'vitest';
import { makeCtx } from './actions';
import { eventsOn } from './items';
import type { Db, Rec } from './model';
import * as U from './us';

const c = makeCtx(new Date('2027-01-04T15:00:00'));
const put = (db: Db, recs: Rec[]): Db => { const m = new Map(db); for (const r of recs) m.set(r.id, r); return m; };
const row = (id: string, kind: U.UsKind, x: Partial<U.UsRow> = {}): U.UsRow => ({ id, kind, mine: true, data: {}, at: '2027-01-04T10:00:00.000Z', updatedAt: '2027-01-04T10:00:00.000Z', ...x });
const start = U.instant('2027-01-08', '20:00'), end = U.instant('2027-01-08', '22:00');
const plan = (data: U.Data = {}) => row('p', 'plan', { data: { title: 'Jogo', start, end, by: 'a', weekly: true, ...data } });
const yes = row('answer:p:b', 'answer', { parent: 'p', data: { yes: true, start } });

test('plano de toda semana acha a próxima vez e pula a que ficou de fora', () => {
  const later = U.instant('2027-01-20', '12:00');
  expect(U.nextTime(plan(), later)?.[0]).toBe(U.instant('2027-01-22', '20:00'));
  expect(U.nextTime(plan({ skips: [U.instant('2027-01-22', '20:00')] }), later)?.[0]).toBe(U.instant('2027-01-29', '20:00'));
  expect(U.nextTime(plan({ until: later }), later)).toBeUndefined();
  expect(U.nextTime(plan({ weekly: undefined }), later)).toBeUndefined();
  expect(U.timesIn(plan(), U.instant('2027-02-01', '00:00'), U.instant('2027-03-01', '00:00')).map((t) => U.local(t[0]).day)).toEqual(['2027-02-05', '2027-02-12', '2027-02-19', '2027-02-26']);
});
test('entra na agenda repetindo, acompanha o que foi pulado e não volta se a pessoa apagou', () => {
  const has = (db: Db, day: string) => eventsOn(db, day).some((e) => e.title === 'Jogo');
  let db = put(new Map(), U.planEvents(new Map(), c, [plan(), yes]));
  expect([has(db, '2027-01-08'), has(db, '2027-01-15'), has(db, '2027-01-16')]).toEqual([true, true, false]);
  expect(U.planEvents(db, c, [plan(), yes])).toHaveLength(0);
  const skipped = plan({ skips: [U.instant('2027-01-15', '20:00')] });
  db = put(db, U.planEvents(db, c, [skipped, yes]));
  expect([has(db, '2027-01-15'), has(db, '2027-01-22')]).toEqual([false, true]);
  db = put(db, U.planEvents(db, c, [plan({ until: U.instant('2027-01-23', '10:00') }), yes]));
  expect([has(db, '2027-01-22'), has(db, '2027-01-29')]).toEqual([true, false]);
  const gone = put(db, [{ ...db.get('us:p')!, deletedAt: c.now }]);
  expect(U.planEvents(gone, c, [skipped, yes])).toHaveLength(0);
});
test('a pergunta da semana é a mesma para os dois e guarda uma resposta de cada', () => {
  expect(U.questionOf('2027-01-03')).toBe(U.QUESTIONS[0]);
  expect(U.questionOf('2028-01-02')).toBe(U.QUESTIONS[0]);
  const items = [row(U.weeklyId('ask', '2027-01-03', 'a'), 'item', { data: { list: 'ask', text: 'x' } }), row(U.weeklyId('ask', '2027-01-03', 'b'), 'item', { mine: false, data: { list: 'ask', text: 'y' } })];
  expect(U.weekOf(items, 'ask', '2027-01-03')).toMatchObject({ mine: { data: { text: 'x' } }, theirs: { data: { text: 'y' } } });
  expect(U.weeksWith(items, 'ask')).toEqual(['2027-01-03']);
});
