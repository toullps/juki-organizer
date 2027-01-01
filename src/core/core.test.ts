import { describe, expect, it } from 'vitest';
import * as A from './actions';
import { makeBackup, mergeNewer, readBackup } from './backup';
import { parseCapture } from './capture';
import { categoryOf } from './category';
import { addDays, addMonths, weekStart } from './dates';
import * as I from './items';
import { balance, entriesOf } from './ledger';
import { all, get, type Db, type Inbox, type Rec, type Task } from './model';
import { occursOn } from './recurrence';
import { busyNow, suggest } from './suggest';
import { search } from './search';
import { undoChange } from './undo';

let n = 0;
const at = (day: string, time = '15:00') => A.makeCtx(new Date(`${day}T${time}:00`), () => `id${++n}`);
const put = (db: Db, recs: Rec[]): Db => { const m = new Map(db); for (const r of recs) m.set(r.id, r); return m; };
const empty: Db = new Map();
const c = at('2027-01-04'); // segunda

describe('datas e repetição', () => {
  it('soma dias e meses sem escorregar', () => {
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(weekStart('2027-01-04')).toBe('2027-01-03');
  });
  it('repete por dia, semana, mês e ano', () => {
    expect(occursOn({ freq: 'day', every: 3 }, '2027-01-01', '2027-01-07')).toBe(true);
    expect(occursOn({ freq: 'day', every: 3 }, '2027-01-01', '2027-01-06')).toBe(false);
    const seg = { freq: 'week' as const, every: 2, weekdays: [1, 4] };
    expect(occursOn(seg, '2027-01-04', '2027-01-07')).toBe(true);
    expect(occursOn(seg, '2027-01-04', '2027-01-11')).toBe(false);
    expect(occursOn(seg, '2027-01-04', '2027-01-18')).toBe(true);
    expect(occursOn({ freq: 'month', every: 1 }, '2027-01-31', '2027-02-28')).toBe(true);
    expect(occursOn({ freq: 'month', every: 1 }, '2027-01-31', '2027-03-28')).toBe(false);
    expect(occursOn({ freq: 'year', every: 1 }, '2027-05-10', '2028-05-10')).toBe(true);
    expect(occursOn({ freq: 'day', every: 1, until: '2027-01-02' }, '2027-01-01', '2027-01-03')).toBe(false);
  });
});

describe('tarefas e pontos', () => {
  const t = A.newTask(c, ' Lavar a louça ', { date: '2027-01-04' });
  const db = put(empty, [t]);
  const item = () => I.itemByKey(db, t.id)!;
  it('cadastrar só com título não dá pontos', () => { expect(t.title).toBe('Lavar a louça'); expect(balance(db)).toEqual({ xp: 0, points: 0 }); });
  it('conclui uma vez, reverte e conclui de novo sem duplicar', () => {
    let d = put(db, A.completeTask(db, c, item()));
    expect(balance(d)).toEqual({ xp: 10, points: 10 });
    d = put(d, A.completeTask(d, c, I.itemByKey(d, t.id)!));
    expect(balance(d).xp).toBe(10);
    d = put(d, [{ ...get(d, 'task', t.id)!, title: 'Outro nome' }]);
    expect(balance(d).xp).toBe(10);
    d = put(d, A.reopenTask(d, c, I.itemByKey(d, t.id)!));
    expect(balance(d)).toEqual({ xp: 0, points: 0 });
    expect(entriesOf(d, `task:${t.id}`)).toHaveLength(2);
    d = put(d, A.completeTask(d, c, I.itemByKey(d, t.id)!));
    expect(balance(d).points).toBe(10);
  });
  it('não conta nada antes de 01/01/2027, mas aceita registrar depois com a data certa', () => {
    expect(A.completeTask(db, c, item(), '2026-12-31').filter((r) => r.kind === 'ledger')).toHaveLength(0);
    expect(A.completeTask(db, c, item(), '2027-01-01').find((r) => r.kind === 'ledger')).toMatchObject({ date: '2027-01-01', xp: 10 });
  });
  it('cancelar não pontua e gamificação desligada também não', () => {
    expect(A.setTaskStatus(t, 'cancelled')).toHaveLength(1);
    const off = put(db, A.saveSettings(db, c, { game: false }));
    expect(A.completeTask(off, c, item())).toHaveLength(1);
  });
  it('desfazer pelo aviso devolve o registro e corrige o extrato sem apagar linhas', () => {
    const change = A.completeTask(db, c, item());
    let d = put(db, change);
    d = put(d, undoChange(db, d, c, change));
    expect(get(d, 'task', t.id)!.status).toBe('open');
    expect(balance(d)).toEqual({ xp: 0, points: 0 });
    expect(all(d, 'ledger')).toHaveLength(2);
  });
  it('a mesma conclusão feita em dois aparelhos vira uma linha só', () => {
    const a = A.completeTask(db, c, item()), b = A.completeTask(db, at('2027-01-04', '16:00'), item());
    expect(balance(put(put(db, a), b)).xp).toBe(10);
  });
});

