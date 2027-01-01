import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import * as A from '../core/actions';
import { relativeDay } from '../core/dates';
import { nextItem, projectProgress } from '../core/items';
import { TONE_NAMES } from '../core/category';
import { all, get, type Head, type Project, type Step, type Task } from '../core/model';
import { GOTH_NAMES } from '../core/meter';
import * as P from '../core/projects';
import { mineKey, oursKey, useEntryPhoto, useMyNook, useOurNook, type Nook } from '../app/nook';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { usePatch, useUi } from '../app/ui';
import { useUs } from '../app/us';
import { AutoText, Button, DateInput, Empty, Field, Icon, Pick, useNarrow } from '../ui/kit';
import { PROJECT_ICONS, projectLook } from '../ui/look-project';
import { ImageButton } from '../ui/photos';
import { ByStage, KitPick, LeftOff, OurNext, Pieces, StagePick, Trail } from './Cantinho';
import { ProjectCalendar, ProjectTimeline } from './ProjetoTempo';
import { MyDoll } from '../ui/doll';
import { PageTitle, StepsEditor, TaskList } from './parts';

const STATUS: Record<Project['status'], string> = { open: 'Em andamento', paused: 'Em pausa', done: 'Concluído', archived: 'Arquivado' };
const MINUTES = 10;
const focusTo = (key: string, min: number, project?: string) => `/foco/${encodeURIComponent(key)}?min=${min}${project ? `&p=${project}` : ''}`;

/** Uma coisa pequena e um botão que já começa a contar. */
function NowBox({ title, stage, min, to, empty }: { /** A etapa da tarefa. */ stage?: string; title?: string; min?: number; to?: string; empty?: ReactNode }) {
  const go = useNavigate();
  return <div className="nowdo"><div><small>{title ? `só isso agora${stage ? ` · ${stage}` : ''}` : 'para começar'}</small>{title ? <b>{title}</b> : empty}</div>{title && to && <Button kind="main" onClick={() => go(to)}>Começar · {min} min</Button>}</div>;
}
function Box({ id, both, to, name, icon, tone, tag, steps, count, now, left }: { id: string; both?: boolean; to: string; name: string; icon?: string; tone: number; tag?: string; steps: Step[]; count?: string; now?: { title: string; min: number; to: string }; left?: string }) {
  const narrow = useNarrow();
  return <article className={`meter project m${tone}`}>
    <header><span className={`meter-icon t${tone}`}><Icon name={projectLook({ name, icon })} scale={2.3} /></span><Link className="row-main" to={to}><b>{name}</b>{(tag || left) && <small>{[tag, left && `parei em: ${left}`].filter(Boolean).join(' · ')}</small>}</Link>{count && <small>{count}</small>}</header>
    {steps.length > 0 && <Trail steps={steps} max={narrow ? 5 : 8} place={id} both={both} />}
    <NowBox title={now?.title} min={now?.min} to={now?.to} empty={<Link to={to}>{steps.length ? 'tudo feito por aqui, ver o projeto' : 'escolher a primeira tarefa'}</Link>} />
  </article>;
}
const done = (s: Step[]) => s.filter((x) => x.done).length;
function MyBox({ p }: { p: Project }) {
  const db = useDb(), { today } = useNow(), goth = useSettings().palette === 'gotico';
  const now = P.nowIn(db, p, today), n = projectProgress(db, p.id);
  return <Box id={p.id} to={`/projetos/${p.id}`} name={p.name} icon={p.icon} tone={P.projectTone(db, p, goth)} steps={p.stages} left={p.left} tag={p.deadline && `prazo ${relativeDay(p.deadline, today)}`}
    count={p.stages.length ? `${done(p.stages)} de ${p.stages.length}` : n.total ? `${n.done} de ${n.total}` : undefined}
    now={now && { title: now.title, min: Math.min(60, now.item?.task.minutes ?? MINUTES), to: now.item ? focusTo(now.item.key, Math.min(60, now.item.task.minutes ?? MINUTES), p.id) : focusTo(mineKey(p.id, now.step!.id), MINUTES) }} />;
}
function OurBox({ id }: { id: string }) {
  const n = useOurNook(id), { name } = useUs(), now = n && ourNow(n);
  return n ? <Box id={id} both to={`/us/projetos/${id}`} name={n.head.name} icon={n.head.icon} tone={n.tone} steps={n.steps} left={n.head.left} tag={`com ${name}`} count={n.steps.length ? `${done(n.steps)} de ${n.steps.length}` : undefined} now={now && { ...now, min: MINUTES, to: focusTo(oursKey(id, now.id), MINUTES) }} /> : null;
}
const ourNow = (n: Nook) => P.sharedNow(n.steps, n.entries);

