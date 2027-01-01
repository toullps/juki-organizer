import { describe, expect, it } from 'vitest';
import * as A from './actions';
import { houseOf, roomNow, roomOf } from './house';
import { itemsOn } from './items';
import type { Db, Rec } from './model';

const today = '2027-01-06';
let n = 0;
const c = A.makeCtx(new Date(`${today}T10:00:00`), () => `h${++n}`);
const put = (db: Db, recs: Rec[]): Db => { const m = new Map(db); for (const r of recs) m.set(r.id, r); return m; };
const task = (title: string, x = {}) => A.newTask(c, title, { area: 'Casa', ...x });
const room = (db: Db, id: string) => houseOf(db, today).find((r) => r.id === id)!;

describe('a casinha', () => {
  it('adivinha o cômodo pelo nome, e o escolhido à mão vale mais', () => {
    const at = (title: string, r?: string) => roomOf({ title, room: r });
    expect(['Lavar a louça', 'Tirar o lixo', 'Lavar roupa', 'Limpar o banheiro', 'Trocar a roupa de cama', 'Varrer a casa', 'Limpar a pia do banheiro', 'Ir ao mercado', 'Cozinhar 3 jantares para a semana', 'Arrumar o guarda-roupa'].map((t) => at(t)))
      .toEqual(['cozinha', 'entrada', 'lavanderia', 'banheiro', 'quarto', 'sala', 'banheiro', 'cozinha', 'cozinha', 'quarto']);
    expect(at('Lavar a louça', 'sala')).toBe('sala');
    expect(at('Lavar a louça', 'sótão')).toBe('cozinha');
  });
  it('mostra toda tarefa aberta da casa uma vez, e só as da casa', () => {
    const db = put(new Map(), [task('Lavar a louça', { date: today, rule: { freq: 'day', every: 1 } }), task('Limpar o fogão', { date: '2027-01-09' }), task('Pintar'), A.newTask(c, 'Cozinha do trabalho', { area: 'Trabalho', date: today })]);
    expect(houseOf(db, today).flatMap((r) => r.open.map((i) => i.task.title)).sort()).toEqual(['Lavar a louça', 'Limpar o fogão', 'Pintar']);
    expect(room(db, 'cozinha')).toMatchObject({ today: 1, shining: false });
    expect(roomNow(db, houseOf(db, today), today)).toBe('cozinha');
  });
  it('o que ficou para trás aparece sem data e não chama', () => {
    const db = put(new Map(), [task('Limpar o fogão', { date: '2027-01-02' })]);
    expect(room(db, 'cozinha').open[0].day).toBeUndefined();
    expect(room(db, 'cozinha').today).toBe(0);
    expect(roomNow(db, houseOf(db, today), today)).toBeUndefined();
  });
  it('brilha depois de cuidado, e para de brilhar em silêncio depois de uma semana', () => {
    let db = put(new Map(), [task('Lavar a louça', { date: today, rule: { freq: 'day', every: 1 } })]);
    db = put(db, A.completeTask(db, c, itemsOn(db, today)[0]));
    expect(room(db, 'cozinha')).toMatchObject({ shining: true, today: 0 });
    expect(room(db, 'cozinha').open[0].day).toBe('2027-01-07');
    const old = put(new Map(), [task('Limpar o fogão', { status: 'done', doneOn: '2026-12-30' })]);
    expect(room(old, 'cozinha').shining).toBe(false);
  });
});