describe('repetições', () => {
  const t = A.newTask(c, 'Tirar o lixo', { date: '2027-01-04', rule: { freq: 'week', every: 1, weekdays: [1, 4] }, steps: [{ id: 's', title: 'a', done: true }] });
  const db = put(empty, [t]);
  it('cada ocorrência tem histórico e pontos próprios', () => {
    let d = put(db, A.completeTask(db, c, I.itemsOn(db, '2027-01-04')[0]));
    expect(I.itemsOn(d, '2027-01-04')[0].done).toBe(true);
    expect(I.itemsOn(d, '2027-01-07')[0].done).toBe(false);
    expect(get(d, 'task', t.id)!.steps![0].done).toBe(false);
    d = put(d, A.completeTask(d, at('2027-01-07'), I.itemsOn(d, '2027-01-07')[0]));
    expect(balance(d).xp).toBe(20);
    expect(I.taskView(d, 'done', '2027-01-08')).toHaveLength(2);
  });
  it('mover uma ocorrência não duplica nem muda as outras', () => {
    const d = put(db, A.moveItem(db, c, I.itemsOn(db, '2027-01-04')[0], '2027-01-05'));
    expect(I.itemsOn(d, '2027-01-04')).toHaveLength(0);
    expect(I.itemsOn(d, '2027-01-05')).toHaveLength(1);
    expect(I.itemsOn(d, '2027-01-07')).toHaveLength(1);
  });
  it('pular tira só aquele dia, e o que passou não vira atraso', () => {
    const d = put(db, A.skipItem(db, c, I.itemsOn(db, '2027-01-04')[0]));
    expect(I.itemsOn(d, '2027-01-04')).toHaveLength(0);
    expect(I.leftBehind(d, '2027-03-01')).toHaveLength(0);
    expect(I.nextItem(d, t, '2027-01-04')!.day).toBe('2027-01-07');
  });
  it('o histórico sobrevive a mudar a regra', () => {
    let d = put(db, A.completeTask(db, c, I.itemsOn(db, '2027-01-04')[0]));
    d = put(d, [{ ...(get(d, 'task', t.id) as Task), date: '2027-01-05', rule: { freq: 'week', every: 1, weekdays: [2] } }]);
    expect(I.itemsOn(d, '2027-01-04')).toHaveLength(1);
  });
});