/** Os projetos dos dois. Ficam no us e aparecem também na página Projetos de cada conta. */
export function Juntos() {
  const { us, items, name } = useUs(), go = useNavigate();
  const [text, set] = useState('');
  const list = P.sharedHeads(items).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), on = list.filter((r) => P.headOf(r).status === 'open'), rest = list.filter((r) => P.headOf(r).status !== 'open');
  const add = (e: FormEvent) => { e.preventDefault(); if (!text.trim()) return; const made = us.put('item', P.headData({ name: text.trim().slice(0, 120), status: 'open' })); set(''); go(`/us/projetos/${made.id}`); };
  return <div className="stack">
    {on.length > 0 && <div className="meters by-year">{on.map((r) => <OurBox key={r.id} id={r.id} />)}</div>}
    <form className="quick solo" onSubmit={add}><span aria-hidden="true">+</span><input aria-label={`Novo projeto com ${name}`} placeholder={`Novo projeto com ${name}`} enterKeyHint="done" value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <Button kind="main" type="submit">Criar</Button>}</form>
    {rest.length > 0 && <Small title="Em pausa e concluídos" list={rest.map((r) => ({ id: r.id, head: P.headOf(r), to: `/us/projetos/${r.id}`, tone: r.data.head?.tone ?? 4 }))} />}
  </div>;
}
function Small({ title, list }: { title: string; list: { id: string; head: Head; to: string; tone: number }[] }) {
  const go = useNavigate();
  return <section className="stack tight"><h2 className="part">{title}</h2><div className="area-free">{list.map((x) => <button type="button" key={x.id} className={`project m${x.tone}`} onClick={() => go(x.to)}><span className={`meter-icon t${x.tone}`}><Icon name={projectLook(x.head)} scale={2.3} /></span><span><b>{x.head.name}</b><small>{x.head.left && x.head.status === 'paused' ? `parei em: ${x.head.left}` : STATUS[x.head.status]}</small></span></button>)}</div></section>;
}
export function Projetos() {
  const db = useDb();
  const ui = useUi();
  const goth = useSettings().palette === 'gotico';
  const { state, name } = useUs();
  const list = all(db, 'project').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const small = (title: string, items: Project[]) => items.length > 0 && <Small title={title} list={items.map((p) => ({ id: p.id, head: p, to: `/projetos/${p.id}`, tone: P.projectTone(db, p, goth) }))} />;
  const open = list.filter((p) => p.status === 'open');
  return (
    <>
      <PageTitle icon="projetos" title="Projetos"><Button kind="main" className="wide-only" onClick={() => ui.capture({ to: 'project' })}>+ Projeto</Button></PageTitle>
      {!list.length && <Empty icon="projetos">Um projeto pode começar só com o nome.</Empty>}
      {open.length > 0 && <div className="meters by-year">{open.map((p) => <MyBox key={p.id} p={p} />)}</div>}
      {state === 'on' && <section className="stack tight"><h2 className="part">Com {name}</h2><Juntos /></section>}
      {small('Em pausa', list.filter((p) => p.status === 'paused'))}
      {small('Concluídos e arquivados', list.filter((p) => p.status === 'done' || p.status === 'archived'))}
    </>
  );
}
/** Capa, nome, onde parei e trilha: a parte de cima, igual para os dois tipos de projeto. */
function Top({ n, back, now }: { n: Nook; back: ReactNode; now?: ReactNode }) {
  const db = useDb(), narrow = useNarrow(), cover = n.entries.find((e) => e.block === P.COVER), src = useEntryPhoto(n, cover), word = P.coverWord(n.head);
  const [edit, setEdit] = useState(false), ideas = P.stepIdeas(n.head.kit, n.head.name), time = P.focusIn(db, n.id), { today } = useNow();
  const goth = useSettings().palette === 'gotico', step = n.steps.find((s) => !s.done);
  const says = step ? [`Estamos em: ${step.title}`, 'Dez minutinhos já contam', 'Uma coisa de cada vez'] : ['Chegamos ao fim!', 'Olha tudo o que já foi feito'];
  const { state } = useLocation(), ref = useRef<HTMLDivElement>(null), came = !!(state as { back?: boolean } | null)?.back;
  useEffect(() => { if (came) ref.current?.querySelector<HTMLInputElement>('.parei input')?.focus({ preventScroll: true }); }, [came]);
  return <div className={`nook-top m${n.tone}`} ref={ref}>
    <div className="note-bar">{back}<Button kind="text" aria-expanded={edit} onClick={() => setEdit(!edit)}>Capa e cor</Button></div>
    <div className={`note-band sticky t${n.tone}`} style={src ? { background: `url("${src}") 50% / cover` } : undefined}>{word && !src && <span aria-hidden="true">{word}</span>}</div>
    {edit && <div className="stack note-more">
      <Field label="Cor">{() => <div className="paints start tones">{(goth ? GOTH_NAMES : TONE_NAMES).map((name, t) => <button type="button" key={t} className={`m${t}`} aria-label={name} aria-pressed={n.tone === t} onClick={() => n.setHead({ tone: t })} />)}</div>}</Field>
      <Field label="Desenho">{() => <div className={`habit-icons m${n.tone}`} role="group" aria-label="Desenho">{PROJECT_ICONS.map(([id, name]) => <button type="button" key={id} aria-label={name} title={name} aria-pressed={projectLook(n.head) === id} onClick={() => n.setHead({ icon: id })}><Icon name={id} /></button>)}</div>}</Field>
      <Field label="Palavra na capa">{(x) => <AutoText id={x} maxLength={24} placeholder="Opcional" value={word} onSave={(v) => n.setHead({ mark: v.trim() })} />}</Field>
      <div className="actions"><ImageButton label={src ? 'Trocar a foto da capa' : 'Pôr uma foto na capa'} max={1500} onPick={(data) => { if (cover) n.drop(cover.id); n.add(P.COVER, { title: '' }, data); }} />{cover && <Button kind="text" onClick={() => n.drop(cover.id, 'Foto da capa tirada')}>Tirar a foto</Button>}</div>
    </div>}
    <AutoText className="nook-name" aria-label="Nome do projeto" required maxLength={120} value={n.head.name} onSave={(name) => n.setHead({ name })} />
    <LeftOff n={n} />
    {!n.head.blocks && <KitPick n={n} />}
    <section className={`meter m${n.tone}`} aria-label="Trilha">
      {n.steps.length > 0 ? <Trail steps={n.steps} max={narrow ? 5 : 8} place={n.id} both={n.shared} says={says} onToggle={n.toggleStep} />
        : <div className="stack tight"><div className="trail-wait"><MyDoll /><p className="fine">As etapas são as partes grandes, do começo ao fim. Três ou quatro já bastam. As tarefas ficam dentro delas.</p></div>{ideas.length > 0 && <><p>{ideas.join(' · ')}</p><Button className="start" onClick={() => n.setSteps(ideas.map((title) => ({ id: crypto.randomUUID(), title, done: false })))}>Usar estas etapas</Button></>}</div>}
      <details key={String(!n.steps.length && !ideas.length)} open={!n.steps.length && !ideas.length}><summary>{n.steps.length ? 'Mudar as etapas' : 'Escrever as minhas'}</summary><StepsEditor label="Etapa" steps={n.steps} onToggle={n.toggleStep} onChange={n.setSteps} /></details>
      {now}
      {time.minutes > 0 && <small>{P.sayMinutes(time.minutes)} {n.shared ? 'seus neste projeto' : 'de foco neste projeto'}{time.last ? `, a última vez ${relativeDay(time.last, today)}` : ''}</small>}
    </section>
  </div>;
}
export function ProjetoJunto() {
  const { id = '' } = useParams(), n = useOurNook(id), { us, items, name } = useUs(), go = useNavigate();
  const [sure, setSure] = useState(false);
  if (!n) return <Empty icon="projetos">Este projeto não está mais aqui. <Link to="/us/projetos">Ver projetos</Link></Empty>;
  const now = ourNow(n), status = (s: Head['status']) => n.setHead({ status: s });
  const wipe = () => { const head = items.find((i) => i.id === id); for (const r of P.sharedEntries(items, id)) us.remove(r); if (head) us.remove(head); go('/us/projetos'); };
  return <div className="nook-page">
    <Top n={n} back={<Link to="/us/projetos">‹ Projetos com {name}</Link>} now={<NowBox title={now?.title} stage={now?.stage} min={MINUTES} to={now && focusTo(oursKey(id, now.id), MINUTES)} empty={<span>escreva uma tarefa pequena logo abaixo</span>} />} />
    <Pieces n={n} next={<OurNext n={n} />} />
    <p className="fine">Você e {name} veem e mudam tudo daqui. O resto dos seus projetos continua só seu.</p>
    <div className="actions">{n.head.status === 'open' ? <><Button onClick={() => status('done')}>Concluir projeto</Button><Button onClick={() => status('paused')}>Pausar</Button></> : <Button kind="main" onClick={() => status('open')}>Retomar projeto</Button>}{!sure && <Button kind="text" onClick={() => setSure(true)}>Apagar</Button>}</div>
    {sure && <div className="note stack tight"><p>Apaga para as duas contas, com tudo o que está dentro.</p><div className="actions"><Button onClick={wipe}>Apagar para os dois</Button><Button kind="text" onClick={() => setSure(false)}>Voltar</Button></div></div>}
  </div>;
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
  const p = get(db, 'project', id), n = useMyNook(p, useSettings().palette === 'gotico');
  if (!p || !n) return <Empty icon="projetos">Este projeto não existe mais. <Link to="/projetos">Ver projetos</Link></Empty>;
  const save = (f: Partial<Project>) => patch('project', id, f);
  const tasks = all(db, 'task').filter((t) => t.projectId === id && t.status !== 'archived' && t.status !== 'cancelled');
  const items = tasks.map((t) => nextItem(db, t, today) ?? { key: t.id, task: t, day: t.date, done: false }).sort((a, b) => Number(a.done) - Number(b.done));
  const goals = all(db, 'goal').filter((g) => g.status === 'open' || g.id === p.goalId);
  const now = p.status === 'open' || p.status === 'paused' ? P.nowIn(db, p, today) : undefined, min = Math.min(60, now?.item?.task.minutes ?? MINUTES);
  const setStatus = (s: Project['status']) => store.run((d, c) => A.setProjectStatus(d, c, get(d, 'project', id)!, s), s === 'done' ? 'Projeto concluído' : STATUS[s]);
  const col = (title: string, status: Task['status'], prev?: 'open' | 'doing', next?: 'doing' | 'done') => (
    <div className="col"><h3>{title}</h3>{items.filter((i) => (i.done ? 'done' : i.task.status) === status).map((i) => <div key={i.key} className="col-card"><button type="button" className="row-main" onClick={() => ui.task(i.key)}><b>{i.task.title}</b></button>
      <div className="col-move">{prev && <Button aria-label={`Voltar ${i.task.title}`} onClick={() => store.run((d, c) => (i.done ? [...A.reopenTask(d, c, i)].map((r) => (r.id === i.task.id && r.kind === 'task' ? { ...r, status: prev } : r)) : A.setTaskStatus(i.task, prev)))}>←</Button>}{next && <Button aria-label={`Avançar ${i.task.title}`} onClick={() => store.run((d, c) => (next === 'done' ? A.completeTask(d, c, i) : A.setTaskStatus(i.task, next)), next === 'done' ? 'Feito!' : undefined)}>→</Button>}</div></div>)}</div>);
  const add = (title: string, stageId?: string) => { store.run((_, c) => [A.newTask(c, title, { projectId: id, stageId, area: p.area })]); };
  const dated = (stageId?: string) => <Button kind="text" className="mini start" onClick={() => ui.capture({ to: 'task', projectId: id, stageId, area: p.area })}>+ com dia e hora</Button>;
  const next = <section className={`meter piece m2 ${view === 'list' ? 'wide' : 'all'}`}><header><span className="piece-icon t2"><Icon name="tarefas" scale={1.9} /></span><h2>Tarefas</h2></header>
    {(tasks.length > 2 || view !== 'list') && <Pick label="Ver como" value={view} options={[['list', 'Lista'], ['board', 'Quadro'], ['month', 'Calendário'], ['time', 'Cronograma']]} onPick={(v) => setView(v ?? 'list')} />}
    {view === 'list' ? <ByStage n={n} items={items} stageOf={(i) => i.task.stageId} isDone={(i) => i.done} onAdd={add} dated={dated}
      list={(list, loose) => <TaskList items={list} showDay end={loose ? (i) => !i.done && <StagePick n={n} title={i.task.title} onPick={(stageId) => patch('task', i.task.id, { stageId })} /> : undefined} />} /> : view === 'month' ? <ProjectCalendar items={items} deadline={p.deadline} /> : view === 'time' ? <ProjectTimeline items={items} deadline={p.deadline} /> : <div className="board">{col('A fazer', 'open', undefined, 'doing')}{col('Fazendo', 'doing', 'open', 'done')}{col('Feito', 'done', 'doing')}</div>}</section>;
  return (
    <div className="nook-page">
      <Top n={n} back={<Link to="/projetos">‹ Projetos</Link>} now={<NowBox title={now?.title} stage={now?.stage} min={min} to={now && (now.item ? focusTo(now.item.key, min, id) : focusTo(mineKey(id, now.step!.id), min))} empty={<span>escreva uma tarefa pequena logo abaixo</span>} />} />
      <Pieces n={n} next={next} />
      <details className="card"><summary>Mais opções</summary><div className="stack">
        <Field label="Descrição">{(x) => <AutoText id={x} multiline value={p.description ?? ''} onSave={(v) => save({ description: v || undefined })} />}</Field>
        <Field label="Prazo">{(x) => <DateInput id={x} value={p.deadline ?? ''} onPick={(d) => save({ deadline: d || undefined })} />}</Field>
        {goals.length > 0 && <Field label="Meta">{(x) => <select id={x} value={p.goalId ?? ''} onChange={(e) => save({ goalId: e.target.value || undefined })}><option value="">Nenhuma</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>}</Field>}
        <Field label="Área">{() => <Pick label="Área" clearable value={p.area} options={areas.map((a) => [a, a] as const)} onPick={(area) => save({ area })} />}</Field>
      </div></details>
      <div className="actions">
        {p.status === 'open' ? <><Button onClick={() => setStatus('done')}>Concluir projeto</Button><Button onClick={() => setStatus('paused')}>Pausar</Button></> : <Button kind="main" onClick={() => setStatus('open')}>Retomar projeto</Button>}
        {p.status !== 'archived' && <Button kind="text" onClick={() => setStatus('archived')}>Arquivar</Button>}
        <Button kind="text" onClick={() => { store.run((d, c) => P.dropProject(d, c, p), 'Projeto apagado. As tarefas continuam.'); go('/projetos'); }}>Apagar</Button>
      </div>
    </div>
  );
}
