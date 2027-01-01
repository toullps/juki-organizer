import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as A from '../core/actions';
import { relativeDay } from '../core/dates';
import { nextItem, projectProgress } from '../core/items';
import { nextInProject } from '../core/daily';
import { all, get, type Project, type Task } from '../core/model';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { usePatch, useUi } from '../app/ui';
import { AutoText, Button, Card, DateInput, Empty, Field, Pick } from '../ui/kit';
import { ProjectCalendar, ProjectTimeline } from './ProjetoTempo';
import { PageTitle, StepsEditor, TaskList } from './parts';

const Bar = ({ done, total }: { done: number; total: number }) => (total ? <div className="bar" role="img" aria-label={`${done} de ${total} partes feitas`}><i style={{ width: `${(done / total) * 100}%` }} /></div> : null);
const STATUS: Record<Project['status'], string> = { open: 'Em andamento', paused: 'Em pausa', done: 'Concluído', archived: 'Arquivado' };

export function Projetos() {
  const db = useDb();
  const ui = useUi();
  const { today } = useNow();
  const list = all(db, 'project').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const block = (title: string, items: Project[]) => items.length > 0 && (
    <Card title={title} key={title}><ul className="rows">{items.map((p) => { const n = projectProgress(db, p.id); return (
      <li key={p.id} className="row"><Link className="row-main" to={`/projetos/${p.id}`}><b>{p.name}</b><small>{[n.total ? `${n.done} de ${n.total} partes` : 'sem partes ainda', p.deadline && `prazo ${relativeDay(p.deadline, today)}`].filter(Boolean).join(' · ')}</small>{p.left && p.status !== 'done' && p.status !== 'archived' && <small>parei em: {p.left}</small>}<Bar {...n} /></Link></li>); })}</ul></Card>);
  return (
    <>
      <PageTitle icon="projetos" title="Projetos"><Button kind="main" className="wide-only" onClick={() => ui.capture({ to: 'project' })}>+ Projeto</Button></PageTitle>
      {!list.length && <Empty icon="projetos">Um projeto pode começar só com o nome.</Empty>}
      {block('Em andamento', list.filter((p) => p.status === 'open'))}
      {block('Em pausa', list.filter((p) => p.status === 'paused'))}
      {block('Concluídos e arquivados', list.filter((p) => p.status === 'done' || p.status === 'archived'))}
    </>
  );
}
export function Projeto() {
  const { id = '' } = useParams();
  const db = useDb();
  const store = useStore();
  const patch = usePatch();
  const ui = useUi();
  const go = useNavigate();
  const { areas } = useSettings();
  const { today } = useNow();
  const [view, setView] = useState<'list' | 'board' | 'month' | 'time'>('list');
  const p = get(db, 'project', id);
  if (!p) return <Empty icon="projetos">Este projeto não existe mais. <Link to="/projetos">Ver projetos</Link></Empty>;
  const save = (f: Partial<Project>) => patch('project', id, f);
  const tasks = all(db, 'task').filter((t) => t.projectId === id && t.status !== 'archived' && t.status !== 'cancelled');
  const items = tasks.map((t) => nextItem(db, t, today) ?? { key: t.id, task: t, day: t.date, done: false }).sort((a, b) => Number(a.done) - Number(b.done));
  const n = projectProgress(db, id);
  const goals = all(db, 'goal').filter((g) => g.status === 'open' || g.id === p.goalId);
  const notes = all(db, 'note').filter((x) => x.projectId === id);
  const next = p.status === 'open' || p.status === 'paused' ? nextInProject(db, p, today) : undefined;
  const setStatus = (s: Project['status']) => store.run((d, c) => A.setProjectStatus(d, c, get(d, 'project', id)!, s), s === 'done' ? 'Projeto concluído' : STATUS[s]);
  const col = (title: string, status: Task['status'], prev?: 'open' | 'doing', next?: 'doing' | 'done') => (
    <div className="col"><h3>{title}</h3>{items.filter((i) => (i.done ? 'done' : i.task.status) === status).map((i) => <div key={i.key} className="col-card"><button type="button" className="row-main" onClick={() => ui.task(i.key)}><b>{i.task.title}</b></button>
      <div className="col-move">{prev && <Button aria-label={`Voltar ${i.task.title}`} onClick={() => store.run((d, c) => (i.done ? [...A.reopenTask(d, c, i)].map((r) => (r.id === i.task.id && r.kind === 'task' ? { ...r, status: prev } : r)) : A.setTaskStatus(i.task, prev)))}>←</Button>}{next && <Button aria-label={`Avançar ${i.task.title}`} onClick={() => store.run((d, c) => (next === 'done' ? A.completeTask(d, c, i) : A.setTaskStatus(i.task, next)), next === 'done' ? 'Feito!' : undefined)}>→</Button>}</div></div>)}</div>);
  return (
    <>
      <p><Link to="/projetos">‹ Projetos</Link></p>
      <AutoText className="big title" aria-label="Nome do projeto" required value={p.name} onSave={(name) => save({ name })} />
      {n.total > 0 && <div className="progress"><Bar {...n} /><small>{n.done} de {n.total} partes feitas</small></div>}
      <div className="left-off"><Field label="Onde parei" hint={[p.left && p.leftOn && `anotado ${relativeDay(p.leftOn, today)}`, next && `a seguir: ${next}`].filter(Boolean).join(' · ') || undefined}>{(x) => <AutoText id={x} maxLength={200} placeholder="Uma linha para quando eu voltar" value={p.left ?? ''} onSave={(v) => save({ left: v.trim() || undefined, leftOn: v.trim() ? today : undefined })} />}</Field></div>
      <div className="columns">
        <Card title="Etapas"><StepsEditor label="Etapa" steps={p.stages} onToggle={(s) => store.run((d, c) => A.toggleStage(d, c, get(d, 'project', id)!, s), 'Etapa atualizada')} onChange={(stages) => save({ stages })} /></Card>
        <Card title="Tarefas" action={tasks.length > 0 && <Pick label="Ver como" value={view} options={[['list', 'Lista'], ['board', 'Quadro'], ['month', 'Calendário'], ['time', 'Cronograma']]} onPick={(v) => setView(v ?? 'list')} />} className={view !== 'list' ? 'wide' : ''}>
          {view === 'list' ? <TaskList items={items} showDay /> : view === 'month' ? <ProjectCalendar items={items} deadline={p.deadline} /> : view === 'time' ? <ProjectTimeline items={items} deadline={p.deadline} /> : <div className="board">{col('A fazer', 'open', undefined, 'doing')}{col('Fazendo', 'doing', 'open', 'done')}{col('Feito', 'done', 'doing')}</div>}
          <Button onClick={() => ui.capture({ to: 'task', projectId: id, area: p.area })}>+ Tarefa</Button>
        </Card>
        <Card title="Anotações">{notes.map((x) => <AutoText key={x.id} multiline aria-label="Anotação do projeto" value={x.text} onSave={(text) => patch('note', x.id, { text })} />)}<Button onClick={() => store.run((_, c) => [{ ...A.newNote(c, ''), projectId: id }])}>+ Anotação</Button></Card>
      </div>
      <details className="card"><summary>Mais opções</summary><div className="stack">
        <Field label="Descrição">{(x) => <AutoText id={x} multiline value={p.description ?? ''} onSave={(v) => save({ description: v || undefined })} />}</Field>
        <Field label="Prazo">{(x) => <DateInput id={x} value={p.deadline ?? ''} onPick={(d) => save({ deadline: d || undefined })} />}</Field>
        {goals.length > 0 && <Field label="Meta">{(x) => <select id={x} value={p.goalId ?? ''} onChange={(e) => save({ goalId: e.target.value || undefined })}><option value="">Nenhuma</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>}</Field>}
        <Field label="Área">{() => <Pick label="Área" clearable value={p.area} options={areas.map((a) => [a, a] as const)} onPick={(area) => save({ area })} />}</Field>
      </div></details>
      <div className="actions">
        {p.status === 'open' ? <><Button kind="main" onClick={() => setStatus('done')}>Concluir projeto</Button><Button onClick={() => setStatus('paused')}>Pausar</Button></> : <Button kind="main" onClick={() => setStatus('open')}>Retomar projeto</Button>}
        {p.status !== 'archived' && <Button kind="text" onClick={() => setStatus('archived')}>Arquivar</Button>}
        <Button kind="text" onClick={() => { store.run((_, c) => A.remove(c, p), 'Projeto apagado. As tarefas continuam.'); go('/projetos'); }}>Apagar</Button>
      </div>
    </>
  );
}
