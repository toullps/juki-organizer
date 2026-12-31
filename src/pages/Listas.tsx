import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import * as A from '../core/actions';
import { relativeDay, toDay } from '../core/dates';
import { habitDue, habits, isLive, itemsOn, nextItem, taskView, type TaskView } from '../core/items';
import { all, get, type Inbox, type Rule } from '../core/model';
import { describeRule } from '../core/recurrence';
import { useDb, useNow, useStore } from '../app/store';
import { useUi, usePatch } from '../app/ui';
import { photoOk } from '../core/photo';
import { plain } from '../core/search';
import { AutoText, Button, Card, Empty, Field, Pick } from '../ui/kit';
import { ImageButton } from '../ui/photos';
import { HabitRow, PageTitle, TaskList } from './parts';

const CONVERT: [A.ConvertTo, string][] = [['task', 'Tarefa'], ['event', 'Compromisso'], ['habit', 'Hábito'], ['project', 'Projeto'], ['note', 'Anotação'], ['wish', 'Desejo'], ['media', 'Biblioteca'], ['goal', 'Meta']];
const isLink = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());

export function Caixa() {
  const go = useNavigate();
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const { today } = useNow();
  const [wide, setWide] = useState<string>();
  const [old, setOld] = useState(false);
  const items = all(db, 'inbox').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const open = items.filter((i) => i.status === 'open');
  const closed = items.filter((i) => i.status !== 'open');
  const show = (i: Inbox) => {
    const r = i.convertedTo ? db.get(i.convertedTo) : undefined;
    if (!r || r.deletedAt) return undefined;
    if (r.kind === 'task') return () => ui.task(r.id);
    if (r.kind === 'event') return () => ui.event(r.id);
    if (r.kind === 'habit') return () => ui.habit(r.id);
    if (r.kind === 'wish') return () => ui.wish(r.id);
    if (r.kind === 'media') return () => ui.media(r.id);
    if (r.kind === 'goal') return () => go(`/metas/${r.id}`);
    return undefined;
  };
  return (
    <>
      <PageTitle icon="caixa" title="Caixa de entrada"><Button kind="main" onClick={() => ui.capture()}>+ Anotar</Button></PageTitle>
      {open.length ? <ul className="inbox">{open.map((i) => (
        <li key={i.id} className="card">
          <p className="pre">{isLink(i.text) ? <a href={i.text.trim()} target="_blank" rel="noreferrer">{i.text.trim()}</a> : i.text}</p>
          <small>{relativeDay(toDay(new Date(i.createdAt)), today)}</small>
          <div className="pick" role="group" aria-label="Transformar em">{CONVERT.filter((_, n) => wide === i.id || n < 2).map(([to, n]) => <button type="button" key={to} onClick={() => { const [made] = store.run((d, c) => A.convertInbox(d, c, i, to), `Virou ${n.toLowerCase()}`); if (to === 'event') ui.event(made.id); if (to === 'media') ui.media(made.id); }}>{n}</button>)}
            {wide !== i.id && <button type="button" onClick={() => setWide(i.id)}>Outra coisa</button>}
            <button type="button" className="ghost" onClick={() => store.run(() => [{ ...i, status: 'archived' }], 'Arquivado')}>Arquivar</button></div>
        </li>))}</ul>
        : <Empty icon="caixa">Tudo que você anotar rápido cai aqui. Organizar pode ficar para depois.</Empty>}
      {closed.length > 0 && <Button kind="text" onClick={() => setOld(!old)}>{old ? 'Esconder' : 'Ver'} o que já foi organizado</Button>}
      {old && <ul className="rows card">{closed.map((i) => { const to = show(i); return <li key={i.id} className="row"><div className="row-main"><b className="pre">{i.text}</b><small>{i.status === 'archived' ? 'arquivado' : 'organizado'}</small></div>{to && <Button kind="text" className="mini" onClick={to}>abrir</Button>}<Button kind="text" className="mini" onClick={() => store.run(() => [{ ...i, status: 'open' }], 'De volta à caixa')}>devolver</Button></li>; })}</ul>}
    </>
  );
}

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
  const find = q.trim().toLocaleLowerCase('pt-BR');
  const items = find ? all(db, 'task').filter((t) => t.title.toLocaleLowerCase('pt-BR').includes(find)).map((t) => nextItem(db, t, today) ?? { key: t.id, task: t, day: t.date, done: false }) : taskView(db, view, today);
  return (
    <>
      <PageTitle icon="tarefas" title="Tarefas"><Button kind="main" onClick={() => ui.capture({ to: 'task', date: view === 'today' ? today : undefined })}>+ Tarefa</Button></PageTitle>
      <input type="search" aria-label="Buscar tarefa" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
      {!find && <Pick label="Ver tarefas" value={view} options={VIEWS} onPick={(v) => { setView(v ?? 'today'); setLimit(50); }} />}
      <Card>
        {items.length ? <TaskList items={items.slice(0, limit)} showDay={!!find || !['today', 'tomorrow'].includes(view)} star={view === 'today' && !find} /> : <p className="fine">{find ? 'Nenhuma tarefa com esse nome.' : NOTHING[view]}</p>}
        {items.length > limit && <Button kind="text" onClick={() => setLimit(limit + 50)}>Ver mais</Button>}
        {view === 'review' && !find && items.length > 0 && <Link to="/retorno">Rever em conjunto</Link>}
      </Card>
    </>
  );
}

