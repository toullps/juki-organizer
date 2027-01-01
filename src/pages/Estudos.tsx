import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as A from '../core/actions';
import { addDays, niceTime, relativeDay, type Day } from '../core/dates';
import { eventsOn, isLive, nextItem } from '../core/items';
import { all, get, type CalEvent, type Db, type Sphere, type Topic, type TopicType, type Win } from '../core/model';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { usePatch, useUi } from '../app/ui';
import { AutoText, Button, Card, Empty, Field, Pick } from '../ui/kit';
import { CartoesDe, Revisar } from './Revisao';
import { PageTitle, StepsEditor, TaskList } from './parts';

const TYPES: Record<Sphere, [TopicType, string][]> = { study: [['subject', 'Matéria'], ['course', 'Curso'], ['skill', 'Habilidade']], work: [['job', 'Projeto'], ['process', 'Processo seletivo'], ['skill', 'Habilidade']] };
const PATH: Record<Sphere, string> = { study: '/estudos', work: '/trabalho' };
const typeName = (t: Topic) => TYPES[t.sphere].find((x) => x[0] === t.type)?.[1] ?? '';
const WHAT: Record<Sphere, ['work' | 'exam' | 'reading', string][]> = { study: [['work', 'Trabalho'], ['exam', 'Prova'], ['reading', 'Leitura']], work: [['work', 'Entrega']] };

function upcoming(db: Db, ids: Set<string>, today: Day): { e: CalEvent; day: Day }[] {
  const out: { e: CalEvent; day: Day }[] = [];
  for (let n = 0; n < 30 && out.length < 6; n++) for (const e of eventsOn(db, addDays(today, n))) if (e.topicId && ids.has(e.topicId) && !out.some((x) => x.e.id === e.id)) out.push({ e, day: addDays(today, n) });
  return out;
}
const taskItems = (db: Db, ids: Set<string>, today: Day) => all(db, 'task').filter((t) => t.topicId && ids.has(t.topicId) && isLive(t)).map((t) => nextItem(db, t, today)).filter((i) => !!i).sort((a, b) => (a.task.deadline ?? a.day ?? '9').localeCompare(b.task.deadline ?? b.day ?? '9'));

