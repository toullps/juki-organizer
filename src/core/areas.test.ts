import { describe, expect, it } from 'vitest';
import * as A from './actions';
import { areaCards, emptyAreas } from './areas';
import { itemsOn } from './items';
import type { Db, Rec } from './model';

const today = '2027-01-06';
const c = A.makeCtx(new Date(`${today}T10:00:00`));
const put = (db: Db, recs: Rec[]): Db => { const m = new Map(db); for (const r of recs) m.set(r.id, r); return m; };
const titles = (db: Db, only = false) => areaCards(db, today, only).map((x) => [x.name, x.open.map((i) => i.task.title), x.done.map((i) => i.task.title)]);

describe('tarefas por área', () => {
  it('junta por área, na ordem da pessoa, com a data mais próxima antes e sem data no fim', () => {
    const db = put(new Map(), [A.newTask(c, 'Depois', { area: 'Casa', date: '2027-01-09' }), A.newTask(c, 'Solta', { area: 'Casa' }), A.newTask(c, 'Já', { area: 'Casa', date: today }), A.newTask(c, 'Xyz', {}), A.newTask(c, 'Minha', { area: 'Pessoal' })]);
    expect(titles(db)).toEqual([['Pessoal', ['Minha'], []], ['Casa', ['Já', 'Depois', 'Solta'], []], ['Outros', ['Xyz'], []]]);
    expect(titles(db, true)).toEqual([['Casa', ['Já'], []]]);
    expect(emptyAreas(db, areaCards(db, today))).not.toContain('Casa');
    expect(emptyAreas(db, areaCards(db, today))).toContain('Trabalho');
  });
  it('a que se repete aparece uma vez: feita no dia, e com a próxima data no dia seguinte', () => {
    const t = A.newTask(c, 'Louça', { area: 'Casa', date: '2027-01-04', rule: { freq: 'day', every: 1 } });
    let db = put(new Map(), [t]);
    expect(titles(db)).toEqual([['Casa', ['Louça'], []]]);
    db = put(db, A.completeTask(db, c, itemsOn(db, today)[0]));
    expect(titles(db)).toEqual([['Casa', [], ['Louça']]]);
    expect(areaCards(db, '2027-01-07')[0]).toMatchObject({ open: [{ day: '2027-01-07' }], done: [] });
  });
  it('conta o que foi feito nesta semana e deixa de fora semanas passadas e arquivadas', () => {
    const t = (title: string, doneOn: string) => ({ ...A.newTask(c, title, { area: 'Casa' }), status: 'done' as const, doneOn });
    const db = put(new Map(), [t('Domingo', '2027-01-03'), t('Antes', '2027-01-02'), { ...A.newTask(c, 'Guardada', { area: 'Casa' }), status: 'archived' as const }]);
    expect(titles(db)).toEqual([['Casa', [], ['Domingo']]]);
  });
});
