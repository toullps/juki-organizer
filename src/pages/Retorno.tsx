import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as A from '../core/actions';
import { relativeDay } from '../core/dates';
import { setGoalStatus } from '../core/goals';
import { all } from '../core/model';
import { habits, leftBehind } from '../core/items';
import { useDb, useNow, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card, Check, Empty } from '../ui/kit';
import { PageTitle } from './parts';

type Fate = 'keep' | 'undated' | 'archive';
/** Nada muda até tocar em "Aplicar", e o aviso final permite desfazer tudo de uma vez. */
export function Retorno() {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const go = useNavigate();
  const { today } = useNow();
  const [fate, setFate] = useState<Record<string, Fate>>({});
  const items = leftBehind(db, today);
  const goals = all(db, 'goal').filter((g) => g.status === 'open');
  const paused = habits(db).filter((h) => h.paused);
  const of = (k: string): Fate => fate[k] ?? 'keep';
  const plan = new Map(A.spread(db, today, items.filter((i) => of(i.key) === 'keep')).map((p) => [p.item.key, p.to]));
  const apply = () => {
    store.run((d, c) => items.flatMap((i) => (of(i.key) === 'archive' ? A.setTaskStatus(i.task, 'archived')
      : A.moveItem(d, c, i, of(i.key) === 'undated' ? undefined : plan.get(i.key)).map((r) => (r.kind === 'task' && r.deadline && r.deadline < today ? { ...r, deadline: undefined } : r)))), 'Tudo reorganizado');
    store.welcomeBack();
    go('/');
  };
  return (
    <>
      <PageTitle icon="xicara" title="Rever com calma" />
      {items.length ? <>
        <p className="lead">Veja o que ainda importa. Sugeri um dia para cada coisa, com no máximo duas por dia.</p>
        <Card><ul className="rows">{items.map((i) => { const f = of(i.key); return (
          <li key={i.key} className="row review"><button type="button" className="row-main" onClick={() => ui.task(i.key)}><b>{i.task.title}</b><small>{f === 'keep' ? `vai para ${relativeDay(plan.get(i.key) ?? today, today)}` : f === 'undated' ? 'fica sem data' : 'vai para o arquivo'}</small></button>
            <div className="pick" role="group" aria-label={`O que fazer com ${i.task.title}`}>{([['keep', 'Remarcar'], ['undated', 'Sem data'], ['archive', 'Arquivar']] as [Fate, string][]).map(([v, n]) => <button type="button" key={v} aria-pressed={f === v} onClick={() => setFate({ ...fate, [i.key]: v })}>{n}</button>)}</div></li>); })}</ul></Card>
        <div className="actions"><Button kind="main" onClick={apply}>Aplicar</Button><Button kind="text" onClick={() => go('/')}>Deixar como está</Button></div>
      </> : <Empty icon="morango">Nada para rever. Pode seguir do ponto em que está.</Empty>}
      {goals.length > 0 && <Card title="Suas metas ainda combinam com você?"><ul className="rows">{goals.map((g) => <li key={g.id} className="row"><b className="grow">{g.name}</b><Button kind="text" className="mini" aria-label={`Pausar ${g.name}`} onClick={() => store.run((d, c) => setGoalStatus(d, c, g, 'paused'), 'Em pausa. Nada se perde')}>pausar</Button><Link className="btn text" to={`/metas/${g.id}`}>abrir</Link></li>)}</ul></Card>}
      {paused.length > 0 && <Card title="Hábitos em pausa"><ul className="rows">{paused.map((h) => <li key={h.id} className="row"><Check on={false} label={`Retomar ${h.name}`} onClick={() => store.run(() => [{ ...h, paused: false }], 'Hábito retomado')} /><b>{h.name}</b></li>)}</ul></Card>}
    </>
  );
}
