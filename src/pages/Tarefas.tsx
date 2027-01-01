import { useState } from 'react';
import { Link } from 'react-router-dom';
import * as A from '../core/actions';
import { areaCards, emptyAreas, type AreaCard } from '../core/areas';
import { NONE, PROJECTS, toneOf } from '../core/category';
import { niceTime, relativeDay, type Day } from '../core/dates';
import { blockers, leftBehind, nextItem, taskView, type TaskItem } from '../core/items';
import { all, get } from '../core/model';
import { plain } from '../core/search';
import { useDb, useNow, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card, Icon } from '../ui/kit';
import { areaLook } from '../ui/look-area';
import { Packs } from './Prontas';
import { PageTitle, TaskList, useTaskActions } from './parts';

type Past = 'review' | 'done' | 'archived';
const PAST: [Past, string, string][] = [['review', 'Para rever', 'Nada para rever.'], ['done', 'Feitas', 'As tarefas feitas aparecem aqui.'], ['archived', 'Arquivadas', 'Nada arquivado.']];
const SHOWN = 6;
/** "Outros" e "Projetos" são só cores: não viram área da tarefa nova. */
const areaFor = (name: string) => (name === NONE || name === PROJECTS ? undefined : name);

export function Tarefas() {
  const db = useDb();
  const ui = useUi();
  const { today } = useNow();
  const [finding, setFinding] = useState(false);
  const [q, setQ] = useState('');
  const [onlyToday, setOnlyToday] = useState(false);
  const [past, setPast] = useState<Past>();
  const [limit, setLimit] = useState(50);
  const find = plain(q.trim());
  const found = find ? all(db, 'task').filter((t) => plain(t.title).includes(find)).map((t) => nextItem(db, t, today) ?? { key: t.id, task: t, day: t.date, done: false }) : [];
  const cards = areaCards(db, today, onlyToday), free = onlyToday ? [] : emptyAreas(db, cards);
  const old = past ? taskView(db, past, today) : [], tabs = PAST.filter(([id]) => id !== 'review' || past === 'review' || leftBehind(db, today).length > 0);
  return (
    <>
      <PageTitle icon="tarefas" title="Tarefas">
        <button type="button" className="icon-btn" aria-label="Buscar tarefa" aria-expanded={finding} onClick={() => { setFinding(!finding); setQ(''); }}><Icon name="busca" /></button>
        <span className="pick"><button type="button" aria-pressed={onlyToday} onClick={() => setOnlyToday(!onlyToday)}>Só hoje</button></span>
        <Button kind="main" className="wide-only" onClick={() => ui.capture({ to: 'task', date: onlyToday ? today : undefined })}>+ Tarefa</Button>
      </PageTitle>
      {finding && <input type="search" autoFocus aria-label="Buscar tarefa" placeholder="Buscar" value={q} onChange={(e) => { setQ(e.target.value); setLimit(50); }} />}
      {find ? <Card>{found.length ? <TaskList items={found.slice(0, limit)} showDay /> : <p className="fine">Nenhuma tarefa com esse nome.</p>}{found.length > limit && <Button kind="text" onClick={() => setLimit(limit + 50)}>Ver mais</Button>}</Card> : <>
        {cards.length > 0 ? <div className="meters">{cards.map((c) => <AreaBox key={c.name} card={c} today={today} onlyToday={onlyToday} />)}</div> : onlyToday ? <p className="fine">Nada marcado para hoje.</p> : <p className="fine">Toque em uma área para pôr a primeira tarefa.</p>}
        {free.length > 0 && <div className="area-free" role="group" aria-label="Pôr tarefa em outra área">{free.map((name) => <button type="button" key={name} aria-label={`Pôr tarefa em ${name}`} onClick={() => ui.capture({ to: 'task', area: name })}><span className={`meter-icon t${toneOf(db, name)}`}><Icon name={areaLook(name)} scale={2.3} /></span><span><b>{name}</b><small>nada por aqui</small></span><Icon name="soma" scale={1.7} /></button>)}</div>}
        <div className="stack tight">
          <div className="area-past">{tabs.map(([id, name]) => <Button kind="text" key={id} aria-expanded={past === id} onClick={() => { setPast(past === id ? undefined : id); setLimit(50); }}>{name}</Button>)}</div>
          {past && <Card>{old.length ? <TaskList items={old.slice(0, limit)} showDay /> : <p className="fine">{PAST.find(([id]) => id === past)![2]}</p>}
            {old.length > limit && <Button kind="text" onClick={() => setLimit(limit + 50)}>Ver mais</Button>}
            {past === 'review' && old.length > 0 && <Link to="/retorno">Rever em conjunto</Link>}</Card>}
        </div>
        <Packs />
      </>}
    </>
  );
}

