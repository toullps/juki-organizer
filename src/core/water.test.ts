import { describe, expect, it } from 'vitest';
import * as A from './actions';
import { habits, habitsOn } from './items';
import { all, type Db, type Rec } from './model';
import * as P from './porta';
import { addWater, liters, parseWater, setWaterGoal, waterGoal, waterOn, waterSince } from './water';
import * as W from './widgets';

const c = A.makeCtx(new Date('2027-01-04T15:00:00'), () => 'x');
const put = (db: Db, recs: Rec[]): Db => new Map([...db, ...recs.map((r) => [r.id, r] as const)]);
describe('água', () => {
  const old = A.newHabit(new Map(), c, 'Beber água', { id: 'h' }), teeth = A.newHabit(new Map(), c, 'Dentes', { id: 'd' });
  it('soma, muda a meta e não vira hábito nem ponto', () => {
    let db = put(new Map(), [old, teeth]);
    db = put(db, addWater(db, c, c.today, 250)); db = put(db, addWater(db, c, c.today, 500)); db = put(db, setWaterGoal(db, c, 2400));
    expect([waterOn(db, c.today), waterGoal(db)]).toEqual([750, 2400]);
    expect(habits(db).map((h) => h.id)).toEqual(['d']); expect(habitsOn(db, c.today).map((h) => h.id)).toEqual(['d']);
    expect(all(db, 'ledger')).toEqual([]);
  });
  it('o cartão fica no lugar do hábito antigo, e a conta convidada só muda depois do primeiro copo', () => {
    const db = put(new Map(), [old]);
    expect(habits(db)).toEqual([]);
    expect(waterSince(put(db, addWater(db, c, '2027-01-02', 250)), c.today)).toBe('2027-01-02');
    const guest = put(db, A.saveSettings(db, c, { kpop: { groups: 'X' } }));
    expect(habits(guest)).toHaveLength(1);
    expect(habits(put(guest, addWater(guest, c, c.today, 250)))).toEqual([]);
  });
  it('lê quantidades', () => { expect(['300', '300 ml', '1,5 L', '1,5', 'oi', '0'].map(parseWater)).toEqual([300, 300, 1500, 1500, undefined, undefined]); expect([liters(750), liters(2400)]).toEqual(['750 mL', '2,4 litros']); });
  it('a porta soma só depois do primeiro copo no app', () => {
    let db = put(new Map(), [teeth]);
    expect(P.markCare(db, c, 'água').recs).toEqual([]);
    db = put(db, addWater(db, c, c.today, 250));
    const r = P.drink(db, c, 500);
    expect(r.recs.map((x) => x.kind)).toEqual(['habitLog']); expect(r.say).toBe('Água: 750 mL de 2 litros.');
    expect(P.markCare(db, c, 'agua').say).toBe('Água: 500 mL de 2 litros.');
  });
  it('o cartão entra ao lado dos cuidados e não volta depois de tirado', () => {
    const db = put(new Map(), A.saveSettings(new Map(), c, { phoneHome: W.PHONE_HOME.filter((w) => w.type !== 'water') })), home = (d: Db) => W.homeOf([...all(d, 'settings')][0], true).map((w) => w.type);
    expect(home(db)[home(db).indexOf('care') + 1]).toBe('water');
    expect(home(put(db, W.removeWidget(db, c, 'water', true)))).not.toContain('water');
  });
});
