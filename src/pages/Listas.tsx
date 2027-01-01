import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import * as A from '../core/actions';
import { addDays, addMonths, relativeDay, toDay } from '../core/dates';
import { fits, starter } from '../core/daily';
import { habitDue, habits, isLive, itemsOn, nextItem, nextStep, taskView, tripOn, type TaskView } from '../core/items';
import { all, get, type Inbox, type Note, type Rule } from '../core/model';
import { describeRule } from '../core/recurrence';
import { useDb, useNow, useStore } from '../app/store';
import { useUi, usePatch } from '../app/ui';
import { photoOk } from '../core/photo';
import { plain } from '../core/search';
import { AutoText, Button, Card, DateInput, Empty, Field, Icon, Pick, Sheet, useNarrow } from '../ui/kit';
import { QuickAdd } from './Cartoes';
import { ImageButton } from '../ui/photos';
import { Packs } from './Prontas';
import { EmViagem } from './Viagem';
import { HabitRow, PageTitle, TaskList } from './parts';

const CONVERT: [A.ConvertTo, string][] = [['task', 'Tarefa'], ['event', 'Compromisso'], ['habit', 'Hábito'], ['project', 'Projeto'], ['wish', 'Desejo'], ['media', 'Biblioteca'], ['goal', 'Meta']];
const isLink = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());

const VIEWS: [TaskView, string][] = [['today', 'Hoje'], ['tomorrow', 'Amanhã'], ['week', '7 dias'], ['next', 'Próximas'], ['undated', 'Sem data'], ['doing', 'Em andamento'], ['review', 'Para rever'], ['done', 'Feitas'], ['archived', 'Arquivadas']];
const NOTHING: Record<TaskView, string> = {
  today: 'Nada marcado para hoje.', tomorrow: 'Amanhã está livre.', week: 'Os próximos dias estão livres.', next: 'Nada agendado mais para a frente.', undated: 'Nenhuma tarefa sem data.',
  doing: 'Nada começado no momento.', review: 'Nada para rever.', done: 'As tarefas feitas aparecem aqui.', archived: 'Nada arquivado.',
};
export function Tarefas() {
  const db = useDb();
  const ui = useUi();
  const { today } = useNow();
  const [view, setView] = useState<TaskView>('today');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(50);
  const phone = useNarrow();
  const [finding, setFinding] = useState(false);
  const find = plain(q.trim());
  const items = find ? all(db, 'task').filter((t) => plain(t.title).includes(find)).map((t) => nextItem(db, t, today) ?? { key: t.id, task: t, day: t.date, done: false }) : taskView(db, view, today);
  return (
    <>
      <PageTitle icon="tarefas" title="Tarefas">{phone ? <button type="button" className="icon-btn" aria-label="Buscar tarefa" aria-expanded={finding} onClick={() => { setFinding(!finding); setQ(''); }}><Icon name="busca" /></button> : <Button kind="main" onClick={() => ui.capture({ to: 'task', date: view === 'today' ? today : undefined })}>+ Tarefa</Button>}</PageTitle>
      {(!phone || finding) && <input type="search" autoFocus={phone} aria-label="Buscar tarefa" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />}
      {!find && <Pick className="strip" label="Ver tarefas" value={view} options={VIEWS} onPick={(v) => { setView(v ?? 'today'); setLimit(50); }} />}
      <Card>
        {items.length ? <TaskList items={items.slice(0, limit)} showDay={!!find || !['today', 'tomorrow'].includes(view)} star={view === 'today' && !find} /> : <p className="fine">{find ? 'Nenhuma tarefa com esse nome.' : NOTHING[view]}</p>}
        {phone && !find && (view === 'today' || view === 'tomorrow') && <QuickAdd key={view} today={today} day={view === 'today' ? today : addDays(today, 1)} />}
        {items.length > limit && <Button kind="text" onClick={() => setLimit(limit + 50)}>Ver mais</Button>}
        {view === 'review' && !find && items.length > 0 && <Link to="/retorno">Rever em conjunto</Link>}
      </Card>
      {!find && <Packs />}
    </>
  );
}