function AreaBox({ card, today, onlyToday }: { card: AreaCard; today: Day; onlyToday: boolean }) {
  const db = useDb();
  const ui = useUi();
  const [every, setEvery] = useState(false);
  const { name, open, done } = card, tone = toneOf(db, name), list = [...open, ...done], total = list.length;
  const shown = every || total <= SHOWN + 1 ? list : list.slice(0, SHOWN);
  return (
    <section className={`meter area m${tone}`} aria-label={name}>
      <header>
        <span className={`meter-icon t${tone}`}><Icon name={areaLook(name)} scale={2.3} /></span>
        <h2>{name}</h2>
        <button type="button" className="icon-btn" aria-label={`Pôr tarefa em ${name}`} onClick={() => ui.capture({ to: 'task', area: areaFor(name), date: onlyToday ? today : undefined })}><Icon name="soma" scale={1.7} /></button>
      </header>
      <ul>{shown.map((i) => <Line key={i.key} item={i} tone={tone} today={today} star={onlyToday} />)}</ul>
      {total > shown.length || every ? <Button kind="text" className="mini start" onClick={() => setEvery(!every)}>{every ? 'ver menos' : `ver mais ${total - shown.length}`}</Button> : null}
      <footer><span className="bar" aria-hidden="true"><i style={{ width: `${(done.length / total) * 100}%` }} /></span><small>{done.length} de {total}<span className="sr"> {onlyToday ? 'feitas hoje' : 'feitas nesta semana'}</span></small></footer>
    </section>
  );
}
function Line({ item, tone, today, star }: { item: TaskItem; tone: number; today: Day; star: boolean }) {
  const db = useDb();
  const ui = useUi();
  const store = useStore();
  const act = useTaskActions();
  const t = item.task, steps = t.steps ?? [], now = item.day === today;
  const wait = item.done ? undefined : blockers(db, t)[0];
  const first = star && !!get(db, 'day', A.dayId(today))?.priorities?.includes(item.key);
  // O que passou do dia aparece só com a data, sem cobrança.
  const when = item.done ? '' : [item.day ? relativeDay(item.day, today) : t.deadline ? '' : 'sem data', item.time && item.day && niceTime(item.time)].filter((x, n) => x && !(star && n === 0)).join(' ');
  const more = item.done ? '' : [t.status === 'doing' && 'em andamento', t.deadline && `prazo ${relativeDay(t.deadline, today)}`, wait && `depois de "${wait.title}"`].filter(Boolean).join(' · ');
  return (
    <li className={item.done ? 'done' : ''}>
      <button type="button" className="area-check" role="checkbox" aria-checked={item.done} aria-label={`${item.done ? 'Reabrir' : 'Concluir'} ${t.title}`} onClick={() => act.toggle(item)}><span aria-hidden="true">{item.done ? '✓' : ''}</span></button>
      <button type="button" className="row-main" onClick={() => ui.task(item.key)}><b>{t.title}</b>{more && <small>{more}</small>}</button>
      {steps.length > 0 && !item.done && <span className="area-steps" role="img" aria-label={`${steps.filter((s) => s.done).length} de ${steps.length} etapas`}>{steps.length > 6 ? `${steps.filter((s) => s.done).length}/${steps.length}` : steps.map((s) => <i key={s.id} className={s.done ? 'on' : ''} />)}</span>}
      {when && <small className={now ? `tag t${tone}` : 'area-when'}>{when}</small>}
      {star && !item.done && <button type="button" className="icon-btn" aria-pressed={first} aria-label={`${first ? 'Tirar a prioridade de' : 'Priorizar'} ${t.title}`} title={first ? 'é prioridade' : 'priorizar'} onClick={() => store.run((d, c) => A.togglePriority(d, c, item.key))}><Icon name="favorito" scale={1.7} full={first} /></button>}
    </li>
  );
}
