import { describe, expect, it } from 'vitest';
import * as A from './actions';
import { answered, dueCards, PER_DAY } from './cards';
import { groupsOf, membersOf, shelves, spelled } from './collection';
import { addDays } from './dates';
import { habitsOn, itemsOn, leaveAt, leftBehind, nextItem } from './items';
import { settingsOf, type Db, type Flash, type Habit, type Piece, type Rec, type Topic } from './model';
import * as R from './reminders';
import { kpopEntries, search, usEntries } from './search';
import type { UsRow } from './us';

const T = '2027-01-04';
let n = 0;
const c = A.makeCtx(new Date(`${T}T08:00:00`), () => `b${++n}`);
const now = new Date(c.now);
const put = (db: Db, recs: Rec[]): Db => { const m = new Map(db); for (const r of recs) m.set(r.id, r); return m; };
const on = (more = {}): Db => { const d = put(new Map(), A.saveSettings(new Map(), c, {})); return put(d, A.saveSettings(d, c, { remind: { ...settingsOf(d).remind, on: true, summary: false, insist: false }, ...more })); };
const hour = (q: R.Queued) => { const d = new Date(q.at); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };

describe('hora de sair', () => {
  it('conta o caminho e toma o lugar do aviso padrão', () => {
    expect([leaveAt({ time: '19:10', travel: 45 }), leaveAt({ time: '00:10', travel: 45 }), leaveAt({ time: '19:10' })]).toEqual(['18:25', undefined, undefined]);
    const e = A.newEvent(c, 'Dentista', T, { time: '15:00', travel: 40 });
    const q = R.queue(put(on(), [e]), now);
    expect(q.map(hour)).toEqual(['14:20']);
    expect(q[0].message.body).toBe('Hora de sair. Começa às 15h');
    expect(R.noticeOf(put(on(), [e]), q[0].message.tag)?.title).toBe('Dentista');
    expect(R.queue(put(on(), [{ ...e, remind: 60 }]), now).map(hour)).toEqual(['14:00', '14:20']);
  });
});
it('o fim do foco entra na fila uma vez e não toca depois', () => {
  const focusEnd = { key: 't1', title: 'Ler', at: new Date(`${T}T08:25:00`).toISOString() };
  expect(R.queue(on({ focusEnd }), now).map((q) => [hour(q), q.message.body])).toEqual([['8:25', 'Ler']]);
  expect(R.queue(on({ focusEnd }), new Date(`${T}T08:26:00`))).toEqual([]);
});
it('na viagem, hábitos e rotinas da casa esperam e o resto continua', () => {
  const db = put(on({ trips: [{ from: T, to: addDays(T, 2) }] }), [
    { ...c.base('h'), kind: 'habit', name: 'Água morna', rule: { freq: 'day', every: 1 }, start: T, order: 0 } as Habit,
    A.newTask(c, 'Louça', { area: 'Casa', date: T, rule: { freq: 'day', every: 1 } }), A.newTask(c, 'Chamar o encanador', { area: 'Casa', date: T }), A.newTask(c, 'Diário', { date: T, rule: { freq: 'day', every: 1 } })]);
  expect(habitsOn(db, T)).toHaveLength(0);
  expect(itemsOn(db, T).map((i) => i.task.title).sort()).toEqual(['Chamar o encanador', 'Diário']);
  expect(habitsOn(db, addDays(T, 3))).toHaveLength(1);
  expect(itemsOn(db, addDays(T, 3)).map((i) => i.task.title).sort()).toEqual(['Diário', 'Louça']);
  expect(nextItem(db, itemsOn(db, addDays(T, 3)).find((i) => i.task.title === 'Louça')!.task, T)?.day).toBe(addDays(T, 3));
  expect(leftBehind(db, addDays(T, 3)).map((i) => i.task.title)).toEqual(['Chamar o encanador']);
});
it('cartões: poucos por dia, o que lembra demora mais, matéria parada não pede', () => {
  const topic = { ...c.base('m'), kind: 'topic', sphere: 'study', type: 'subject', name: 'Coreano', status: 'open', stages: [] } as Topic;
  const f = (id: string): Flash => ({ ...c.base(id), kind: 'flash', topicId: 'm', front: id, back: 'x', box: 0, due: T });
  const all = Array.from({ length: 12 }, (_, i) => f(`f${i}`));
  const db = put(new Map(), [topic, ...all]);
  expect(dueCards(db, T)).toHaveLength(PER_DAY);
  const one = answered(all[0], true, T), two = answered(one, true, one.due), miss = answered(two, false, two.due);
  expect([one.due, two.due, miss.due, miss.box]).toEqual([addDays(T, 1), addDays(T, 4), addDays(T, 5), 0]);
  expect(dueCards(put(db, [one]), T)).toHaveLength(PER_DAY - 1);
  expect(dueCards(put(db, all.slice(0, 8).map((x) => answered(x, false, T))), T)).toHaveLength(0);
  expect(dueCards(put(db, [{ ...topic, status: 'paused' }]), T)).toHaveLength(0);
});
it('coleção por grupo e, dentro, por integrante', () => {
  const p = (id: string, group: string, have: boolean, member?: string): Piece => ({ ...c.base(id), kind: 'piece', group, member, title: id, type: 'card', have });
  const db = put(new Map(), [p('a', 'SEVENTEEN', true, 'Vernon'), p('b', 'SEVENTEEN', false, 'Mingyu'), p('c', 'SEVENTEEN', true), p('d', 'ATEEZ', false)]);
  expect(shelves(db).map((s) => [s.group, s.have, s.want, s.members.map((m) => m.name)])).toEqual([['ATEEZ', 0, 1, [undefined]], ['SEVENTEEN', 2, 1, [undefined, 'Mingyu', 'Vernon']]]);
  expect(shelves(db, 'have').map((s) => s.members.length)).toEqual([2]);
  expect(groupsOf(db, ['Mingyu', 'V', 'NCT WISH', 'Changmin (Q)'])).toEqual(['ATEEZ', 'BTS', 'NCT WISH', 'SEVENTEEN', 'THE BOYZ']);
  expect(membersOf(db, 'SEVENTEEN')).toContain('S.Coups');
  expect(spelled(' seventeen', groupsOf(db, []))).toBe('SEVENTEEN');
});
it('a busca acha K-pop e us, sem contar a resposta da semana', () => {
  const row = (id: string, kind: UsRow['kind'], data: UsRow['data']): UsRow => ({ id, kind, mine: false, data, at: c.now, updatedAt: c.now });
  const us = usEntries([row('1', 'post', { text: 'olha o gato' }), row('2', 'item', { list: 'ask', title: 'gato?', text: 'gato' }), row('3', 'item', { list: 'Filmes', title: 'O gato' }), row('4', 'gift', { title: 'gato' }), row('5', 'item', { list: 'lastfm', title: 'gato' })]);
  expect(search(new Map(), 'gato', 60, us).map((f) => f.id).sort()).toEqual(['1', '3']);
  const db = on();
  expect(search(db, 'enhypen', 60, kpopEntries(db, T)).length).toBeGreaterThan(0);
});
