import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as A from '../core/actions';
import { addDays, MONTHS, relativeDay, shortDay, weekStart, type Day } from '../core/dates';
import { goalEnd, pace } from '../core/extras';
import * as G from '../core/goals';
import { habits, nextItem } from '../core/items';
import { all, get, type Goal, type GoalSource } from '../core/model';
import { brl } from '../core/money';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { useUs } from '../app/us';
import { walkOf } from '../core/us';
import { goalTone, goalWalk, IDEAS, oneWalk } from '../core/walk';
import { AutoText, Button, Card, DateInput, Empty, Field, Icon, Pick, Toggle, type IconName } from '../ui/kit';
import { areaLook } from '../ui/look-area';
import { Caminho } from './Caminho';
import { Bar, MoneyInput } from './moneyparts';
import { NumberInput, PageTitle, StepsEditor, TaskList, useTaskActions } from './parts';
import { usePatchUs } from './Us';
import { Mandar } from './Mandar';

const num = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
export function progressText(p: G.Progress | undefined): string {
  if (!p) return '';
  const f = (n: number) => (p.money ? brl(n) : num(n));
  return p.total ? `${f(p.now)} de ${f(p.total)}${p.money ? '' : ` ${p.unit ?? ''}`}`.trim() : p.now ? `${f(p.now)}${p.money ? '' : ` ${p.unit ?? ''}`}`.trim() : '';
}
export function GoalRow({ g }: { g: Goal }) {
  const db = useDb();
  const { today } = useNow();
  const p = G.goalProgress(db, g, today);
  const next = g.status === 'open' ? G.nextAction(db, g) : undefined;
  return <li className="row"><Link className="row-main" to={`/metas/${g.id}`}><b>{g.name}</b><small>{[progressText(p), pace(db, g, today), next && `a seguir: ${next.title}`].filter(Boolean).join(' · ') || (g.status === 'open' ? 'sem próxima ação ainda' : '')}</small>{!!p?.total && <Bar value={p.now} total={p.total} label={progressText(p)} />}</Link></li>;
}
const TYPE_ICON: Record<Goal['type'], IconName> = { done: 'meta', steps: 'projetos', number: 'meta', habit: 'habitos', money: 'moeda', feel: 'desejo' };
const SOURCE_ICON: Partial<Record<GoalSource, IconName>> = { book: 'livro', pages: 'livro', chapters: 'livro', sessions: 'livro', fic: 'pena', game: 'jogo', show: 'tela', focus: 'timer' };
const goalIcon = (g: Goal): IconName => (g.type === 'number' && g.source ? SOURCE_ICON[g.source] : undefined) ?? (g.area ? areaLook(g.area) : TYPE_ICON[g.type]);

