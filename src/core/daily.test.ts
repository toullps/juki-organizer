import { describe, expect, it } from 'vitest';
import * as A from './actions';
import * as D from './daily';
import { itemsOn } from './items';
import { DEFAULT_SETTINGS, type Db, type Rec } from './model';

const today = '2027-01-06';
const c = A.makeCtx(new Date(`${today}T20:30:00`));
const put = (db: Db, recs: Rec[]): Db => { const m = new Map(db); for (const r of recs) m.set(r.id, r); return m; };
const db0: Db = new Map();

describe('dia a dia', () => {
  it('fecha o dia só à noite, sem o que ainda tem hora e sem dobrar o que se repete', () => {
    const one = A.newTask(c, 'Avulsa', { date: today }), late = A.newTask(c, 'Mais tarde', { date: today, time: '22:00' }), daily = A.newTask(c, 'Louça', { date: today, rule: { freq: 'day', every: 1 } });
    const db = put(db0, [one, late, daily]);
    expect(D.leftovers(db, today, '18:00')).toHaveLength(0);
    const left = D.leftovers(db, today, '20:30');
    expect(left.map((i) => i.task.title).sort()).toEqual(['Avulsa', 'Louça']);
    const after = put(db, D.carry(db, c, left));
    expect(itemsOn(after, '2027-01-07').map((i) => i.task.title).sort()).toEqual(['Avulsa', 'Louça']);
    expect(D.leftovers(after, today, '20:30')).toHaveLength(0);
    expect(D.leftovers(put(db, D.closeDay(db, c)), today, '20:30')).toHaveLength(0);
  });
  it('tarefa de vários dias que continua amanhã não conta como sobra', () => {
    expect(D.leftovers(put(db0, [A.newTask(c, 'Mala', { date: '2027-01-05', endDate: '2027-01-08' })]), today, '21:00')).toHaveLength(0);
  });
  it('escolhe o que cabe no tempo e troca a escolha', () => {
    const t = (title: string, minutes: number) => A.newTask(c, title, { area: 'Casa', date: today, minutes });
    const db = put(db0, [t('a', 5), t('b', 5), t('c', 10), t('d', 30)]);
    expect(D.fits(db, 'Casa', today, 10).map((i) => i.task.title)).toEqual(['a', 'b']);
    expect(D.fits(db, 'Casa', today, 10, 2).map((i) => i.task.title)).toEqual(['c']);
    expect(D.fits(db, 'Outra', today, 10)).toEqual([]);
  });
  it('diz quando foi a última vez e como juntar hábitos', () => {
    const t = A.newTask(c, 'Lençol', { date: '2027-01-01', rule: { freq: 'day', every: 1 } });
    let db = put(db0, [t]);
    expect(D.lastDone(db, t)).toBeUndefined();
    db = put(db, A.completeTask(db, c, itemsOn(db, '2027-01-02')[0], '2027-01-02'));
    expect(D.ago(D.lastDone(db, t)!, today)).toBe('há 4 dias');
    expect(D.afterText('do café')).toBe('depois do café');
    expect(D.afterText('Depois do café')).toBe('depois do café');
    expect(D.afterText('escovar os dentes')).toBe('depois de escovar os dentes');
  });
  it('o recado do trabalho espera o próximo turno', () => {
    const s = { ...DEFAULT_SETTINGS, work: { days: [1, 2, 3, 4, 5], start: '07:00', end: '14:00' } };
    const at = (d: string) => new Date(d).toISOString(), note = (d: string) => ({ ...s, workNote: { text: 'ligar', at: at(d) } });
    expect(D.workNote(note('2027-01-05T13:00:00'), today, new Date('2027-01-06T08:00:00'))).toBe('ligar');
    expect(D.workNote(note('2027-01-06T07:30:00'), today, new Date('2027-01-06T08:00:00'))).toBeUndefined();
    expect(D.workNote(note('2027-01-05T13:00:00'), today, new Date('2027-01-06T15:00:00'))).toBeUndefined();
    expect(D.workNote(note('2027-01-05T13:00:00'), '2027-01-09', new Date('2027-01-09T08:00:00'))).toBeUndefined();
  });
  it('mostra de novo a anotação no dia e depois dele', () => {
    const db = put(db0, [{ ...A.newNote(c, 'x'), showOn: '2027-01-05' }, { ...A.newNote(c, 'y'), showOn: '2027-01-08' }]);
    expect(D.notesBack(db, today).map((n) => n.text)).toEqual(['x']);
  });
});
