import { expect, it } from 'vitest';
import * as A from './actions';
import { nextInProject } from './daily';
import type { Db, Entry, Project, Rec, Step } from './model';
import { setPhoto } from './photo';
import * as P from './projects';
import type { UsRow } from './us';

const c = A.makeCtx(new Date('2027-01-04T15:00:00'));
const put = (db: Db, recs: Rec[]): Db => new Map([...db, ...recs.map((r) => [r.id, r] as const)]);
const s = (...t: string[]): Step[] => t.map((x, i) => ({ id: `s${i}`, title: x.replace('*', ''), done: x[0] === '*' }));
const p: Project = { ...A.newProject(c, 'Aprender coreano'), stages: s('*Vogais', 'Sílabas', 'Oi') };

it('agora: a tarefa do projeto vem antes do passo da trilha', () => {
  let db = put(new Map(), [p]);
  expect(P.nowIn(db, p, c.today)).toMatchObject({ title: 'Sílabas', step: { id: 's1' } });
  db = put(db, [A.newTask(c, 'Ler 5 sílabas', { projectId: p.id })]);
  expect(nextInProject(db, p, c.today)).toBe('Ler 5 sílabas');
  expect(P.nowIn(db, { ...p, id: 'x', stages: [] }, c.today)).toBeUndefined();
});
it('tarefas por etapa: nenhuma some, e a de agora vem primeiro', () => {
  const t = (x: string, stageId?: string, date?: string) => ({ ...A.newTask(c, x, { projectId: p.id, stageId, date }) });
  const list = [t('depois', 's2'), t('antiga'), t('orfã', 'sumiu'), t('já', 's1'), t('velha', 's0')], names = (x: P.Group<{ title: string }>[]) => x.map((g) => `${g.step?.title ?? '-'}:${g.items.map((i) => i.title)}`);
  expect(names(P.byStage(p.stages, list, (x) => x.stageId))).toEqual(['Sílabas:já', '-:antiga,orfã', 'Oi:depois', 'Vogais:velha']);
  expect(names(P.byStage(p.stages.map((x) => ({ ...x, done: true })), list, (x) => x.stageId)).join().split(/[:,]/)).toEqual(expect.arrayContaining(list.map((x) => x.title)));
  const now = (...r: Rec[]) => P.nowIn(put(new Map(), [p, ...r]), p, c.today);
  expect(now(list[0])).toMatchObject({ title: 'Sílabas', step: { id: 's1' } });
  expect(now(list[0], list[1], list[3])).toMatchObject({ title: 'já', stage: 'Sílabas' });
  expect(now(t('hoje', 's2', c.today), list[3])?.title).toBe('hoje');
  const e = (id: string, stage?: string): Entry => ({ id, block: P.NEXT, title: id, stage });
  expect([P.sharedNow(p.stages, [e('a', 's2')]), P.sharedNow(p.stages, [e('a'), e('b', 's1')]), P.sharedNow([], [e('a', 'x')])].map((x) => x?.title)).toEqual(['Sílabas', 'b', 'a']);
});
it('terminar pelo timer marca o passo uma vez só', () => {
  const db = put(new Map(), [p]), out = P.finishStage(db, c, p.id, 's1');
  expect((out[0] as Project).stages[1].done).toBe(true);
  expect(P.finishStage(put(db, out), c, p.id, 's1')).toEqual([]);
  expect(P.finishStage(new Map(), c, p.id, 's1')).toEqual([]);
});
it('trilha comprida mostra um antes do atual e avisa o resto', () => {
  const long = s('*1', '*2', '*3', '4', '5', '6', '7', '8'), w = P.windowOf(long, 5);
  expect([w.list.map((x) => x.title).join(''), w.before, w.after, w.now]).toEqual(['34567', 2, 1, 1]);
  const end = P.windowOf(long.map((x) => ({ ...x, done: true })), 5);
  expect([end.list.map((x) => x.title).join(''), end.before, end.after, end.now]).toEqual(['45678', 3, 0, -1]);
  expect(P.windowOf([], 5)).toEqual({ list: [], before: 0, after: 0, now: -1 });
});
it('peças de começo: idioma ganha palavras e música; o resto não', () => {
  const learn = P.KITS[0], types = (n: string) => P.startBlocks(learn, n).map((b) => b.type);
  expect(types('Aprender coreano')).toContain('words'); expect(types('Aprender violão')).not.toContain('words');
  expect(P.firstWords('Aprender violão')).toEqual([]); expect(P.coverWord({ name: 'Coreano', status: 'open', mark: '' })).toBe('');
});
it('apagar leva as fotos do projeto e deixa as tarefas', () => {
  const e: Entry = { id: 'f', block: 'photos', title: '' }, with1 = P.putEntry(p, e), t = A.newTask(c, 'x', { projectId: p.id });
  const db = put(new Map(), [with1, t, ...setPhoto(new Map(), c, 'p-f', { data: 'data:image/png;base64,AAAA' })]);
  expect(P.dropProject(db, c, with1).map((r) => r.kind)).toEqual(['project', 'photo']);
  expect(P.dropEntry(db, c, with1, 'f').map((r) => [r.kind, !!r.deletedAt])).toEqual([['project', false], ['photo', true]]);
});
it('foco conta o dos passos e o das tarefas', () => {
  const t = A.newTask(c, 'x', { projectId: p.id }), db = put(new Map(), [p, t, ...A.logFocus(new Map(), c, 'a', 50, t.id), ...A.logFocus(new Map(), c, 'b', 25, undefined, p.id), ...A.logFocus(new Map(), c, 'c', 9)]);
  expect(P.focusIn(db, p.id)).toEqual({ minutes: 75, last: c.today }); expect(P.sayMinutes(75)).toBe('1 h 15 min');
});
it('reconhece livro, vídeo e documento pelo link', () => {
  expect(['https://x.com/a.pdf?d=1', 'https://youtu.be/a', 'https://docs.google.com/document/d/1', 'https://x.com/a', undefined].map((link) => P.docKind({ title: 'a', link }))).toEqual(['book', 'video', 'doc', 'page', 'page']);
});
it('projeto dos dois: cada coisa é um item, na ordem, e volta inteira', () => {
  const row = (id: string, data: UsRow['data'], parent?: string): UsRow => ({ id, kind: 'item', mine: false, data, parent, at: id, updatedAt: id });
  const head = row('h', P.headData({ name: 'Zine', status: 'open', tone: 2, left: 'capa' })), a = row('a', P.entryData({ block: 'next', title: 'A', pos: 2, who: 'u' }), 'h'), b = row('b', P.entryData({ block: 'next', title: 'B', pos: 1 }), 'h'), other = row('l', { list: 'Filmes', title: 'X' });
  expect(P.sharedHeads([head, a, b, other]).map(P.headOf)).toEqual([{ name: 'Zine', status: 'open', tone: 2, left: 'capa' }]);
  expect(P.sharedEntries([head, a, b, other], 'h').map(P.entryOf)).toMatchObject([{ id: 'b', title: 'B' }, { id: 'a', title: 'A', who: 'u', block: 'next' }]);
  const old = s('1', '2', '3'), d = P.stepsDiff(old, [old[1], old[0], { id: 'n', title: 'N', done: false }]);
  expect(d).toEqual({ add: [{ id: 'n', title: 'N', done: false, pos: 2 }], drop: ['s2'], edit: [{ id: 's1', f: { title: '2', pos: 0 } }, { id: 's0', f: { title: '1', pos: 1 } }] });
});