describe('hábitos', () => {
  const h = A.newHabit(empty, c, 'Beber água morna', { target: 6, unit: 'copos', start: '2027-01-01' });
  const db = put(empty, [h]);
  it('versão mínima e completa valem igual', () => {
    const min = put(db, A.setHabit(db, c, h, '2027-01-04', 'minimum'));
    expect(balance(min).xp).toBe(5);
    expect(balance(put(min, A.setHabit(min, c, h, '2027-01-04', 'full'))).xp).toBe(5);
    expect(balance(put(min, A.setHabit(min, c, h, '2027-01-04', 'none'))).xp).toBe(0);
  });
  it('registro parcial conta e descanso não pontua nem cobra', () => {
    expect(A.setHabitAmount(db, c, h, '2027-01-04', 2)[0]).toMatchObject({ level: 'minimum', amount: 2 });
    expect(A.setHabitAmount(db, c, h, '2027-01-04', 6)[0]).toMatchObject({ level: 'full' });
    expect(A.setHabit(db, c, h, '2027-01-04', 'rest')).toHaveLength(1);
    expect(A.setHabit(db, c, h, '2027-01-05', 'full')).toHaveLength(0);
  });
  it('pausar não apaga o que já foi feito', () => {
    let d = put(db, A.setHabit(db, c, h, '2027-01-04', 'full'));
    d = put(d, [{ ...h, paused: true }]);
    expect(I.habitsOn(d, '2027-01-04')).toHaveLength(1);
    expect(I.habitsOn(d, '2027-01-05')).toHaveLength(0);
    expect(balance(d).xp).toBe(5);
  });
});

describe('projetos, foco e anotações', () => {
  it('etapas e projeto pontuam separadamente e o progresso vem dos registros', () => {
    const p = { ...A.newProject(c, 'Zine'), stages: [{ id: 'a', title: 'Rascunho', done: false }] };
    let d = put(empty, [p, A.newTask(c, 'Comprar papel', { projectId: p.id })]);
    d = put(d, A.toggleStage(d, c, p, 'a'));
    expect(I.projectProgress(d, p.id)).toEqual({ done: 1, total: 2 });
    d = put(d, A.setProjectStatus(d, c, get(d, 'project', p.id)!, 'done'));
    expect(balance(d).xp).toBe(115);
    d = put(d, A.setProjectStatus(d, c, get(d, 'project', p.id)!, 'open'));
    expect(balance(d).xp).toBe(15);
  });
  it('foco não conclui a tarefa', () => {
    const t = A.newTask(c, 'Estudar');
    const d = put(put(empty, [t]), A.logFocus(put(empty, [t]), c, 'Estudar', 25, t.id));
    expect(get(d, 'task', t.id)!.status).toBe('open');
    expect(balance(d).xp).toBe(15);
    expect(A.logFocus(empty, c, 'x', 3)).toHaveLength(1);
  });
  it('converter preserva o texto original', () => {
    const i = A.newNote(c, 'Ideia de zine\ncom colagens');
    const [made, kept] = A.convertNote(put(empty, [i]), c, i, 'task');
    expect(made).toMatchObject({ title: 'Ideia de zine', description: 'Ideia de zine\ncom colagens' });
    expect(kept).toMatchObject({ text: i.text, status: 'converted', convertedTo: made.id });
  });
  it('o que estava na antiga caixa de entrada aparece em Anotações e na busca', () => {
    const was: Inbox = { ...c.base(), kind: 'inbox', text: 'ligar para a oficina', status: 'open' };
    const d = put(empty, [was, { ...c.base(), kind: 'inbox', text: 'já virou tarefa', status: 'converted' }, A.newNote(c, 'lista de filmes')]);
    expect(A.notesOf(d).filter(A.isOpenNote).map((n) => n.text).sort()).toEqual(['ligar para a oficina', 'lista de filmes']);
    expect(search(d, 'oficina')[0].type).toBe('anotação');
  });
});