const week = (d: number): Rule => ({ freq: 'week', every: 1, weekdays: [d] });
const ROUTINES: { title: string; minutes: number; energy: 1 | 2 | 3; firstStep: string; rule: Rule }[] = [
  { title: 'Lavar a louça', minutes: 15, energy: 1, firstStep: 'separar só os copos', rule: { freq: 'day', every: 1 } },
  { title: 'Tirar o lixo', minutes: 5, energy: 1, firstStep: 'pegar um saco novo', rule: { freq: 'week', every: 1, weekdays: [1, 4] } },
  { title: 'Lavar roupa', minutes: 15, energy: 1, firstStep: 'juntar as peças claras', rule: week(6) },
  { title: 'Trocar a roupa de cama', minutes: 15, energy: 2, firstStep: 'tirar as fronhas', rule: { freq: 'week', every: 2, weekdays: [0] } },
  { title: 'Limpar o banheiro', minutes: 30, energy: 3, firstStep: 'passar um pano na pia', rule: week(6) },
  { title: 'Varrer a casa', minutes: 15, energy: 2, firstStep: 'começar por um cômodo', rule: week(3) },
  { title: 'Ver o que falta no mercado', minutes: 5, energy: 1, firstStep: 'abrir a geladeira', rule: week(5) },
];
export function Casa() {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const { today } = useNow();
  const mine = all(db, 'task').filter((t) => t.area === 'Casa' && isLive(t));
  const now = itemsOn(db, today).filter((i) => i.task.area === 'Casa');
  const later = mine.filter((t) => !now.some((i) => i.task.id === t.id)).map((t) => nextItem(db, t, today)).filter((i) => !!i).sort((a, b) => (a.day ?? '9').localeCompare(b.day ?? '9'));
  const ideas = ROUTINES.filter((r) => !mine.some((t) => t.title === r.title));
  return (
    <>
      <PageTitle icon="casa" title="Casa"><Button kind="main" onClick={() => ui.capture({ to: 'task', area: 'Casa' })}>+ Tarefa da casa</Button></PageTitle>
      <div className="columns">
        <Card title="Hoje">{now.length ? <TaskList items={now} /> : <p className="fine">A casa pode esperar hoje.</p>}</Card>
        {later.length > 0 && <Card title="Depois"><TaskList items={later.slice(0, 12)} showDay /></Card>}
      </div>
      {ideas.length > 0 && <details open={!mine.length} className="card"><summary>Ideias de rotina</summary><p className="fine">Toque para adicionar. Dá para mudar tudo depois.</p>
        <ul className="rows">{ideas.map(({ rule, ...r }) => <li key={r.title} className="row"><div className="row-main"><b>{r.title}</b><small>{describeRule(rule)} · {r.minutes} min</small></div><Button onClick={() => store.run((_, c) => [A.newTask(c, r.title, { ...r, rule, area: 'Casa', date: today })], 'Rotina adicionada')}>+</Button></li>)}</ul></details>}
    </>
  );
}