const week = (d: number): Rule => ({ freq: 'week', every: 1, weekdays: [d] });
/** Na ordem da semana: uma coisa principal por dia. As que não são da casa levam a própria área. */
const ROUTINES: { title: string; minutes: number; energy: 1 | 2 | 3; firstStep: string; rule: Rule; area?: string }[] = [
  { title: 'Lavar a louça', minutes: 15, energy: 1, firstStep: 'separar só os copos', rule: { freq: 'day', every: 1 } },
  { title: 'Tirar o lixo', minutes: 5, energy: 1, firstStep: 'pegar um saco novo', rule: { freq: 'week', every: 1, weekdays: [1, 4] } },
  { title: 'Guardar o que está fora do lugar', minutes: 10, energy: 1, firstStep: 'pôr uma música e começar pela mesa', rule: week(1) },
  { title: 'Cuidar do meu projeto pessoal', minutes: 30, energy: 2, firstStep: 'abrir de onde parei', rule: week(2), area: 'Pessoal' },
  { title: 'Varrer a casa', minutes: 15, energy: 2, firstStep: 'começar por um cômodo', rule: week(3) },
  { title: 'Ir ao mercado', minutes: 30, energy: 2, firstStep: 'abrir a geladeira e ver o que falta', rule: week(4) },
  { title: 'Olhar o dinheiro da semana', minutes: 5, energy: 1, firstStep: 'anotar o último gasto', rule: week(5), area: 'Finanças' },
  { title: 'Lavar roupa', minutes: 15, energy: 1, firstStep: 'juntar as peças claras', rule: week(6) },
  { title: 'Limpar o banheiro', minutes: 30, energy: 3, firstStep: 'passar um pano na pia', rule: week(6) },
  { title: 'Trocar a roupa de cama', minutes: 15, energy: 2, firstStep: 'tirar as fronhas', rule: { freq: 'week', every: 2, weekdays: [0] } },
  { title: 'Cozinhar 3 jantares para a semana', minutes: 60, energy: 2, firstStep: 'pôr o arroz no fogo', rule: week(0) },
];
export function Casa() {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const { today } = useNow();
  const mine = all(db, 'task').filter((t) => t.area === 'Casa' && isLive(t));
  const now = itemsOn(db, today).filter((i) => i.task.area === 'Casa');
  const later = mine.filter((t) => !now.some((i) => i.task.id === t.id)).map((t) => nextItem(db, t, today)).filter((i) => !!i).sort((a, b) => (a.day ?? '9').localeCompare(b.day ?? '9'));
  const [turn, setTurn] = useState<number>();
  const quick = turn === undefined ? [] : fits(db, 'Casa', today, 10, turn), begin = turn !== undefined && !quick.length ? starter(db, 'Casa', today) : undefined;
  const ideas = ROUTINES.filter((r) => !all(db, 'task').some((t) => isLive(t) && t.title === r.title));
  return (
    <>
      <PageTitle icon="casa" title="Casa"><Button kind="main" className="wide-only" onClick={() => ui.capture({ to: 'task', area: 'Casa' })}>+ Tarefa da casa</Button></PageTitle>
      <EmViagem />
      {mine.length > 0 && turn === undefined && <Button className="start" onClick={() => setTurn(0)}>Tenho 10 minutos</Button>}
      {turn !== undefined && <Card title="Cabe em 10 minutos" action={<Button kind="text" className="mini" onClick={() => setTurn(undefined)}>fechar</Button>}>
        {quick.length ? <TaskList items={quick} timed /> : begin ? <><TaskList items={[begin]} timed /><p className="fine">Inteira não cabe, mas dá para só começar: {nextStep(begin.task)}.</p></> : <p className="fine">Nada curto por agora. Aproveite para descansar.</p>}
        {quick.length > 0 && <Button kind="text" className="start" onClick={() => setTurn(turn + quick.length)}>outra escolha</Button>}</Card>}
      <div className="columns">
        <Card title="Hoje">{now.length ? <TaskList items={now} last timed /> : <p className="fine">A casa pode esperar hoje.</p>}</Card>
        {later.length > 0 && <Card title="Depois"><TaskList items={later.slice(0, 12)} showDay last timed /></Card>}
      </div>
      {ideas.length > 0 && <details open={!mine.length} className="card"><summary>Ideias de rotina</summary><p className="fine">Toque para adicionar. Dá para mudar tudo depois.</p>
        <ul className="rows">{ideas.map(({ rule, ...r }) => <li key={r.title} className="row"><div className="row-main"><b>{r.title}</b><small>{describeRule(rule)} · {r.minutes} min</small></div><Button onClick={() => store.run((_, c) => [A.newTask(c, r.title, { area: 'Casa', ...r, rule, date: today })], 'Rotina adicionada')}>+</Button></li>)}</ul></details>}
    </>
  );
}

