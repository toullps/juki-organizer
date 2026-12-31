import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as A from '../core/actions';
import { longDay, niceTime, relativeDay, shortDay } from '../core/dates';
import { habitCounts, habitsOn, itemsOn, logOf, nextEvent, taskView } from '../core/items';
import { all, get, type Energy, type Mode } from '../core/model';
import { busyNow, defaultEnergy, overload, suggest, type Suggestion } from '../core/suggest';
import { useDb, useNow, useSettings, useSnap, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card, Icon, Oval, Pick } from '../ui/kit';
import { HabitRow, TaskList } from './parts';

export function Hoje() {
  const db = useDb();
  const store = useStore();
  const { away } = useSnap();
  const ui = useUi();
  const s = useSettings();
  const { today, time } = useNow();
  const [allTasks, setAll] = useState(false);
  const state = get(db, 'day', A.dayId(today));
  const energy = state?.energy ?? defaultEnergy(time);
  const mode = state?.mode ?? 'complete';
  const list = itemsOn(db, today);
  const open = list.filter((i) => !i.done);
  const light = mode === 'light' ? open.filter((i) => (i.task.energy ?? 1) === 1 && (i.task.minutes ?? 15) <= 15 || i.task.priority === 1) : open;
  const top = A.topThree(db, today).filter((i) => mode !== 'light' || light.some((l) => l.key === i.key));
  const shown = allTasks ? list : top;
  const care = habitsOn(db, today);
  const careShown = mode === 'light' ? care.filter((h) => h.minimum || habitCounts(logOf(db, h.id, today))) : care;
  const next = nextEvent(db, today, time);
  const deadlines = all(db, 'task').filter((t) => (t.status === 'open' || t.status === 'doing') && t.deadline && t.deadline >= today && t.date !== today).sort((a, b) => a.deadline!.localeCompare(b.deadline!)).slice(0, 2);
  const extra = overload(db, today);
  const total = list.length + care.length;
  const did = list.filter((i) => i.done).length + care.filter((h) => habitCounts(logOf(db, h.id, today))).length;
  return (
    <>
      {away >= 4 && (
        <Card className="soft"><div className="spot-row"><Icon name="xicara" scale={4} /><div className="grow"><h2>Que bom te ver por aqui</h2><p>Nada se perdeu. Quer escolher junto o que ainda importa?</p></div>
          <div className="actions"><Link className="btn main" to="/retorno">Rever com calma</Link><Button kind="text" onClick={store.welcomeBack}>Agora não</Button></div></div></Card>
      )}
      <div className="day-bar">
        <div><span>Energia</span><Pick label="Minha energia agora" value={energy} options={[[1, 'Baixa'], [2, 'Média'], [3, 'Alta']]} onPick={(e) => store.run((d, c) => A.setDay(d, c, { energy: e as Energy }))} /></div>
        <div><span>Mostrar</span><Pick label="Quanto mostrar" value={mode} options={[['complete', 'Tudo'], ['essential', 'Essencial'], ['light', 'Leve']] as [Mode, string][]} onPick={(m) => store.run((d, c) => A.setDay(d, c, { mode: m }))} /></div>
      </div>
      <div className="collage">
        <section className="page-left">
          <Title word="Prioridades" script="de hoje" />
          {shown.length ? <TaskList items={shown} star={allTasks} /> : <p className="fine">{list.length ? 'Nada leve marcado para hoje. Tudo bem parar por aqui.' : 'Nada marcado para hoje.'}</p>}
          {extra > 0 && mode === 'complete' && <p className="note">Hoje parece cheio. Se quiser, <Link to="/tarefas">mude algo de dia</Link>.</p>}
          {list.length > 3 && mode !== 'light' && <Button kind="text" onClick={() => setAll(!allTasks)}>{allTasks ? 'ver só 3' : `ver as ${list.length}`}</Button>}
          {!shown.length && !list.length && <Button onClick={() => ui.capture({ to: 'task', date: today })}>+ Tarefa para hoje</Button>}
        </section>
        <Spot energy={energy} />
        <section className="page-right">
          {mode !== 'essential' && <>
            <Title word="Cuidados" script="comigo" />
            {careShown.length ? <ul className="rows">{careShown.slice(0, 4).map((h) => <HabitRow key={h.id} habit={h} date={today} />)}</ul> : <p className="fine">{care.length ? 'Hoje pode ficar para depois.' : 'Nenhum cuidado para hoje.'}</p>}
            {careShown.length !== 0 && <Link to="/habitos" className="btn text">{careShown.length > 4 ? `ver os ${careShown.length}` : 'ver tudo'}</Link>}
          </>}
        </section>
      </div>
      {(next || deadlines.length > 0) && (
        <section className="soon"><Title word="Vem aí" script="em breve" />
          <ul>
            {next && <li><button type="button" className="row-main" onClick={() => ui.event(next.event.id)}><b>{next.event.title}</b><small>{relativeDay(next.day, today)}{next.event.time ? ` às ${niceTime(next.event.time)}` : ''}</small></button></li>}
            {deadlines.map((t) => <li key={t.id}><button type="button" className="row-main" onClick={() => ui.task(t.id)}><b>{t.title}</b><small>prazo {relativeDay(t.deadline!, today)}</small></button></li>)}
          </ul>
        </section>
      )}
      {s.showProgress && total > 0 && mode !== 'light' && <p className="fine center">{did} de {total} feitas hoje, {longDay(today)}</p>}
      {s.showOverdue && taskView(db, 'review', today).length > 0 && <p className="fine center"><Link to="/retorno">{taskView(db, 'review', today).length} para rever</Link></p>}
      {today < '2027-01-01' && s.game && <p className="fine center">XP e pontos começam em {shortDay('2027-01-01')}</p>}
    </>
  );
}

