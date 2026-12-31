import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as A from '../core/actions';
import { parseCapture } from '../core/capture';
import { addDays, longDay, niceTime, relativeDay, shortDay, weekday, WEEKDAYS, type Day } from '../core/dates';
import { eventsOn, habitCounts, habitsOn, itemsOn, logOf, nextEvent, taskView } from '../core/items';
import { all, get, type Energy, type Mode } from '../core/model';
import { busyNow, defaultEnergy, overload, suggest, type Suggestion } from '../core/suggest';
import { useDb, useNow, useSettings, useSnap, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card, Icon, Pick } from '../ui/kit';
import { HabitRow, TaskList } from './parts';

const hello = (time: string) => (time < '05:00' ? 'Boa madrugada' : time < '12:00' ? 'Bom dia' : time < '18:00' ? 'Boa tarde' : 'Boa noite');

export function Hoje() {
  const db = useDb();
  const store = useStore();
  const { away } = useSnap();
  const ui = useUi();
  const s = useSettings();
  const { today, time } = useNow();
  const [allTasks, setAll] = useState(false);
  const [picked, pick] = useState<Day>();
  const day = picked ?? today;
  const now = day === today;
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
      <header className="hello"><h1>{hello(time)}{s.name ? `, ${s.name}` : ''}</h1><p>{longDay(today)}</p></header>
      <Week today={today} day={day} onPick={(d) => pick(d === today ? undefined : d)} />
      <div className="desk">
        <section className="sheet-list" aria-label={now ? 'Tarefas de hoje' : `Tarefas de ${longDay(day)}`}>
          <header><h2>{now ? 'Tarefas de hoje' : longDay(day)}</h2>{now ? list.length > 3 && mode !== 'light' && <Button kind="text" onClick={() => setAll(!allTasks)}>{allTasks ? 'ver só 3' : `ver as ${list.length}`}</Button> : <Button kind="text" onClick={() => pick(undefined)}>voltar para hoje</Button>}</header>
          <QuickAdd day={day} today={today} />
          {now
            ? shown.length ? <TaskList items={shown} star={allTasks} /> : <p className="fine blank">{list.length ? 'Nada leve marcado para hoje. Tudo bem parar por aqui.' : 'Nada marcado para hoje.'}</p>
            : itemsOn(db, day).length ? <TaskList items={itemsOn(db, day)} /> : <p className="fine blank">Nada marcado para esse dia.</p>}
          {now && extra > 0 && mode === 'complete' && <p className="note">Hoje parece cheio. Se quiser, <Link to="/tarefas">mude algo de dia</Link>.</p>}
          {!now && eventsOn(db, day).length > 0 && <><header><h2>Compromissos</h2></header><ul className="rows">{eventsOn(db, day).map((e) => <li className="row" key={e.id}><Icon name="agenda" /><button type="button" className="row-main" onClick={() => ui.event(e.id)}><b>{e.title}</b>{e.time && <small>{niceTime(e.time)}</small>}</button></li>)}</ul></>}
          {now && mode !== 'essential' && care.length > 0 && <>
            <header><h2>Cuidados</h2><Link to="/habitos" className="btn text">ver tudo</Link></header>
            {careShown.length ? <ul className="rows">{careShown.slice(0, 6).map((h) => <HabitRow key={h.id} habit={h} date={today} />)}</ul> : <p className="fine blank">Hoje pode ficar para depois.</p>}
          </>}
        </section>
        <div className="rail">
          <Spot energy={energy} />
          {(next || deadlines.length > 0) && (
            <Card title="Vem aí">
              <ul className="rows">
                {next && <li className="row"><button type="button" className="row-main" onClick={() => ui.event(next.event.id)}><b>{next.event.title}</b><small>{relativeDay(next.day, today)}{next.event.time ? ` às ${niceTime(next.event.time)}` : ''}</small></button></li>}
                {deadlines.map((t) => <li className="row" key={t.id}><button type="button" className="row-main" onClick={() => ui.task(t.id)}><b>{t.title}</b><small>prazo {relativeDay(t.deadline!, today)}</small></button></li>)}
              </ul>
            </Card>
          )}
          <Card title="Como estou">
            <div className="day-bar">
              <span>Energia</span><Pick label="Minha energia agora" value={energy} options={[[1, 'Baixa'], [2, 'Média'], [3, 'Alta']]} onPick={(e) => store.run((d, c) => A.setDay(d, c, { energy: e as Energy }))} />
              <span>Mostrar</span><Pick label="Quanto mostrar" value={mode} options={[['complete', 'Tudo'], ['essential', 'Essencial'], ['light', 'Leve']] as [Mode, string][]} onPick={(m) => store.run((d, c) => A.setDay(d, c, { mode: m }))} />
            </div>
          </Card>
        </div>
      </div>
      {s.showProgress && total > 0 && mode !== 'light' && <p className="fine center">{did} de {total} feitas hoje, {longDay(today)}</p>}
      {s.showOverdue && taskView(db, 'review', today).length > 0 && <p className="fine center"><Link to="/retorno">{taskView(db, 'review', today).length} para rever</Link></p>}
      {today < '2027-01-01' && s.game && <p className="fine center">XP e pontos começam em {shortDay('2027-01-01')}</p>}
    </>
  );
}

/** Sete dias com marca de quem tem algo; tocar mostra o dia na mesma lista. */
function Week({ today, day, onPick }: { today: Day; day: Day; onPick: (d: Day) => void }) {
  const db = useDb();
  const first = addDays(today, -weekday(today));
  return (
    <div className="strip" role="group" aria-label="Dias da semana">
      {Array.from({ length: 7 }, (_, n) => addDays(first, n)).map((d) => {
        const busy = itemsOn(db, d).some((i) => !i.done) || eventsOn(db, d).length > 0;
        return <button type="button" key={d} aria-pressed={d === day} aria-label={`${longDay(d)}${busy ? ', com algo marcado' : ''}`} className={d === today ? 'now' : ''} onClick={() => onPick(d)}><small>{WEEKDAYS[weekday(d)].slice(0, 3)}</small><b>{Number(d.slice(8))}</b><i className={busy ? 'busy' : ''} /></button>;
      })}
    </div>
  );
}
function QuickAdd({ day, today }: { day: Day; today: Day }) {
  const store = useStore();
  const [text, set] = useState('');
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const p = parseCapture(text, today);
    const date = p.date ?? day;
    store.run((_, c) => [A.newTask(c, p.title, { date, time: p.time })], date === day ? 'Tarefa criada' : `Tarefa criada para ${relativeDay(date, today)}`);
    set('');
  };
  return <form className="quick" onSubmit={add}><span aria-hidden="true">+</span><input aria-label="Nova tarefa" placeholder="Nova tarefa" enterKeyHint="done" value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <Button kind="main" type="submit">Pôr</Button>}</form>;
}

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
  if (busy && !anyway) return <section className="spot" aria-live="polite"><p>agora é hora de</p><h2>{busy}</h2><Button kind="text" onClick={() => setAnyway(true)}>ver sugestões mesmo assim</Button></section>;
  return (
    <section className="spot" aria-live="polite">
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
    </section>
  );
}