export function Habitos() {
  const db = useDb();
  const ui = useUi();
  const { today } = useNow();
  const list = habits(db);
  const trip = tripOn(db, today);
  const now = list.filter((h) => habitDue(h, today) && !trip);
  const rest = list.filter((h) => !habitDue(h, today) || trip);
  const groups = [...new Set(now.map((h) => h.routine ?? ''))].sort();
  return (
    <>
      <PageTitle icon="habitos" title="Cuidados e hábitos"><Button kind="main" className="wide-only" onClick={() => ui.capture({ to: 'habit' })}>+ Hábito</Button></PageTitle>
      <EmViagem />
      {!list.length && <Empty icon="habitos">Comece com um só. Cada hábito pode ter uma versão mínima, que conta igual.</Empty>}
      <div className="columns">{groups.map((g) => <Card key={g} title={g || 'Hoje'}><ul className="rows">{now.filter((h) => (h.routine ?? '') === g).map((h) => <HabitRow key={h.id} habit={h} date={today} />)}</ul></Card>)}
        {rest.length > 0 && <Card title="Outros dias e pausas"><ul className="rows">{rest.map((h) => <li key={h.id} className="row"><button type="button" className="row-main" onClick={() => ui.habit(h.id)}><b>{h.name}</b><small>{h.paused ? 'em pausa' : describeRule(h.rule)}</small></button></li>)}</ul></Card>}
      </div>
    </>
  );
}