describe('sugestões', () => {
  const heavy = A.newTask(c, 'Faxina', { energy: 3, minutes: 90, date: '2027-01-04', priority: 1 });
  const light = A.newTask(c, 'Regar planta', { energy: 1, minutes: 5 });
  const db = put(empty, [heavy, light]);
  const m = { today: '2027-01-04', time: '15:00' };
  it('respeita energia e tempo', () => {
    expect(suggest(db, { ...m, energy: 1 }).map((s) => s.title)).toEqual(['Regar planta']);
    expect(suggest(db, { ...m, energy: 3 })[0].title).toBe('Faxina');
    expect(suggest(db, { ...m, energy: 3, minutes: 15 }).map((s) => s.title)).toEqual(['Regar planta']);
  });
  it('não sugere o que depende de outra tarefa aberta', () => {
    const blocked = A.newTask(c, 'Pendurar roupa', { dependsOn: [light.id] });
    expect(suggest(put(db, [blocked]), { ...m, energy: 3 }).some((s) => s.title === 'Pendurar roupa')).toBe(false);
  });
  it('sabe do horário de trabalho', () => {
    const d = put(empty, A.saveSettings(empty, c, { work: { days: [1, 2, 3, 4, 5], start: '09:00', end: '14:00' } }));
    expect(busyNow(d, { ...m, time: '10:00' })).toBe('trabalho');
    expect(busyNow(d, m)).toBeUndefined();
    expect(busyNow(d, { today: '2027-01-03', time: '10:00' })).toBeUndefined();
    expect(busyNow(empty, { ...m, time: '10:00' })).toBeUndefined();
  });
  it('três prioridades no máximo, com as escolhidas primeiro', () => {
    const more = ['a', 'b', 'c', 'd'].map((x) => A.newTask(c, x, { date: '2027-01-04' }));
    let d = put(empty, more);
    d = put(d, A.togglePriority(d, c, more[3].id));
    expect(A.topThree(d, '2027-01-04').map((i) => i.task.title)).toEqual(['d', 'a', 'b']);
  });
  it('espalha as pendências sem lotar os dias', () => {
    const old = Array.from({ length: 5 }, (_, i) => A.newTask(c, `p${i}`, { date: '2026-12-30' }));
    const d = put(empty, old);
    const plan = A.spread(d, '2027-01-04', I.leftBehind(d, '2027-01-04'));
    expect(plan.map((p) => p.to)).toEqual(['2027-01-05', '2027-01-05', '2027-01-06', '2027-01-06', '2027-01-07']);
  });
});

describe('captura e backup', () => {
  const p = (s: string) => parseCapture(s, '2027-01-04');
  expect(p('imprimir dia 20').date).toBe('2027-01-20');
  expect(p('aluguel dia 2').date).toBe('2027-02-02');
  expect(p('foto dia 31')).toEqual({ title: 'foto', date: '2027-01-31', time: undefined });
  expect(p('aula sexta 19h')).toEqual({ title: 'aula', date: '2027-01-08', time: '19:00' });
  expect(p('ler a segunda').date).toBeUndefined();
  expect(p('segunda parte do livro').date).toBeUndefined();
  it('entende data e hora em português', () => {
    expect(p('Pagar luz amanhã às 16h')).toEqual({ title: 'Pagar luz', date: '2027-01-05', time: '16:00' });
    expect(p('Dentista na quarta 9h30')).toEqual({ title: 'Dentista', date: '2027-01-06', time: '09:30' });
    expect(p('Show 20/03')).toMatchObject({ title: 'Show', date: '2027-03-20' });
    expect(p('Ler 3 capítulos')).toEqual({ title: 'Ler 3 capítulos', date: undefined, time: undefined });
    expect(p('Comprar 30/02')).toMatchObject({ title: 'Comprar 30/02', date: undefined });
    expect(p('amanhã')).toEqual({ title: 'amanhã' });
    expect(p('Sentar à mesa e listar as 3 contas').title).toBe('Sentar à mesa e listar as 3 contas');
  });
  it('vai e volta, e recusa arquivo estranho', () => {
    const t = A.newTask(c, 'x');
    const db = put(empty, [t]);
    expect(readBackup(JSON.stringify(makeBackup(db, c.now)))).toEqual([t]);
    expect(() => readBackup('oi')).toThrow('não é um backup');
    expect(() => readBackup('{"app":"outro"}')).toThrow();
    expect(mergeNewer(db, [{ ...t, updatedAt: '2020' }])).toHaveLength(0);
  });
});

