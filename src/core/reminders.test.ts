import { describe, expect, it } from 'vitest';
import * as A from './actions';
import { newMoney } from './money';
import { get, settingsOf, type Db, type Rec, type Reminders } from './model';
import * as R from './reminders';
import { search } from './search';

let n = 0;
const at = (iso: string) => A.makeCtx(new Date(iso), () => `r${++n}`);
const put = (db: Db, recs: Rec[]): Db => { const m = new Map(db); for (const r of recs) m.set(r.id, r); return m; };
const T = '2027-01-04';
const c = at(`${T}T08:00:00`);
const now = new Date(c.now);
const base = (r: Partial<Reminders> = {}, more = {}): Db => { const d = put(new Map(), A.saveSettings(new Map(), c, {})); return put(d, A.saveSettings(d, c, { remind: { ...settingsOf(d).remind, on: true, summary: false, ...r }, ...more })); };
const times = (db: Db, when = now) => R.queue(db, when).map((q) => { const d = new Date(q.at); return `${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; });

describe('lembretes', () => {
  it('não agenda nada enquanto nenhum aparelho está ligado', () => {
    expect(R.queue(put(base({ on: false }), [A.newTask(c, 'x', { date: T, time: '10:00' })]), now)).toEqual([]);
  });
  it('tarefa com hora insiste e para ao concluir', () => {
    const t = A.newTask(c, 'Ligar', { date: T, time: '10:00' });
    let db = put(base({ times: 2 }), [t]);
    expect(times(db)).toEqual(['4 10:00', '4 10:15', '4 10:30']);
    db = put(db, R.markDone(db, at(`${T}T10:05:00`), `task|${t.id}|${T}|10:00`));
    expect(get(db, 'task', t.id)?.status).toBe('done');
    expect(times(db)).toEqual([]);
  });
  it('compromisso avisa antes e não insiste depois de começar', () => {
    expect(times(put(base(), [A.newEvent(c, 'Dentista', T, { time: '15:00' })]))).toEqual(['4 14:30', '4 14:45', '4 15:00']);
    expect(times(put(base(), [A.newEvent(c, 'Dentista', T, { time: '15:00', remind: 'off' })]))).toEqual([]);
    expect(times(put(base({ insist: false }), [A.newEvent(c, 'Viagem', '2027-01-06', { time: '15:00', remind: 1440 })]))).toEqual(['5 15:00']);
  });
  it('adiar muda a hora; "já vi" encerra', () => {
    const t = A.newTask(c, 'Ligar', { date: T, time: '10:00' });
    const ref = `task|${t.id}|${T}|10:00`;
    const db = put(base({ times: 1 }), [t]);
    expect(times(put(db, R.snooze(db, at(`${T}T10:20:00`), ref, 60)))).toEqual(['4 11:20', '4 11:35']);
    expect(times(put(db, R.seen(db, c, ref)))).toEqual([]);
  });
  it('adiado de ontem para hoje continua valendo', () => {
    const t = A.newTask(c, 'Ligar', { date: '2027-01-03', time: '23:00' });
    const db = put(base({ insist: false }), [t]);
    expect(times(put(db, R.snooze(db, at(`${T}T07:30:00`), `task|${t.id}|2027-01-03|23:00`, 60)))).toEqual(['4 08:30']);
  });
  it('silêncio segura contas e repetições, mas não o horário escolhido', () => {
    expect(times(put(base({ noticeAt: '05:00' }), [newMoney(c, { title: 'Luz', cents: 100, flow: 'out', date: '2027-01-05' })])).slice(0, 2)).toEqual(['5 06:00', '5 06:15']);
    expect(times(put(base(), [A.newTask(c, 'Tarde', { date: T, time: '21:50' })]))).toEqual(['4 21:50']);
    expect(times(put(base(), [A.newTask(c, 'Tarde', { date: T, time: '23:00' })]))).toEqual(['4 23:00']);
  });
  it('contas esperam o fim do trabalho quando a pessoa pede', () => {
    const work = { work: { days: [1, 2, 3, 4, 5], start: '07:00', end: '14:00' } };
    expect(times(put(base({ atWork: false, insist: false }, work), [newMoney(c, { title: 'Luz', cents: 100, flow: 'out', date: T, paid: false })]))).toEqual(['4 14:00']);
  });
  it('resumo sai todo dia, sem insistir, com o que já se sabe', () => {
    const db = put(base({ summary: true }), [A.newTask(c, 'Regar', { date: '2027-01-05' }), A.newEvent(c, 'Dentista', '2027-01-05', { time: '15:00' })]);
    const all = R.queue(db, now).filter((q) => q.message.tag.startsWith('resumo'));
    expect(all).toHaveLength(R.HORIZON);
    expect(all[0].message.body).toBe('Dentista às 15h. Uma tarefa: Regar.');
    expect(new Date(all[0].at).getHours()).toBe(6);
    expect(all[1].message.body).toBe('Nada marcado para hoje.');
  });
  it('modo discreto não mostra o conteúdo', () => {
    const q = R.queue(put(base({ discreet: true }), [A.newTask(c, 'Segredo', { date: T, time: '10:00' })]), now);
    expect(JSON.stringify(q)).not.toContain('Segredo');
  });
  it('hábito com horário some do dia em que foi feito', () => {
    const h = A.newHabit(new Map(), c, 'Escovar', { time: '21:00' });
    const db = put(base({ insist: false }), [h]);
    expect(times(db)[0]).toBe('4 21:00');
    expect(times(put(db, R.markDone(db, c, `habit|${h.id}|${T}|21:00`)))[0]).toBe('5 21:00');
  });
  it('mostra dentro do app um aviso que ficou sem resposta', () => {
    const db = put(base(), [A.newTask(c, 'Ligar', { date: T, time: '10:00' })]);
    expect(R.waiting(db, new Date(`${T}T10:20:00`))?.title).toBe('Ligar');
    expect(R.waiting(db, new Date(`${T}T09:20:00`))).toBeUndefined();
    expect(R.waiting(db, new Date(`${T}T14:20:00`))).toBeUndefined();
  });
  it('lista cabe no limite do servidor', () => {
    const many = Array.from({ length: 60 }, (_, i) => A.newTask(c, `t${i}`, { date: T, time: '10:00', rule: { freq: 'day', every: 1 } }));
    const q = R.queue(put(base({ times: 12 }), many), now);
    expect(q).toHaveLength(500);
    expect(new Set(q.map((x) => x.id)).size).toBe(500);
  });
});
describe('busca', () => {
  it('ignora acentos e acha em várias páginas', () => {
    const db = put(new Map(), [A.newTask(c, 'Comprar ração'), A.newNote(c, 'lista\nração do gato'), A.newProject(c, 'Jardim')]);
    expect(search(db, 'RACAO').map((r) => r.kind).sort()).toEqual(['note', 'task']);
    expect(search(db, 'gato racao').map((r) => r.kind)).toEqual(['note']);
    expect(search(db, ' ')).toEqual([]);
  });
});

describe('o que entrou em 2027', () => {
  const D = '2027-01-06';
  const tags = (db: Db) => R.queue(db, now).map((q) => `${q.message.tag.split('|')[0]} ${new Date(q.at).getDate()} ${new Date(q.at).getHours()}`);
  it('data sem hora avisa na véspera, e rotina de toda semana não', () => {
    const show = A.newEvent(c, 'Show', D, { area: 'K-pop', endDate: '2027-01-07' });
    expect(tags(put(base(), [show]))).toEqual(['day 5 9']);
    expect(tags(put(base({ events: false }), [show]))).toEqual([]);
    expect(tags(put(base(), [A.newEvent(c, 'Feira', D, { rule: { freq: 'week', every: 1 } })]))).toEqual([]);
    expect(R.noticeOf(put(base(), [show]), `day|${show.id}|${D}`)).toMatchObject({ kind: 'event', title: 'Show' });
  });
  it('anotação com dia marcado volta sem mostrar o texto', () => {
    const n = { ...A.newNote(c, 'segredo'), showOn: D } as Rec;
    const [q] = R.queue(put(base(), [n]), now);
    expect(new Date(q.at).getDate()).toBe(6);
    expect(JSON.stringify(q.message)).not.toContain('segredo');
  });
  it('água lembra de dia, para na meta e o toque soma um copo', () => {
    expect(tags(base())).toEqual([]);
    let db = base({ water: 4 });
    expect(tags(db).slice(0, 5)).toEqual(['water 4 9', 'water 4 13', 'water 4 17', 'water 4 21', 'water 5 9']);
    db = put(db, R.markDone(db, c, `water|agua|${T}|09:00`));
    expect(get(db, 'habitLog', `log:agua:${T}`)).toMatchObject({ amount: 250 });
    expect(tags(db)[0]).toBe('water 4 13');
    db = put(db, [{ ...get(db, 'habitLog', `log:agua:${T}`)!, amount: 2000 }]);
    expect(tags(db)[0]).toBe('water 5 9');
  });
  it('tarefa pulada só desta vez não avisa nem abre como pendente', () => {
    const t = A.newTask(c, 'Louça', { date: T, time: '18:00', rule: { freq: 'day', every: 1 } });
    const skip = { ...c.base(`occ:${t.id}:${T}`), kind: 'occurrence', taskId: t.id, date: T, status: 'skipped' } as Rec;
    const db = put(base({ insist: false }), [t, skip]);
    expect(tags(db)[0]).toBe('task 5 18');
    expect(R.noticeOf(db, `task|${t.id}@${T}|${T}|18:00`)).toBeUndefined();
  });
  it('fila cheia perde repetições distantes, nunca o primeiro aviso', () => {
    const many = Array.from({ length: 12 }, (_, i) => A.newTask(c, `t${i}`, { date: T, time: '20:00', rule: { freq: 'day', every: 1 } }));
    const q = R.queue(put(base({ times: 12 }), many), now);
    expect(q).toHaveLength(500);
    expect(q.filter((x) => x.id.endsWith('#0'))).toHaveLength(12 * 31);
  });
});
