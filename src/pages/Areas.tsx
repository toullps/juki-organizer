import { Link, useParams } from 'react-router-dom';
import { habits, isLive, nextItem } from '../core/items';
import { nextInArea } from '../core/daily';
import { all } from '../core/model';
import { useDb, useNow, useSettings } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card, Empty } from '../ui/kit';
import { GoalRow } from './Metas';
import { PageTitle, TaskList } from './parts';

export function Areas() {
  const db = useDb();
  const { areas } = useSettings();
  const { today } = useNow();
  const next = (a: string) => nextInArea(db, a, today)?.title;
  const count = (a: string) => all(db, 'task').filter((t) => t.area === a && isLive(t)).length + all(db, 'project').filter((p) => p.area === a && p.status === 'open').length + all(db, 'goal').filter((g) => g.area === a && g.status === 'open').length + habits(db).filter((h) => h.area === a).length;
  return <><PageTitle icon="areas" title="Áreas da vida" /><div className="tiles">{areas.map((a) => <Link key={a} className="card" to={`/areas/${encodeURIComponent(a)}`}><b>{a}</b><small>{count(a) === 1 ? '1 coisa' : count(a) ? `${count(a)} coisas` : 'vazia'}</small>{next(a) && <span className="tile-next">{next(a)}</span>}</Link>)}</div><p className="fine center">Para mudar os nomes, vá em <Link className="btn text" to="/ajustes">Ajustes</Link></p></>;
}
const SHORT: Record<string, [string, string]> = { Finanças: ['/dinheiro', 'Dinheiro'], Lazer: ['/biblioteca', 'Biblioteca'], Casa: ['/casa', 'Casa'], Trabalho: ['/trabalho', 'Trabalho'], Estudos: ['/estudos', 'Estudos'] };
export function Area() {
  const { name = '' } = useParams();
  const db = useDb();
  const ui = useUi();
  const { today } = useNow();
  const goals = all(db, 'goal').filter((g) => g.area === name && g.status === 'open');
  const projects = all(db, 'project').filter((p) => p.area === name && (p.status === 'open' || p.status === 'paused'));
  const tasks = all(db, 'task').filter((t) => t.area === name && isLive(t)).map((t) => nextItem(db, t, today)).filter((i) => !!i).sort((a, b) => (a.day ?? '9').localeCompare(b.day ?? '9'));
  const care = habits(db).filter((h) => h.area === name);
  const short = SHORT[name], next = nextInArea(db, name, today);
  const open = () => (next?.item ? ui.task(next.item.key) : next?.habit ? ui.habit(next.habit.id) : undefined);
  return (
    <>
      <p><Link className="btn text back" to="/areas">‹ Áreas</Link></p>
      <PageTitle icon="areas" title={name}><Button kind="main" onClick={() => ui.capture({ to: 'task', area: name })}>+ Tarefa</Button></PageTitle>
      {short && <p><Link className="btn" to={short[0]}>Abrir {short[1]}</Link></p>}
      {!goals.length && !projects.length && !tasks.length && !care.length && <Empty icon="areas">Nada nesta área ainda. Metas, projetos, tarefas e hábitos podem apontar para ela.</Empty>}
      {next && <p className="note">Um próximo passo: {next.project ? <Link to={`/projetos/${next.project.id}`}>{next.title}</Link> : <Button kind="text" onClick={open}>{next.title}</Button>}</p>}
      <div className="columns">
        {goals.length > 0 && <Card title="Metas" icon="meta"><ul className="rows">{goals.map((g) => <GoalRow key={g.id} g={g} />)}</ul></Card>}
        {projects.length > 0 && <Card title="Projetos" icon="projetos"><ul className="rows">{projects.map((p) => <li key={p.id} className="row"><Link className="row-main" to={`/projetos/${p.id}`}><b>{p.name}</b></Link></li>)}</ul></Card>}
        {tasks.length > 0 && <Card title="Tarefas" icon="tarefas"><TaskList items={tasks.slice(0, 12)} showDay /></Card>}
        {care.length > 0 && <Card title="Hábitos" icon="habitos"><ul className="rows">{care.map((h) => <li key={h.id} className="row"><button type="button" className="row-main" onClick={() => ui.habit(h.id)}><b>{h.name}</b></button></li>)}</ul></Card>}
      </div>
    </>
  );
}