export function Notas() {
  const db = useDb();
  const store = useStore();
  const patch = usePatch();
  const ui = useUi();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [folder, setFolder] = useState<string>();
  const words = plain(q).split(/\s+/).filter(Boolean);
  const [wide, setWide] = useState<string>();
  const [old, setOld] = useState(false);
  const phone = useNarrow();
  const [reading, read] = useState<string>();
  const go = useNavigate();
  const { today } = useNow();
  const every = A.notesOf(db), notes = every.filter(A.isOpenNote), closed = every.filter((n) => !A.isOpenNote(n));
  const folders = [...new Set(notes.map((n) => n.folder).filter((f): f is string => !!f))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const list = notes.filter((n) => (!folder || n.folder === folder) && words.every((w) => plain(`${n.text} ${n.tags ?? ''} ${n.folder ?? ''}`).includes(w)))
  const change = (n: Note | Inbox, f: Partial<Note>, message?: string) => patch(n.kind, n.id, f as Partial<Note & Inbox>, message);
  const convert = (n: Note | Inbox, to: A.ConvertTo, name: string) => {
    const [made] = store.run((d, c) => A.convertNote(d, c, n, to), `Virou ${name.toLowerCase()}`);
    setWide(undefined);
    if (to === 'event') ui.event(made.id);
    if (to === 'media') ui.media(made.id);
  };
  const show = (n: Note | Inbox) => {
    const r = n.convertedTo ? db.get(n.convertedTo) : undefined;
    if (!r || r.deletedAt) return undefined;
    if (r.kind === 'task') return () => ui.task(r.id);
    if (r.kind === 'event') return () => ui.event(r.id);
    if (r.kind === 'habit') return () => ui.habit(r.id);
    if (r.kind === 'wish') return () => ui.wish(r.id);
    if (r.kind === 'media') return () => ui.media(r.id);
    if (r.kind === 'goal') return () => go(`/metas/${r.id}`);
    if (r.kind === 'project') return () => go(`/projetos/${r.id}`);
    return undefined;
  };
  const open = phone ? notes.find((n) => n.id === reading) : undefined;
  const page = (n: Note | Inbox) => <><AutoText multiline aria-label="Anotação" value={n.text} onSave={(text) => change(n, { text })} />
          {isLink(n.text) && <a href={n.text.trim()} target="_blank" rel="noreferrer">Abrir o link</a>}
          {photoOk(n.image) && <img className="note-pic" src={n.image} alt="" />}
          <p className="fine">{[relativeDay(toDay(new Date(n.createdAt)), today), n.folder, n.tags].filter(Boolean).join(' · ')}</p>
          {n.projectId && get(db, 'project', n.projectId) && <Link to={`/projetos/${n.projectId}`}>{get(db, 'project', n.projectId)!.name}</Link>}
          {wide === n.id && <div className="stack note-more"><small>Transformar em</small><div className="pick" role="group" aria-label="Transformar em">{CONVERT.map(([to, name]) => <button type="button" key={to} onClick={() => convert(n, to, name)}>{name}</button>)}<button type="button" className="ghost" onClick={() => change(n, { status: 'archived' }, 'Arquivada')}>Arquivar</button></div>
            <Field label="Pasta">{(x) => <AutoText id={x} list="pastas" value={n.folder ?? ''} onSave={(v) => change(n, { folder: v.trim() || undefined })} />}</Field>
            <Field label="Etiquetas" hint="Separe por vírgula">{(x) => <AutoText id={x} value={n.tags ?? ''} onSave={(v) => change(n, { tags: v.trim() || undefined })} />}</Field>
            {n.kind === 'note' && <Field label="Me mostrar de novo" hint={n.showOn ? `Volta em Hoje: ${relativeDay(n.showOn, today)}` : 'Aparece na tela Hoje no dia escolhido'}>{(x) => <div className="when"><Pick label="Quando mostrar" clearable value={n.showOn} options={[[addDays(today, 1), 'Amanhã'], [addDays(today, 7), 'Em uma semana'], [addMonths(today, 1), 'Em um mês']]} onPick={(d) => change(n, { showOn: d }, d ? `Volta ${relativeDay(d, today)}` : undefined)} /><DateInput id={x} min={today} value={n.showOn ?? ''} onPick={(d) => change(n, { showOn: d || undefined })} /></div>}</Field>}
            <div className="actions"><ImageButton label={n.image ? 'Trocar imagem' : 'Pôr imagem'} onPick={(image) => change(n, { image }, 'Imagem guardada')} />{n.image && <Button kind="text" onClick={() => change(n, { image: undefined }, 'Imagem retirada')}>Tirar imagem</Button>}</div>
          </div>}
          <div className="actions quiet"><Button kind="text" aria-expanded={wide === n.id} onClick={() => setWide(wide === n.id ? undefined : n.id)}>Organizar</Button><Button kind="text" aria-pressed={!!n.favorite} onClick={() => change(n, { favorite: !n.favorite })}>{n.favorite ? 'Tirar do topo' : 'Fixar no topo'}</Button><Button kind="text" onClick={() => { read(undefined); store.run((_, c) => A.remove(c, n), 'Anotação apagada'); }}>Apagar</Button></div></>;
  return (
    <>
      <PageTitle icon="nota" title="Anotações"><Button kind="main" className="wide-only" onClick={() => ui.capture()}>+ Anotar</Button></PageTitle>
      {(notes.length > 5 || q) && <input type="search" aria-label="Buscar anotação" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />}
      {folders.length > 0 && <Pick className="strip" label="Pastas" clearable value={folder} options={folders.map((f) => [f, f] as const)} onPick={setFolder} />}
      {!list.length && <Empty icon="nota">{words.length || folder ? 'Nada com essas palavras.' : 'Tudo que você anotar rápido cai aqui. Organizar pode ficar para depois.'}</Empty>}
      {phone ? <div className="slips-of-paper">{list.map((n) => <button type="button" key={n.id} onClick={() => read(n.id)}>{photoOk(n.image) && <img src={n.image} alt="" />}<span>{n.text || 'Em branco'}</span><small>{n.favorite && <Icon name="favorito" scale={1.4} full />}{[relativeDay(toDay(new Date(n.createdAt)), today), n.folder].filter(Boolean).join(' · ')}</small></button>)}</div>
        : <div className="columns">{list.map((n) => <Card key={n.id}>{page(n)}</Card>)}</div>}
      {open && <Sheet title="Anotação" onClose={() => { read(undefined); setWide(undefined); }}>{page(open)}</Sheet>}
      {closed.length > 0 && <Button kind="text" className="start" onClick={() => setOld(!old)}>{old ? 'Esconder' : 'Ver'} o que já foi organizado</Button>}
      {old && <ul className="rows card">{closed.map((n) => { const to = show(n); return <li key={n.id} className="row"><div className="row-main"><b className="pre">{n.text}</b><small>{n.status === 'archived' ? 'arquivada' : 'organizada'}</small></div>{to && <Button kind="text" className="mini" onClick={to}>abrir</Button>}<Button kind="text" className="mini" onClick={() => change(n, { status: 'open' }, 'De volta às anotações')}>devolver</Button></li>; })}</ul>}
      <datalist id="pastas">{folders.map((f) => <option key={f} value={f} />)}</datalist>
    </>
  );
}