export function Topicos({ sphere }: { sphere: Sphere }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const { today } = useNow();
  const [text, set] = useState('');
  const [type, setType] = useState<TopicType>(TYPES[sphere][0][0]);
  const list = all(db, 'topic').filter((t) => t.sphere === sphere).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const ids = new Set(list.map((t) => t.id));
  const items = taskItems(db, ids, today);
  const events = upcoming(db, ids, today);
  const add = (e: FormEvent) => { e.preventDefault(); if (!text.trim()) return; store.run((_, c) => [{ ...c.base(), kind: 'topic', sphere, type, name: text.trim(), status: 'open', stages: [] } as Topic], 'Criado'); set(''); };
  const row = (t: Topic) => <li key={t.id} className="row"><Link className="row-main" to={`${PATH[sphere]}/${t.id}`}><b>{t.name}</b><small>{[typeName(t), t.place].filter(Boolean).join(' · ')}</small></Link></li>;
  const open = list.filter((t) => t.status === 'open'), rest = list.filter((t) => t.status !== 'open');
  return (
    <>
      <PageTitle icon={sphere === 'study' ? 'estudos' : 'trabalho'} title={sphere === 'study' ? 'Estudos' : 'Trabalho'} />
      <Card><form className="stack tight" onSubmit={add}><Pick label="Tipo" value={type} options={TYPES[sphere]} onPick={(v) => v && setType(v)} /><div className="quick solo"><span aria-hidden="true">+</span><input aria-label="Nome" placeholder={sphere === 'study' ? 'Nome da matéria ou curso' : 'Nome do projeto ou vaga'} value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <Button kind="main" type="submit">Pôr</Button>}</div></form></Card>
      <div className="columns">
        {sphere === 'study' && <Revisar />}
        {open.length > 0 && <Card title="Em andamento" icon={sphere === 'study' ? 'estudos' : 'trabalho'}><ul className="rows">{open.map(row)}</ul></Card>}
        {items.length + events.length > 0 && <Card title="Próximas coisas" icon="agenda">{events.length > 0 && <Events list={events} onOpen={ui.event} today={today} />}{items.length > 0 && <TaskList items={items.slice(0, 8)} showDay />}</Card>}
        <Wins sphere={sphere} />
        {sphere === 'work' && <NextShift />}
      </div>
      {rest.length > 0 && <details className="card"><summary>Em pausa e concluídos ({rest.length})</summary><ul className="rows">{rest.map(row)}</ul></details>}
    </>
  );
}
/** Recado que só aparece em Hoje quando o próximo dia de trabalho começa. */
function NextShift() {
  const store = useStore();
  const s = useSettings();
  return <Card title="Para o próximo dia" icon="nota">
    {s.work ? <><AutoText multiline aria-label="Recado para o próximo dia de trabalho" placeholder="O que eu preciso lembrar quando começar" value={s.workNote?.text ?? ''} onSave={(v) => store.run((d, c) => A.saveSettings(d, c, { workNote: v.trim() ? { text: v.trim(), at: c.now } : undefined }))} /><p className="fine">Aparece em Hoje quando o horário de trabalho começar.</p></> : <p className="fine">Ponha seu horário de trabalho em <Link to="/ajustes">Ajustes</Link> para usar este recado.</p>}</Card>;
}
const Events = ({ list, onOpen, today }: { list: { e: CalEvent; day: Day }[]; onOpen: (id: string) => void; today: Day }) => <ul className="rows">{list.map(({ e, day }) => <li key={e.id} className="row"><button type="button" className="row-main" onClick={() => onOpen(e.id)}><b>{e.title}</b><small>{relativeDay(day, today)}{e.time ? ` às ${niceTime(e.time)}` : ''}</small></button></li>)}</ul>;
function Wins({ sphere, topicId }: { sphere: Sphere; topicId?: string }) {
  const db = useDb();
  const store = useStore();
  const { today } = useNow();
  const [text, set] = useState('');
  const list = all(db, 'win').filter((w) => w.sphere === sphere && (!topicId || w.topicId === topicId)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  return <Card title="Conquistas" icon="favorito">
    {list.length > 0 ? <ul className="rows">{list.slice(0, 20).map((w) => <li key={w.id} className="row"><div className="row-main"><b>{w.text}</b><small>{relativeDay(w.date, today)}</small></div><Button kind="text" className="mini" aria-label={`Apagar ${w.text}`} onClick={() => store.run((_, c) => A.remove(c, w), 'Apagada')}>×</Button></li>)}</ul> : <p className="fine blank">Algo que deu certo, mesmo pequeno.</p>}
    <form className="inline" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; store.run((_, c) => [{ ...c.base(), kind: 'win', sphere, topicId, text: text.trim(), date: c.today } as Win], 'Conquista guardada'); set(''); }}><input aria-label="Nova conquista" placeholder="O que deu certo?" value={text} onChange={(e) => set(e.target.value)} /><Button type="submit" disabled={!text.trim()}>Pôr</Button></form></Card>;
}
export function Topico({ sphere }: { sphere: Sphere }) {
  const { id = '' } = useParams();
  const db = useDb();
  const store = useStore();
  const patch = usePatch();
  const ui = useUi();
  const go = useNavigate();
  const { today } = useNow();
  const t = get(db, 'topic', id);
  if (!t) return <Empty icon="estudos">Isso não existe mais. <Link className="btn text" to={PATH[sphere]}>Voltar</Link></Empty>;
  const save = (f: Partial<Topic>, m?: string) => patch('topic', id, f, m);
  const ids = new Set([id]);
  const items = taskItems(db, ids, today);
  const done = all(db, 'task').filter((x) => x.topicId === id && x.status === 'done');
  const events = upcoming(db, ids, today);
  const notes = all(db, 'note').filter((n) => n.topicId === id);
  const tasks = new Set(all(db, 'task').filter((x) => x.topicId === id).map((x) => x.id));
  const focus = all(db, 'focus').filter((f) => f.taskId && tasks.has(f.taskId)).reduce((n, f) => n + f.minutes, 0);
  const link = t.link && /^https?:\/\//i.test(t.link) ? t.link : undefined;
  return (
    <>
      <p><Link className="btn text back" to={PATH[sphere]}>‹ {sphere === 'study' ? 'Estudos' : 'Trabalho'}</Link></p>
      <AutoText className="big title" aria-label="Nome" required value={t.name} onSave={(name) => save({ name })} />
      <p className="fine">{[typeName(t), t.place, focus > 0 && `${focus} min de foco`].filter(Boolean).join(' · ')}{link && <> · <a href={link} target="_blank" rel="noreferrer noopener">abrir link</a></>}</p>
      <div className="columns">
        <Card title={sphere === 'study' ? 'Trabalhos, provas e leituras' : 'Entregas'} icon="tarefas">{items.length ? <TaskList items={items} showDay /> : <p className="fine blank">Nada pendente aqui.</p>}
          <div className="actions">{WHAT[sphere].map(([what, n]) => <Button key={what} onClick={() => ui.capture({ to: 'task', topicId: id, what })}>+ {n}</Button>)}</div>
          {done.length > 0 && <p className="fine">{done.length === 1 ? '1 já feita' : `${done.length} já feitas`}</p>}</Card>
        <Card title={sphere === 'study' ? 'Aulas e encontros' : 'Reuniões'} icon="agenda">{events.length ? <Events list={events} onOpen={ui.event} today={today} /> : <p className="fine blank">Nada marcado.</p>}<Button onClick={() => ui.capture({ to: 'event', topicId: id })}>+ {sphere === 'study' ? 'Aula' : 'Reunião'}</Button></Card>
        <Card title={t.type === 'process' ? 'Fases' : 'Etapas'}><StepsEditor label="Etapa" steps={t.stages} onToggle={(s) => save({ stages: t.stages.map((x) => (x.id === s ? { ...x, done: !x.done } : x)) })} onChange={(stages) => save({ stages })} /></Card>
        <Card title="Anotações" icon="nota">{notes.map((n) => <AutoText key={n.id} multiline aria-label="Anotação" value={n.text} onSave={(text) => patch('note', n.id, { text })} />)}<Button onClick={() => store.run((_, c) => [{ ...A.newNote(c, ''), topicId: id }])}>+ Anotação</Button></Card>
        {sphere === 'study' && <CartoesDe topicId={id} />}
        <Wins sphere={sphere} topicId={id} />
      </div>
      <details className="card"><summary>Mais opções</summary><div className="stack">
        <Field label="Tipo">{() => <Pick label="Tipo" value={t.type} options={TYPES[sphere]} onPick={(type) => type && save({ type })} />}</Field>
        <Field label={sphere === 'study' ? 'Onde ou com quem' : 'Empresa ou equipe'}>{(x) => <AutoText id={x} value={t.place ?? ''} onSave={(v) => save({ place: v.trim() || undefined })} />}</Field>
        <Field label="Link ou documento">{(x) => <AutoText id={x} inputMode="url" placeholder="https://" value={t.link ?? ''} onSave={(v) => save({ link: v.trim() ? (/^[a-z]+:/i.test(v.trim()) ? v.trim() : `https://${v.trim()}`) : undefined })} />}</Field>
      </div></details>
      <div className="actions">
        {t.status === 'open' ? <><Button onClick={() => save({ status: 'done' }, 'Concluído')}>Concluir</Button><Button onClick={() => save({ status: 'paused' }, 'Em pausa')}>Pausar</Button></> : <Button kind="main" onClick={() => save({ status: 'open' }, 'De volta')}>Retomar</Button>}
        <Button kind="text" onClick={() => { store.run((_, c) => A.remove(c, t), 'Apagado. As tarefas continuam.'); go(PATH[sphere]); }}>Apagar</Button>
      </div>
    </>
  );
}
