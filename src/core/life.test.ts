import { describe, expect, it } from 'vitest';
import * as A from './actions';
import * as G from './goals';
import * as L from './library';
import * as P from './progress';
import { buyWish } from './money';
import { balance } from './ledger';
import { itemByKey } from './items';
import { all, get, settingsOf, type Db, type Goal, type Media, type Rec, type Wish } from './model';
import { undoChange } from './undo';

let n = 0;
const at = (day: string) => A.makeCtx(new Date(`${day}T15:00:00`), () => `l${++n}`);
const put = (db: Db, recs: Rec[]): Db => { const m = new Map(db); for (const r of recs) m.set(r.id, r); return m; };
const empty: Db = new Map();
const T = '2027-01-04';
const c = at(T);
const media = (db: Db, id: string) => get(db, 'media', id)!;

describe('biblioteca', () => {
  it('avançar começa o item e registra só a diferença', () => {
    const m = L.newMedia(c, 'book', 'Livro', { total: 200 });
    let db = put(empty, [m]);
    db = put(db, L.setAt(db, c, m, 30));
    expect(media(db, m.id)).toMatchObject({ at: 30, status: 'doing', startedOn: T });
    db = put(db, L.setAt(db, c, media(db, m.id), 20));
    expect(all(db, 'mediaLog').map((l) => l.amount)).toEqual([30, -10]);
    expect(L.setAt(db, c, media(db, m.id), 20)).toEqual([]);
    db = put(db, L.setAt(db, c, media(db, m.id), 999));
    expect(media(db, m.id)).toMatchObject({ at: 200, status: 'doing' });
    expect(G.countSource(db, 'pages', T, T)).toBe(200);
  });
  it('terminar conta uma vez, reler soma e engano desconta', () => {
    const m = L.newMedia(c, 'book', 'Livro', { total: 100, at: 90, status: 'doing' });
    let db = put(empty, [m]);
    db = put(db, L.finish(db, c, m));
    expect(G.countSource(db, 'book', T, T)).toBe(1);
    expect(G.countSource(db, 'pages', T, T)).toBe(10);
    expect(balance(db)).toEqual({ xp: 0, points: 0 });
    db = put(db, L.setStatus(db, c, media(db, m.id), 'again'));
    expect(media(db, m.id)).toMatchObject({ at: 0, finishes: [T] });
    db = put(db, L.finish(db, c, media(db, m.id)));
    expect(media(db, m.id).finishes).toHaveLength(2);
    db = put(db, L.setStatus(db, c, media(db, m.id), 'doing'));
    expect(media(db, m.id).finishes).toHaveLength(1);
  });
  it('pontos por terminar só existem se forem ligados, e voltam no engano', () => {
    let db = put(empty, A.saveSettings(empty, c, { rewards: { ...settingsOf(empty).rewards, hobby: 40 } }));
    const m = L.newMedia(c, 'game', 'Jogo');
    db = put(db, [m]);
    db = put(db, L.finish(db, c, m));
    expect(balance(db).xp).toBe(40);
    db = put(db, L.setStatus(db, c, media(db, m.id), 'paused'));
    expect(balance(db)).toEqual({ xp: 0, points: 0 });
  });
  it('calendário: só o que foi mesmo visto, sem toque corrigido nem o que voltou para "quero"', () => {
    const m = L.newMedia(c, 'show', 'Série', { total: 10 });
    const days = (db: Db) => [...L.playedDays(db, all(db, 'media')).keys()];
    let db = put(empty, [m]);
    db = put(db, L.setAt(db, c, m, 1));
    expect(days(db)).toEqual([T]);
    expect(days(put(db, L.setAt(db, c, media(db, m.id), 0)))).toEqual([]);
    expect(days(put(db, L.setStatus(db, c, media(db, m.id), 'want')))).toEqual([]);
    db = put(db, L.finish(db, c, media(db, m.id)));
    expect(days(db)).toEqual([T]);
    expect(days(put(db, L.setStatus(db, c, media(db, m.id), 'want')))).toEqual([]);
  });
  it('progresso por episódios ou temporadas', () => {
    expect(L.progress(L.newMedia(c, 'show', 'a', { at: 3, total: 12 }))).toBe(0.25);
    expect(L.progress(L.newMedia(c, 'show', 'a', { season: 3, seasons: 4 }))).toBe(0.5);
    expect(L.progress(L.newMedia(c, 'show', 'a'))).toBeUndefined();
  });
  it('escolha respeita filtros e o sorteio não repete antes de passar por todos', () => {
    const list = [L.newMedia(c, 'game', 'curto', { minutes: 15, energy: 1 }), L.newMedia(c, 'game', 'longo', { minutes: 120 }), L.newMedia(c, 'game', 'sem dado'), L.newMedia(c, 'book', 'livro', { status: 'doing', startedOn: T }), L.newMedia(c, 'game', 'futuro', { status: 'waiting', release: '2027-05-01' }), L.newMedia(c, 'game', 'fim', { status: 'done' })];
    const db = put(empty, list);
    const names = (o: L.Choice, day = T) => L.eligible(db, o, day).map((m) => m.title);
    expect(names({ mood: 'play', minutes: 30 })).toEqual(['curto', 'sem dado']);
    expect(names({ mood: 'any', pick: 'started' })).toEqual(['livro']);
    expect(names({ mood: 'play' }, '2027-06-01')).toContain('futuro');
    const pool = L.eligible(db, { mood: 'play' }, T);
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) seen.push(L.draw(pool, seen)!.id);
    expect(new Set(seen).size).toBe(3);
    expect(L.draw([], [])).toBeUndefined();
  });
  it('wishlist e biblioteca são o mesmo item', () => {
    const m = L.newMedia(c, 'game', 'Jogo');
    const w = L.toWish(c, m);
    let db = put(empty, [m, w]);
    expect(L.twin(db, m, { title: 'Novo nome' })[0]).toMatchObject({ kind: 'wish', title: 'Novo nome' });
    expect(L.twin(db, w, { title: 'Outro' })[0]).toMatchObject({ kind: 'media', title: 'Outro' });
    db = put(db, buyWish(db, c, w));
    expect(media(db, m.id).owned).toBe(true);
    expect(get(db, 'wish', w.id)?.status).toBe('got');
    const alone = A.newWish(c, 'Livro novo') as Wish;
    const [made, linked] = L.toMedia(c, alone, 'book', true) as [Media, Wish];
    expect([made.owned, linked.mediaId]).toEqual([true, made.id]);
  });
});
describe('metas', () => {
  const goal = (f: Partial<Goal>) => ({ ...G.newGoal(c, 'Meta'), ...f });
  it('por etapas junta etapas, tarefas e projetos ligados', () => {
    const g = goal({ type: 'steps', stages: [A.step(c, 'um'), A.step(c, 'dois')] });
    const t = A.newTask(c, 'tarefa', { goalId: g.id });
    let db = put(empty, [g, t, { ...A.newProject(c, 'p'), goalId: g.id }]);
    expect(G.goalProgress(db, g, T)).toMatchObject({ now: 0, total: 4 });
    db = put(db, A.completeTask(db, c, itemByKey(db, t.id)!));
    db = put(db, G.toggleGoalStage(db, c, g, g.stages[0].id));
    expect(G.goalProgress(db, get(db, 'goal', g.id)!, T)).toMatchObject({ now: 2, total: 4 });
    expect(balance(db).xp).toBe(25);
    db = put(db, G.toggleGoalStage(db, c, get(db, 'goal', g.id)!, g.stages[0].id));
    expect(balance(db).xp).toBe(10);
  });
  it('quantidade à mão, de leitura, e frequência de hábito', () => {
    const g = goal({ type: 'number', target: 10 });
    let db = put(empty, [g, G.logGoal(c, g.id, { type: 'amount', value: 3 }), G.logGoal(c, g.id, { type: 'amount', value: -1 }), G.logGoal(c, g.id, { type: 'feel', value: 5 })]);
    expect(G.goalProgress(db, g, T)?.now).toBe(2);
    const h = A.newHabit(db, c, 'Ler', { start: '2027-01-01' });
    db = put(db, [h]);
    db = put(db, A.setHabit(db, c, h, '2027-01-02', 'minimum'));
    db = put(db, A.setHabit(db, c, h, '2027-01-03', 'rest'));
    expect(G.goalProgress(db, goal({ type: 'habit', refId: h.id, from: '2027-01-01' }), T)?.now).toBe(1);
    expect(G.goalProgress(db, goal({ type: 'done' }), T)).toBeUndefined();
  });
  it('alcançar pontua uma vez; retomar devolve; soltar não tira nada do histórico', () => {
    const g = goal({});
    let db = put(empty, [g]);
    const now = () => get(db, 'goal', g.id)!;
    db = put(db, G.setGoalStatus(db, c, g, 'done'));
    expect(G.setGoalStatus(db, c, now(), 'done')).toEqual([]);
    expect(balance(db).xp).toBe(200);
    db = put(db, G.setGoalStatus(db, c, now(), 'open'));
    expect(balance(db)).toEqual({ xp: 0, points: 0 });
    db = put(db, G.setGoalStatus(db, c, now(), 'dropped'));
    expect(G.goalLogs(db, g.id)).toHaveLength(3);
    expect(P.badges(db).find((b) => b.name === 'Mudei de ideia')?.on).toBe(T);
    expect(P.badges(db).find((b) => b.name === 'Cheguei lá')?.on).toBeUndefined();
  });
  it('desfazer uma meta alcançada devolve tudo', () => {
    const g = goal({});
    const db = put(empty, [g]);
    const change = G.setGoalStatus(db, c, g, 'done');
    const after = put(db, change);
    const back = put(after, undoChange(db, after, c, change));
    expect(get(back, 'goal', g.id)?.status).toBe('open');
    expect(balance(back)).toEqual({ xp: 0, points: 0 });
  });
});
describe('evolução e revisões', () => {
  it('níveis', () => {
    expect(P.levelOf(0)).toMatchObject({ n: 1, left: 150 });
    expect(P.levelOf(150).n).toBe(2);
    expect(P.levelOf(99999)).toMatchObject({ n: 10, part: 1, left: 0 });
  });
  it('voltar depois de uma pausa é conquista', () => {
    let db: Db = empty;
    for (const d of ['2027-01-04', '2027-01-05', '2027-01-12']) { const x = at(d); const t = A.newTask(x, d); db = put(db, [t]); db = put(db, A.completeTask(db, x, itemByKey(db, t.id)!)); }
    expect(P.badges(db).find((b) => b.name === 'Voltei')?.on).toBe('2027-01-12');
    const s = P.summary(db, '2027-01-03', '2027-01-09');
    expect([s.tasks.length, s.days, s.xp, s.points]).toEqual([2, 2, 20, 20]);
  });
  it('períodos', () => {
    expect(P.periodOf('week', T)).toMatchObject({ start: '2027-01-03', end: '2027-01-09' });
    expect(P.periodOf('quarter', '2027-05-20')).toMatchObject({ start: '2027-04-01', end: '2027-06-30' });
    expect(P.stepPeriod('quarter', '2027-01-31', -1)).toBe('2026-10-01');
    expect(P.stepPeriod('month', '2027-01-31', 1)).toBe('2027-02-01');
  });
  it('guardar a revisão pontua uma vez por período', () => {
    let db = put(empty, P.saveReview(empty, c, 'week', '2027-01-03', { text: 'ok' }));
    expect(balance(db).xp).toBe(0);
    db = put(db, P.saveReview(db, c, 'week', '2027-01-03', { done: true }));
    db = put(db, P.saveReview(db, c, 'week', '2027-01-03', { done: true }));
    expect(balance(db).xp).toBe(15);
    expect(get(db, 'review', P.reviewId('week', '2027-01-03'))?.text).toBe('ok');
  });
  it('ajustes antigos ganham os valores novos sem perder os escolhidos', () => {
    const old = { ...A.saveSettings(empty, c, {})[0], rewards: { habit: 7 } } as unknown as Rec;
    expect(settingsOf(put(empty, [old])).rewards).toMatchObject({ habit: 7, goal: 200 });
  });
});