describe('vários dias seguidos', () => {
  const trip = A.newEvent(c, 'Viagem', '2027-01-17', { endDate: '2027-01-19' });
  const tidy = A.newTask(c, 'Arrumar o armário', { date: '2027-01-22', endDate: '2027-01-25' });
  const db = put(empty, [trip, tidy]);
  it('aparece em todos os dias do período e só neles', () => {
    expect(['2027-01-16', '2027-01-17', '2027-01-18', '2027-01-19', '2027-01-20'].map((d) => I.eventsOn(db, d).length)).toEqual([0, 1, 1, 1, 0]);
    expect(['2027-01-21', '2027-01-23', '2027-01-25', '2027-01-26'].map((d) => I.itemsOn(db, d).length)).toEqual([0, 1, 1, 0]);
  });
  it('só fica para rever depois do último dia, e conta uma vez na semana', () => {
    expect(I.leftBehind(db, '2027-01-24')).toHaveLength(0);
    expect(I.leftBehind(db, '2027-01-26')).toHaveLength(1);
    expect(I.taskView(db, 'week', '2027-01-20')).toHaveLength(1);
  });
  it('mudar de dia leva o período junto', () => {
    const [moved] = A.moveItem(db, c, I.itemsOn(db, '2027-01-22')[0], '2027-01-30') as Task[];
    expect([moved.date, moved.endDate]).toEqual(['2027-01-30', '2027-02-02']);
    expect((A.moveItem(db, c, I.itemsOn(db, '2027-01-22')[0], undefined) as Task[])[0].endDate).toBeUndefined();
  });
  it('entende o período escrito', () => {
    expect(parseCapture('viagem de 17 a 19/01', '2027-01-04')).toMatchObject({ title: 'viagem', date: '2027-01-17', endDate: '2027-01-19' });
    expect(parseCapture('curso do dia 30 ao dia 2', '2027-01-04')).toMatchObject({ title: 'curso', date: '2027-01-30', endDate: '2027-02-02' });
    expect(parseCapture('retiro de 30/01 a 2/02', '2027-01-04')).toMatchObject({ date: '2027-01-30', endDate: '2027-02-02' });
    expect(parseCapture('ler de 10 a 20 páginas', '2027-01-04').date).toBeUndefined();
  });
  it('a cor vem da área escolhida ou do assunto', () => {
    expect(categoryOf(db, tidy)).toBe('Casa');
    expect(categoryOf(db, { ...tidy, area: 'Trabalho' })).toBe('Trabalho');
    expect(categoryOf(db, A.newTask(c, 'Coisa qualquer'))).toBe('Outros');
  });
});

describe('uma vez só de uma repetição', () => {
  const t = A.newTask(c, 'Estudar', { date: '2027-01-04', time: '16:55', rule: { freq: 'day', every: 1 } });
  const db = put(empty, [t]), on = (d: Db, day: string) => I.itemsOn(d, day);
  it('muda o horário só naquele dia, e volta ao normal', () => {
    const d = put(db, A.retimeItem(db, c, on(db, '2027-01-06')[0], '19:00'));
    expect(['2027-01-05', '2027-01-06', '2027-01-07'].map((x) => on(d, x)[0].time)).toEqual(['16:55', '19:00', '16:55']);
    expect([I.usual(on(d, '2027-01-05')[0]), I.usual(on(d, '2027-01-06')[0])]).toEqual([true, false]);
    expect(get(d, 'task', t.id)!.time).toBe('16:55');
    const [o] = I.changedTimes(d, t, '2027-01-04');
    expect(I.changedTimes(put(d, A.resetOccurrence(o)), t, '2027-01-04')).toEqual([]);
  });
  it('guarda o horário ao passar para outro dia e ao concluir', () => {
    let d = put(db, A.retimeItem(db, c, on(db, '2027-01-06')[0], '19:00'));
    d = put(d, A.moveItem(d, c, on(d, '2027-01-06')[0], '2027-01-08'));
    const moved = on(d, '2027-01-08').find((i) => i.occ === '2027-01-06')!;
    expect(moved.time).toBe('19:00');
    d = put(d, A.completeTask(d, c, moved));
    expect(on(d, '2027-01-08').filter((i) => i.done).map((i) => i.time)).toEqual(['19:00']);
  });
  it('mostra o dia pulado ou que saiu do lugar', () => {
    let d = put(db, A.skipItem(db, c, on(db, '2027-01-06')[0]));
    d = put(d, A.moveItem(d, c, on(d, '2027-01-07')[0], '2027-01-08'));
    expect(['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'].map((x) => I.missedOn(d, x).length)).toEqual([0, 1, 1, 0]);
  });
  it('só junta o que acontece quase todo dia', () => {
    const f = (freq: 'day' | 'week' | 'month', every = 1, weekdays?: number[]) => I.frequent({ rule: { freq, every, weekdays } });
    expect([f('day'), f('week', 1, [1, 2, 3, 4, 5]), f('day', 2), f('week', 1, [1, 3, 5]), f('week', 2, [1, 2, 3, 4]), f('month'), I.frequent({})]).toEqual([true, true, false, false, false, false, false]);
  });
});