export function Habitos() {
  const db = useDb();
  const ui = useUi();
  const { today } = useNow();
  const list = habits(db);
  const now = list.filter((h) => habitDue(h, today));
  const rest = list.filter((h) => !habitDue(h, today));
  const groups = [...new Set(now.map((h) => h.routine ?? ''))].sort();
  return (
    <>
      <PageTitle icon="habitos" title="Cuidados e hábitos"><Button kind="main" onClick={() => ui.capture({ to: 'habit' })}>+ Hábito</Button></PageTitle>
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
  const notes = all(db, 'note');
  const folders = [...new Set(notes.map((n) => n.folder).filter((f): f is string => !!f))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const list = notes.filter((n) => (!folder || n.folder === folder) && words.every((w) => plain(`${n.text} ${n.tags ?? ''} ${n.folder ?? ''}`).includes(w))).sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || b.createdAt.localeCompare(a.createdAt));
  return (
    <>
      <PageTitle icon="nota" title="Anotações"><Button kind="main" onClick={() => ui.capture({ to: 'note' })}>+ Anotação</Button></PageTitle>
      {notes.length > 0 && <input type="search" aria-label="Buscar anotação" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />}
      {folders.length > 0 && <Pick label="Pastas" clearable value={folder} options={folders.map((f) => [f, f] as const)} onPick={setFolder} />}
      {!list.length && <Empty icon="nota">{words.length || folder ? 'Nada com essas palavras.' : 'Ideias, listas e links ficam aqui.'}</Empty>}
      <div className="columns">{list.map((n) => (
        <Card key={n.id}><AutoText multiline aria-label="Anotação" value={n.text} onSave={(text) => patch('note', n.id, { text })} />
          {photoOk(n.image) && <img className="note-pic" src={n.image} alt="" />}
          {(n.folder || n.tags) && <p className="fine">{[n.folder, n.tags].filter(Boolean).join(' · ')}</p>}
          {n.projectId && get(db, 'project', n.projectId) && <Link to={`/projetos/${n.projectId}`}>{get(db, 'project', n.projectId)!.name}</Link>}
          <details className="plain-details"><summary>Pasta, etiquetas e imagem</summary><div className="stack">
            <Field label="Pasta">{(x) => <AutoText id={x} list="pastas" value={n.folder ?? ''} onSave={(v) => patch('note', n.id, { folder: v.trim() || undefined })} />}</Field>
            <Field label="Etiquetas" hint="Separe por vírgula">{(x) => <AutoText id={x} value={n.tags ?? ''} onSave={(v) => patch('note', n.id, { tags: v.trim() || undefined })} />}</Field>
            <div className="actions"><ImageButton label={n.image ? 'Trocar imagem' : 'Pôr imagem'} onPick={(image) => patch('note', n.id, { image }, 'Imagem guardada')} />{n.image && <Button kind="text" onClick={() => patch('note', n.id, { image: undefined }, 'Imagem retirada')}>Tirar imagem</Button>}</div>
          </div></details>
          <div className="actions quiet"><Button kind="text" aria-pressed={!!n.favorite} onClick={() => patch('note', n.id, { favorite: !n.favorite })}>{n.favorite ? 'Tirar dos favoritos' : 'Favoritar'}</Button><Button kind="text" onClick={() => store.run((_, c) => A.remove(c, n), 'Anotação apagada')}>Apagar</Button></div></Card>))}</div>
      <datalist id="pastas">{folders.map((f) => <option key={f} value={f} />)}</datalist>
    </>
  );
}
