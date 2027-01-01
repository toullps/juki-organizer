import { describe, expect, it } from 'vitest';
import * as A from './actions';
import { adapt, logGoal, newGoal, setGoalStatus } from './goals';
import type { Db, Goal, Rec } from './model';
import { upkeep, type UsRow } from './us';
import { goalWalk, oneWalk } from './walk';

let n = 0;
const c = A.makeCtx(new Date('2027-03-04T15:00:00'), () => `w${++n}`), T = '2027-03-04';
const put = (db: Db, recs: Rec[]): Db => { const m = new Map(db); for (const r of recs) m.set(r.id, r); return m; };
const goal = (name: string, x: Partial<Goal> = {}): Goal => ({ ...newGoal(c, name), ...x });

describe('caminho das metas', () => {
  it('anda uma bandeirinha por meta alcançada e uns passinhos com o avanço', () => {
    const a = goal('A'), b = goal('B', { type: 'number', target: 10 }), p = goal('P', { status: 'paused' });
    let db = put(new Map(), [a, b, p]);
    expect(goalWalk(db, T)).toMatchObject({ at: 0, done: 0, stops: [{ id: a.id }, { id: b.id }] });
    db = put(db, [logGoal(c, b.id, { type: 'amount', value: 5 })]);
    expect(goalWalk(db, T)).toMatchObject({ at: 0.4, stops: [{ id: b.id }, { id: a.id }] });
    db = put(db, setGoalStatus(db, c, a, 'done'));
    expect(goalWalk(db, T)).toMatchObject({ at: 1.4, done: 1, stops: [{ id: a.id, done: true }, { id: b.id, done: false }] });
  });
  it('bater a quantidade não passa da bandeirinha sem a pessoa marcar, e outro ano começa do zero', () => {
    const b = goal('B', { type: 'number', target: 2 });
    let db = put(new Map(), [b, logGoal(c, b.id, { type: 'amount', value: 9 })]);
    expect(goalWalk(db, T).at).toBe(0.8);
    db = put(db, setGoalStatus(db, c, b, 'done'));
    expect(goalWalk(db, T).at).toBe(1);
    expect(goalWalk(db, '2028-01-02')).toEqual({ stops: [], at: 0, done: 0 });
  });
  it('uma meta só: etapas ou quatro paradas', () => {
    const s = goal('S', { type: 'steps', stages: [{ id: '1', title: 'um', done: false }, { id: '2', title: 'dois', done: true }] });
    expect(oneWalk(put(new Map(), [s]), s, T)).toMatchObject({ at: 1, done: 1, stops: [{ label: 'dois', done: true }, { label: 'um', done: false }] });
    const q = goal('Q', { type: 'number', target: 12, unit: 'aulas' });
    expect(oneWalk(put(new Map(), [q, logGoal(c, q.id, { type: 'amount', value: 6 })]), q, T)).toMatchObject({ at: 2, done: 2, stops: [{ label: '3 aulas' }, {}, {}, { label: '12 aulas', done: false }] });
    expect(oneWalk(new Map(), goal('D'), T)).toBeUndefined();
    expect(adapt(c, q, { target: 3 }, 'x')).toHaveLength(2);
  });
  it('no us vai só a posição, e só com o convite ligado', () => {
    const a = goal('Segredo', { status: 'done' }), db = put(new Map(), [a, goal('Outro')]);
    expect(upkeep(db, [], 'eu', {}, T, () => undefined).put).toEqual([]);
    const { put: sent } = upkeep(db, [], 'eu', { walk: true }, T, () => undefined);
    expect(sent).toEqual([{ id: 'walk:eu', kind: 'item', data: { list: 'walk', steps: 1, target: 2 } }]);
    const row = { ...sent[0], mine: true, at: '', updatedAt: '' } as UsRow;
    expect(upkeep(db, [row], 'eu', { walk: true }, T, () => undefined)).toEqual({ put: [], drop: [] });
    expect(upkeep(db, [row], 'eu', {}, T, () => undefined).drop).toEqual([row]);
  });
});
