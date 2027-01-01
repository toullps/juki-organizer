import { expect, it } from 'vitest';
import * as A from './actions';
import { addDays } from './dates';
import { families, fillOf, firstDay, habitFacts, habitTone, monthOf, onDay, weeksOf } from './meter';
import { metersOf } from './porta';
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
it('o dia mostra o que cai nele e o que foi feito fora da vez', () => {
  const w: Habit = { ...h, id: 'w', rule: { freq: 'week', every: 1, weekdays: [3] } };
  const db = mark(put(new Map(), [h, w]), w, '2027-01-19');
  expect(['2027-01-18', '2027-01-19', '2027-01-20'].map((d) => onDay(db, [h, w], d).map((x) => x.id))).toEqual([['d'], ['d', 'w'], ['d', 'w']]);
});
it('o widget recebe o medidor a partir dos dias resumidos do banco', () => {
  const r = { ...h, id: 'r', order: 1, target: 20 }, db = mark(put(new Map(), [h, r]), h, c.today);
  const m = metersOf(db, c, true, { d: [['2027-01-11', 'full', null], ['2027-01-12', 'rest', null]], r: [['2027-01-19', 'minimum', 10]] })!;
  expect(m.map((x) => x.map)).toEqual(['09r00000009', '00000000050']);
  expect(m[0]).toMatchObject({ done: true, tone: 0, week: 1 }); expect(m[1]).toMatchObject({ tone: 5, amount: 0, target: 20 });
  expect(metersOf(db, c, false)).toBeUndefined();
});

it('o mesmo hábito em horas diferentes vira um só, da manhã para a noite', () => {
  const mk = (id: string, name: string, routine?: string): Habit => ({ ...h, id, name, routine, target: 1 });
  const list = [mk('a', 'Escovar os dentes de manhã', 'manhã'), mk('b', 'Skincare manhã', 'manhã'), mk('c', 'Cuidar do cabelo'), mk('d', 'escovar os dentes depois do almoço', 'tarde'), mk('e', 'skincare da noite', 'noite'), mk('f', 'escovar os dentes à noite', 'noite'), mk('g', 'Ler', 'noite'), mk('h', 'Ler', 'noite'), mk('i', 'Ler à noite'), mk('j', 'Tomar café')];
  expect(families(list).map((f) => [f.name, f.parts.map((x) => x.id).join(''), f.whens.join()])).toEqual([['Escovar os dentes', 'adf', 'manhã,tarde,noite'], ['Skincare', 'be', 'manhã,noite'], ['Cuidar do cabelo', 'c', ''], ['Ler', 'g', 'noite'], ['Ler', 'h', 'noite'], ['Ler à noite', 'i', 'noite'], ['Tomar café', 'j', 'café']]);
  expect(families([...list].reverse())[2].whens).toEqual(['noite']);
  const two = [list[1], list[4]];
  let db = mark(put(new Map(), two), two[0], c.today);
  expect([fillOf(db, two, c.today), habitFacts(db, two, c.today).total]).toEqual([0.5, 1]);
  expect(metersOf(db, c, false, {})).toMatchObject([{ id: 'e', name: 'Skincare', done: false, amount: 1, target: 2 }]);
  db = mark(db, two[1], c.today);
  expect(metersOf(db, c, false, {})).toMatchObject([{ id: 'e', done: true, amount: 2 }]);
});