export function Metas() {
  const db = useDb();
  const store = useStore();
  const go = useNavigate();
  const { today } = useNow();
  const [text, set] = useState('');
  const [view, setView] = useState<'year' | 'month' | 'week'>('year');
  const list = all(db, 'goal').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const open = list.filter((g) => g.status === 'open'), won = list.filter((g) => g.status === 'done'), rest = list.filter((g) => g.status === 'paused' || g.status === 'dropped');
  const add = (e: FormEvent) => { e.preventDefault(); if (!text.trim()) return; store.run((_, c) => [G.newGoal(c, text)], 'Meta criada'); set(''); };
  const start = (name: string, preset: Partial<Goal>) => { let id = ''; store.run((_, c) => { const g = { ...G.newGoal(c, name), ...preset }; id = g.id; return [g]; }, 'Meta criada'); if (id) go(`/metas/${id}`); };
  const quarter = (q: number) => open.filter((g) => (g.quarter ?? (g.deadline ? G.quarterOf(g.deadline) : 0)) === q);
  const groups: [string, Goal[]][] = [['O ano todo', quarter(0)], ...[1, 2, 3, 4].map((q): [string, Goal[]] => [`${MONTHS[q * 3 - 3]} a ${MONTHS[q * 3 - 1]}`, quarter(q)])].filter((x): x is [string, Goal[]] => x[1].length > 0);
  const [from, to]: [Day, Day] = view === 'month' ? G.monthEnds(today.slice(0, 7)) : [weekStart(today), addDays(weekStart(today), 6)];
  const ideas = <div className="goal-ideas" role="group" aria-label="Ideias de metas">{IDEAS.filter(([name]) => !list.some((g) => g.name === name)).map(([name, preset]) => <button type="button" key={name} onClick={() => start(name, preset)}><Icon name={goalIcon({ type: 'done', ...preset } as Goal)} />{name}</button>)}</div>;
  return (
    <>
      <PageTitle icon="meta" title="Metas">{list.length > 0 && <Pick label="Ver metas por" value={view} options={[['year', 'Ano'], ['month', 'Mês'], ['week', 'Semana']]} onPick={(v) => setView(v ?? 'year')} />}</PageTitle>
      <Trilha />
      <form className="quick solo" onSubmit={add}><span aria-hidden="true">+</span><input aria-label="Nova meta" placeholder={`Uma coisa que você quer para ${today.slice(0, 4)}`} enterKeyHint="done" value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <Button kind="main" type="submit">Pôr</Button>}</form>
      {!list.length && <div className="stack tight"><p className="fine">Uma meta começa só com o nome. Se quiser, comece por uma destas:</p>{ideas}</div>}
      {view === 'year' ? <>
        {groups.map(([title, items]) => <section key={title} className="goal-group">{(groups.length > 1 || title !== 'O ano todo') && <h2>{title}</h2>}<div className="meters">{items.map((g) => <GoalCard key={g.id} g={g} />)}</div></section>)}
        {won.length > 0 && <section className="goal-group"><h2>Alcançadas</h2><div className="goal-won">{won.map((g) => <Link key={g.id} to={`/metas/${g.id}`} className={`m${goalTone(db, g)}`}><Icon name={goalIcon(g)} /><b>{g.name}</b></Link>)}</div></section>}
        {rest.length > 0 && <details className="card"><summary>Em pausa e deixadas ({rest.length})</summary><ul className="rows">{rest.map((g) => <li key={g.id} className="row"><Link className="row-main" to={`/metas/${g.id}`}><b>{g.name}</b><small>{STATUS[g.status]}</small></Link></li>)}</ul></details>}
        {list.length > 0 && <details><summary>Ideias de metas</summary>{ideas}</details>}
      </> : <Plan goals={open} from={from} to={to} />}
    </>
  );
}
/** O caminho do ano, com o bonequinho de quem está vendo e, se a outra pessoa quis mostrar, o dela. */
function Trilha() {
  const db = useDb();
  const s = useSettings();
  const { today } = useNow();
  const { state, items, name, us } = useUs();
  const patch = usePatchUs();
  const walk = goalWalk(db, today), n = walk.stops.length, near = walk.stops[walk.done];
  const next = near && G.nextAction(db, get(db, 'goal', near.id)!);
  const theirs = state === 'on' ? walkOf(items) : undefined;
  const says = !n ? ['Oi! Põe uma meta e a gente começa a andar'] : [
    walk.done === n ? 'Chegamos! Quer pôr mais uma?' : walk.done ? `Já passamos por ${walk.done === 1 ? 'uma bandeirinha' : `${walk.done} bandeirinhas`}` : 'Cada meta alcançada me leva até uma bandeirinha',
    ...(next ? [`A seguir: ${next.title}`] : []), ...(near && near.part >= 0.5 ? [`"${near.label}" está pertinho`] : []), 'Sem pressa, a gente chega',
  ];
  return <section className="goal-path">
    <Caminho walk={walk} name="metas" says={says} to={(id) => `/metas/${id}`} friend={theirs && { at: theirs.data.steps ?? 0, total: theirs.data.target ?? 0, name }} />
    {n > 0 && <p className="fine"><b>{walk.done} de {n}</b> {n === 1 ? 'meta alcançada' : 'metas alcançadas'}</p>}
    {state === 'on' && <Toggle label={`Caminhar junto com ${name}`} hint={`${name} vê só onde você está no caminho, nunca quais são as metas${s.us?.walk && !theirs ? `. ${name} ainda não ligou` : ''}`} on={!!s.us?.walk} onChange={(on) => { patch({ walk: on }); void us.sync(); }} />}
  </section>;
}
/** Uma meta: o que vem a seguir e como avançar, sem precisar abrir. */
function GoalCard({ g }: { g: Goal }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const act = useTaskActions();
  const { today } = useNow();
  const p = G.goalProgress(db, g, today), full = !!p?.total && p.now >= p.total, next = G.nextAction(db, g);
  const stage = next && !next.task ? g.stages.find((x) => !x.done) : undefined, item = next?.task && nextItem(db, next.task, today);
  const direct = g.type === 'done' || g.type === 'feel' || full;
  const sub = [g.area, g.deadline && `prazo ${relativeDay(g.deadline, today)}`, pace(db, g, today)].filter(Boolean).join(' · ');
  const tick = () => { if (item) act.toggle(item); else if (stage) store.run((d, c) => G.toggleGoalStage(d, c, get(d, 'goal', g.id)!, stage.id), 'Etapa feita'); };
  return <section className={`meter goal area m${goalTone(db, g)}`}>
    <header><span className={`meter-icon t${goalTone(db, g)}`}><Icon name={goalIcon(g)} scale={2.3} /></span><Link className="row-main" to={`/metas/${g.id}`}><b>{g.name}</b>{sub && <small>{sub}</small>}</Link>
      {direct && <button type="button" className="meter-check" aria-label={`Alcancei: ${g.name}`} title="Alcancei" onClick={() => store.run((d, c) => G.setGoalStatus(d, c, get(d, 'goal', g.id)!, 'done'), 'Meta alcançada!')}><span aria-hidden="true"><Icon name="meta" /></span></button>}</header>
    {full ? <p className="fine">Você chegou no que combinou. Toque na bandeirinha para marcar.</p> : next ? <ul><li><button type="button" className="area-check" aria-label={`Concluir ${next.title}`} onClick={tick}><span aria-hidden="true" /></button><span className="row-main"><b>{next.title}</b><small>a seguir{item?.day ? `, ${relativeDay(item.day, today)}` : ''}</small></span></li></ul>
      : g.type !== 'number' && g.type !== 'habit' && g.type !== 'money' && <button type="button" className="goal-first" onClick={() => ui.capture({ to: 'task', goalId: g.id, area: g.area })}><Icon name="soma" />primeiro passo</button>}
    {p && <footer>{!!p.total && <Bar value={p.now} total={p.total} label={progressText(p)} />}<small>{progressText(p) || (p.total ? '' : <Link to={`/metas/${g.id}`}>escolher como medir</Link>)}</small>
      {g.type === 'number' && (g.source ?? 'manual') === 'manual' && <Button className="mini meter-do" aria-label={`Somar 1 em ${g.name}`} onClick={() => store.run((_, c) => [G.logGoal(c, g.id, { type: 'amount', value: 1 })], 'Anotado')}>+1</Button>}</footer>}
  </section>;
}
const STATUS: Record<Goal['status'], string> = { open: 'Em andamento', paused: 'Em pausa', done: 'Alcançada', dropped: 'Deixada para trás, por escolha' };
/** Próximas ações das metas em um período: são as mesmas tarefas da agenda. */
function Plan({ goals, from, to }: { goals: Goal[]; from: Day; to: Day }) {
  const db = useDb();
  const { today } = useNow();
  const groups = goals.map((g) => {
    const projects = new Set(G.goalProjects(db, g.id).map((p) => p.id));
    return { g, items: all(db, 'task').filter((t) => t.status !== 'archived' && t.status !== 'cancelled' && (t.goalId === g.id || (t.projectId && projects.has(t.projectId)))).map((t) => nextItem(db, t, from > today ? from : today)).filter((i) => !!i && !!i.day && i.day >= from && i.day <= to).map((i) => i!) };
  });
  const some = groups.filter((x) => x.items.length || (x.g.deadline && x.g.deadline >= from && x.g.deadline <= to));
  return some.length ? <>{some.map(({ g, items }) => <Card key={g.id} title={g.name} action={<Link className="btn text" to={`/metas/${g.id}`}>abrir</Link>}>{g.deadline && g.deadline >= from && g.deadline <= to && <p className="fine">prazo {relativeDay(g.deadline, today)}</p>}<TaskList items={items} showDay /></Card>)}</> : <Empty icon="meta">Nenhuma ação de meta marcada para esse período. Tudo bem se for assim.</Empty>;
}
export function Meta() {
  const { id = '' } = useParams();
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const go = useNavigate();
  const { areas } = useSettings();
  const { today } = useNow();
  const g = get(db, 'goal', id);
  if (!g) return <Empty icon="meta">Esta meta não existe mais. <Link className="btn text" to="/metas">Ver metas</Link></Empty>;
  const save = (f: Partial<Goal>) => store.run((d) => { const x = get(d, 'goal', id); return x ? [{ ...x, ...f }] : []; });
  // Trocar um combinado que já existia entra no histórico, sem julgamento.
  const change = (f: Partial<Goal>, old: string | undefined, text: string) => (old ? store.run((d, c) => G.adapt(c, get(d, 'goal', id)!, f, `${text}, antes era ${old}`), 'Meta adaptada') : save(f));
  const setStatus = (s: Goal['status'], msg: string) => store.run((d, c) => G.setGoalStatus(d, c, get(d, 'goal', id)!, s), msg);
  const p = G.goalProgress(db, g, today);
  const slow = pace(db, g, today);
  const path = g.status === 'open' || g.status === 'done' ? oneWalk(db, g, today) : undefined;
  const tasks = G.goalTasks(db, id).map((t) => nextItem(db, t, today) ?? { key: t.id, task: t, day: t.date, done: false }).sort((a, b) => Number(a.done) - Number(b.done) || (a.day ?? '9').localeCompare(b.day ?? '9'));
  const projects = G.goalProjects(db, id);
  const mine = G.goalHabits(db, id);
  const logs = G.goalLogs(db, id);
  const free = all(db, 'project').filter((x) => !x.goalId && x.status === 'open');
  const loose = habits(db).filter((h) => !h.goalId);
  return (
    <>
      <p><Link className="btn text back" to="/metas">‹ Metas</Link></p>
      <AutoText className="big title" aria-label="Nome da meta" required value={g.name} onSave={(name) => save({ name })} />
      {(g.why || g.status !== 'open') && <p className="lead">{[g.status !== 'open' && STATUS[g.status], g.why].filter(Boolean).join('. ')}</p>}
      {path && <Caminho walk={path} name={g.id} low says={[progressText(p), g.why ? `Lembra? ${g.why}` : 'Um passinho de cada vez'].filter(Boolean)} />}
      {p && (p.total || p.now > 0) && <div className="progress"><Bar value={p.now} total={p.total ?? 0} label={progressText(p)} /><small>{progressText(p)}{slow ? ` · ${slow}, até ${shortDay(goalEnd(g, today)!)}` : ''}</small></div>}
      {!!p?.total && p.now >= p.total && g.status === 'open' && <div className="note"><p>Você chegou no que combinou. Quer marcar como alcançada?</p></div>}
      <div className="columns">
        <Card title="Próximas ações" icon="tarefas">{tasks.length ? <TaskList items={tasks} showDay /> : <p className="fine blank">Qual seria o menor primeiro passo?</p>}<Button onClick={() => ui.capture({ to: 'task', goalId: id, area: g.area })}>+ Ação</Button></Card>
        <Card title="Como medir" icon="meta"><div className="stack"><Measure g={g} save={save} change={change} /></div></Card>
        {(g.type === 'steps' || g.stages.length > 0) && <Card title="Etapas"><StepsEditor label="Etapa" steps={g.stages} onToggle={(s) => store.run((d, c) => G.toggleGoalStage(d, c, get(d, 'goal', id)!, s), 'Etapa atualizada')} onChange={(stages) => save({ stages })} /></Card>}
        {(projects.length > 0 || free.length > 0 || mine.length > 0 || loose.length > 0) && <Card title="Ligados a esta meta" icon="projetos">
          {projects.length + mine.length > 0 && <ul className="rows">
            {projects.map((x) => <li key={x.id} className="row"><Link className="row-main" to={`/projetos/${x.id}`}><b>{x.name}</b><small>projeto</small></Link><Button kind="text" className="mini" aria-label={`Soltar ${x.name}`} onClick={() => store.run(() => [{ ...x, goalId: undefined }], 'Solto da meta')}>soltar</Button></li>)}
            {mine.map((x) => <li key={x.id} className="row"><button type="button" className="row-main" onClick={() => ui.habit(x.id)}><b>{x.name}</b><small>hábito</small></button><Button kind="text" className="mini" aria-label={`Soltar ${x.name}`} onClick={() => store.run(() => [{ ...x, goalId: undefined }], 'Solto da meta')}>soltar</Button></li>)}</ul>}
          {(free.length > 0 || loose.length > 0) && <select aria-label="Ligar projeto ou hábito" value="" onChange={(e) => { const r = db.get(e.target.value); if (r?.kind === 'project' || r?.kind === 'habit') store.run(() => [{ ...r, goalId: id }], 'Ligado à meta'); }}><option value="">Ligar um projeto ou hábito</option>{free.map((x) => <option key={x.id} value={x.id}>Projeto: {x.name}</option>)}{loose.map((x) => <option key={x.id} value={x.id}>Hábito: {x.name}</option>)}</select>}
        </Card>}
      </div>
      <details className="card"><summary>Mais opções</summary><div className="stack">
        <Field label="Por que isso importa">{(x) => <AutoText id={x} multiline value={g.why ?? ''} onSave={(v) => save({ why: v || undefined })} />}</Field>
        <Field label="Como vou saber que deu certo">{(x) => <AutoText id={x} multiline value={g.success ?? ''} onSave={(v) => save({ success: v || undefined })} />}</Field>
        <Field label="Quando">{() => <Pick label="Trimestre" clearable value={g.quarter} options={[[1, 'jan a mar'], [2, 'abr a jun'], [3, 'jul a set'], [4, 'out a dez']]} onPick={(q) => save({ quarter: q as Goal['quarter'] })} />}</Field>
        <Field label="Prazo (opcional)">{(x) => <DateInput id={x} value={g.deadline ?? ''} onPick={(d) => change({ deadline: d || undefined }, g.deadline && shortDay(g.deadline), d ? `Prazo mudou para ${shortDay(d)}` : 'Ficou sem prazo')} />}</Field>
        <Field label="Área">{() => <Pick label="Área" clearable value={g.area} options={areas.map((a) => [a, a] as const)} onPick={(area) => save({ area })} />}</Field>
      </div></details>
      {logs.length > 0 && <details className="card"><summary>Histórico ({logs.length})</summary><ul className="rows">{logs.map((l) => <li key={l.id} className="row"><div className="row-main"><b>{l.type === 'amount' ? `${l.value! > 0 ? '+' : ''}${num(l.value!)} ${g.unit ?? ''}` : l.type === 'feel' ? FEEL[(l.value ?? 3) - 1][1] : l.text}</b><small>{relativeDay(l.date, today)}{l.type !== 'change' && l.text ? ` · ${l.text}` : ''}</small></div></li>)}</ul></details>}
      <div className="actions">
        {g.status === 'open' ? <><Button kind="main" onClick={() => setStatus('done', 'Meta alcançada!')}>Alcancei</Button><Button onClick={() => setStatus('paused', 'Em pausa. Nada se perde')}>Pausar</Button><Button kind="text" onClick={() => setStatus('dropped', 'Tudo bem soltar. O histórico fica')}>Deixar ir</Button></> : <Button kind="main" onClick={() => setStatus('open', 'Meta de volta')}>Retomar</Button>}
        {g.type !== 'money' && (g.status === 'done' || !!p?.now) && <Mandar label="Mandar conquista" card={() => ({ type: 'win', title: g.name, sub: g.status === 'done' ? 'Meta alcançada' : progressText(p!) })} />}
        <Button kind="text" onClick={() => { store.run((_, c) => A.remove(c, g), 'Meta apagada. As tarefas continuam.'); go('/metas'); }}>Apagar</Button>
      </div>
    </>
  );
}
const FEEL: [number, string][] = [[1, 'Difícil'], [2, 'Devagar'], [3, 'Mais ou menos'], [4, 'Bem'], [5, 'Muito bem']];
function Measure({ g, save, change }: { g: Goal; save: (f: Partial<Goal>) => void; change: (f: Partial<Goal>, old: string | undefined, text: string) => void }) {
  const db = useDb();
  const store = useStore();
  const [more, setMore] = useState('');
  const source = g.source ?? 'manual';
  const target = (label: string) => <Field label={label}>{(x) => <NumberInput id={x} max={9999999} value={g.target} onSave={(v) => change({ target: v || undefined }, g.target ? num(g.target) : undefined, `Quantidade mudou para ${v ?? 'nenhuma'}`)} />}</Field>;
  const amount = Number(more.replace(',', '.'));
  return (
    <>
      <Field label="Tipo" hint={G.TYPES.find((t) => t[0] === g.type)![2]}>{(x) => <select id={x} value={g.type} onChange={(e) => save({ type: e.target.value as Goal['type'], refId: undefined })}>{G.TYPES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>}</Field>
      {g.type === 'number' && <>
        <Field label="Contar">{(x) => <select id={x} value={source} onChange={(e) => save({ source: e.target.value as GoalSource })}>{G.SOURCES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>}</Field>
        <div className="two">{target('Quantos no total')}{source === 'manual' && <Field label="Medida">{(x) => <AutoText id={x} placeholder="aulas, km" value={g.unit ?? ''} onSave={(v) => save({ unit: v.trim() || undefined })} />}</Field>}</div>
        {source === 'manual' ? <form className="inline" onSubmit={(e) => { e.preventDefault(); if (!amount) return; store.run((_, c) => [G.logGoal(c, g.id, { type: 'amount', value: amount })], 'Anotado'); setMore(''); }}><input aria-label="Somar" placeholder="Somar quanto?" inputMode="decimal" value={more} onChange={(e) => setMore(e.target.value)} /><Button type="submit" disabled={!amount}>Somar</Button></form> : <p className="fine">Conta sozinho, desde {shortDay(g.from)}.</p>}
      </>}
      {g.type === 'habit' && (habits(db).length ? <><Field label="Hábito">{(x) => <select id={x} value={g.refId ?? ''} onChange={(e) => save({ refId: e.target.value || undefined })}><option value="">Escolher</option>{habits(db).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select>}</Field>{target('Quantas vezes no total')}<p className="fine">A versão mínima conta igual. Falhar um dia não zera nada.</p></> : <p className="fine">Crie um hábito primeiro, e ele aparece aqui. <Link className="btn text" to="/habitos">Hábitos</Link></p>)}
      {g.type === 'money' && (all(db, 'jar').length + all(db, 'debt').length ? <><Field label="Reserva ou dívida">{(x) => <select id={x} value={g.refId ?? ''} onChange={(e) => save({ refId: e.target.value || undefined })}><option value="">Escolher</option>{all(db, 'jar').map((j) => <option key={j.id} value={j.id}>Juntar: {get(db, 'wish', j.wishId)?.title ?? j.name}</option>)}{all(db, 'debt').map((d) => <option key={d.id} value={d.id}>Pagar: {d.name}</option>)}</select>}</Field>
        {get(db, 'jar', g.refId) && !get(db, 'jar', g.refId)!.goal && !get(db, 'jar', g.refId)!.wishId && <Field label="Quanto quero juntar">{(x) => <MoneyInput id={x} optional value={g.target} onSave={(v) => save({ target: v })} />}</Field>}</> : <p className="fine">Crie uma reserva ou dívida em <Link className="btn text" to="/dinheiro">Dinheiro</Link></p>)}
      {g.type === 'feel' && <Field label="Como está indo?">{() => <Pick label="Como está indo" value={undefined as number | undefined} options={FEEL} onPick={(value) => value && store.run((_, c) => [G.logGoal(c, g.id, { type: 'feel', value })], 'Anotado no histórico')} />}</Field>}
    </>
  );
}