describe('duplicar tarefa', () => {
  const base: Task = { ...A.newTask(c, 'Levar o casaco', { date: '2027-01-06', time: '10:00', area: 'Casa', description: 'azul' }), steps: [{ id: 's1', title: 'Separar', done: true }] };
  const copyOf = (t: Task, key = t.id) => A.duplicateTask(c, I.itemByKey(put(empty, [t]), key)!);
  it('leva tudo junto, em outro registro e com as etapas abertas', () => {
    const d = copyOf(base);
    expect(d).toMatchObject({ title: 'Levar o casaco', date: '2027-01-06', time: '10:00', area: 'Casa', description: 'azul', status: 'open' });
    expect(d.id).not.toBe(base.id);
    expect(d.steps).toMatchObject([{ title: 'Separar', done: false }]);
    expect(d.steps![0].id).not.toBe('s1');
    expect(base.steps![0].done).toBe(true);
  });
  it('a cópia de uma feita volta aberta, e o que passou vai para hoje', () => {
    const d = copyOf({ ...base, status: 'done', doneOn: '2027-01-02', date: '2027-01-01', endDate: '2027-01-03', deadline: '2027-01-03' });
    expect(d).toMatchObject({ status: 'open', date: '2027-01-04', endDate: '2027-01-06', deadline: undefined });
    expect('doneOn' in d).toBe(false);
    expect(copyOf({ ...base, date: undefined }).date).toBeUndefined();
  });
  it('a repetição continua no mesmo ritmo, sem encher os dias que passaram', () => {
    const t: Task = { ...base, date: '2026-12-01', rule: { freq: 'day', every: 3 } };
    expect(copyOf(t, `${t.id}@2027-01-03`)).toMatchObject({ date: '2027-01-06', rule: t.rule });
    expect(copyOf(t, `${t.id}@2027-01-09`).date).toBe('2027-01-09');
    expect(copyOf({ ...t, rule: { ...t.rule!, until: '2026-12-31' } })).toMatchObject({ date: '2027-01-04', rule: undefined });
    const end: Task = { ...base, date: '2026-12-31', rule: { freq: 'month', every: 1 } };
    expect(copyOf(end, `${end.id}@2027-02-28`).date).toBe('2027-03-31');
  });
});

describe('dia em que a tarefa começa', () => {
  const t: Task = { ...A.newTask(c, 'Regar', { date: '2027-01-04' }), rule: { freq: 'day', every: 2, until: '2027-01-31' } };
  it('a repetição passa a contar do novo começo', () => {
    const d = put(empty, [A.startOn(t, '2027-01-01')]);
    expect(['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'].map((x) => I.itemsOn(d, x).length)).toEqual([1, 0, 1, 0]);
  });
  it('um fim antes do começo sai', () => {
    expect(A.startOn(t, '2027-02-05').rule).toEqual({ freq: 'day', every: 2, until: undefined });
    expect(A.startOn(t, '2027-01-10').rule!.until).toBe('2027-01-31');
  });
});