const Title = ({ word, script }: { word: string; script: string }) => <h2 className="title"><span>{word}</span> <i>{script}</i></h2>;

function Spot({ energy }: { energy: Energy }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const go = useNavigate();
  const { today, time } = useNow();
  const [minutes, setMinutes] = useState<number>();
  const [skipped, skip] = useState<string[]>([]);
  const [anyway, setAnyway] = useState(false);
  const busy = busyNow(db, { today, time });
  const options = suggest(db, { today, time, energy, minutes });
  // Depois de passar por todas, a volta recomeça.
  const left = options.filter((o) => !skipped.includes(o.key));
  const s: Suggestion | undefined = left[0] ?? options[0];
  if (busy && !anyway) return <Oval><p>agora é hora de</p><h2>{busy}</h2><Button kind="text" onClick={() => setAnyway(true)}>ver sugestões mesmo assim</Button></Oval>;
  return (
    <Oval>
      {s ? <>
        <p>que tal começar por aqui?</p>
        <h2>{s.title}</h2>
        {s.step && <p className="lead">{s.type === 'habit' ? `${s.step} já conta` : `primeiro, ${s.step}`}</p>}
        <div className="actions">
          {s.type === 'task'
            ? <Button kind="main" onClick={() => go(`/foco/${encodeURIComponent(s.item.key)}`)}>começar</Button>
            : <Button kind="main" onClick={() => store.run((d, c) => A.setHabit(d, c, s.habit, today, s.habit.target ? 'minimum' : 'full', s.habit.target ? (logOf(d, s.habit.id, today)?.amount ?? 0) + 1 : undefined), 'Feito! Conta igual')}>já fiz</Button>}
          {options.length > 1 && <Button kind="text" onClick={() => skip(left.length > 1 ? [...skipped, s.key] : [])}>ver outra</Button>}
        </div>
      </> : <>
        <p>{minutes || energy < 3 ? 'nada combina com esse momento' : 'tudo tranquilo por aqui'}</p>
        <h2>{all(db, 'task').length ? 'Pode descansar' : 'O que está na sua cabeça?'}</h2>
        <div className="actions"><Button kind="main" onClick={() => ui.capture()}>anotar algo</Button></div>
      </>}
      <div className="spot-time"><span>tenho</span><Pick label="Tempo disponível" clearable value={minutes} options={[[5, '5 min'], [15, '15 min'], [30, '30 min'], [60, '1 h']]} onPick={(m) => { setMinutes(m); skip([]); }} /></div>
    </Oval>
  );
}
