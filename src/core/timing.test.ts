import { expect, test } from 'vitest';
import { makeCtx, newTask } from './actions';
import type { Db, Habit, Rec, Settings, Task } from './model';
import * as T from './timing';

const at = (t: string) => makeCtx(new Date(`2027-01-06T${t}`));
const put = (db: Db, list: Rec[]) => { for (const r of list) (db as Map<string, Rec>).set(r.id, r); };
test('mede, guarda a média e vira a duração da tarefa', () => {
  const c = at('10:00:00'), db: Db = new Map();
  const t = newTask(c, 'Lavar a louça', { area: 'Casa', date: c.today, minutes: 30, rule: { freq: 'day', every: 1 } });
  put(db, [t]);
  const key = `${t.id}@${c.today}`;
  put(db, T.startTimer(db, c, t.id, key, c.today));
  const out = T.withTimer(db, at('10:12:00'), t.id, []);
  put(db, out);
  expect((db.get(t.id) as Task).times).toEqual([720]);
  expect((db.get(t.id) as Task).minutes).toBe(12);
  expect((db.get('settings') as Settings).timer).toBeUndefined();
});
test('timer esquecido não entra na média, e cada registro aparece uma vez só', () => {
  const c = at('08:00:00'), h: Habit = { ...c.base(), kind: 'habit', name: 'Skincare', rule: { freq: 'day', every: 1 }, start: c.today, order: 0, times: [300] };
  const db: Db = new Map([[h.id, h]]);
  put(db, T.startTimer(db, c, h.id, h.id, c.today));
  expect(T.finishTimer(db, at('12:00:00')).some((r) => r.id === h.id)).toBe(false);
  const out = T.finishTimer(db, at('08:05:00'));
  expect(new Set(out.map((r) => r.id)).size).toBe(out.length);
  expect((out.find((r) => r.id === h.id) as Habit).times).toEqual([300, 300]);
  expect(T.average([60, 120, 180])).toBe(120);
  expect([T.sayTime(40), T.sayTime(725), T.sayTime(4200), T.clockOf(65)]).toEqual(['40 s', '12 min', '1 h 10 min', '1:05']);
});
