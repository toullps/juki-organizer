import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as A from '../core/actions';
import { parseCapture } from '../core/capture';
import { addDays, longDay, niceTime, relativeDay, shortDay, weekday, WEEKDAYS, type Day } from '../core/dates';
import { habitCounts, habitsOn, itemsOn, logOf, nextEvent, projectProgress, taskView } from '../core/items';
import { brl, nextDue } from '../core/money';
import { all, get, type Energy, type Habit, type Mode } from '../core/model';
import { busyNow, defaultEnergy, overload, suggest, type Suggestion } from '../core/suggest';
import { useDb, useNow, useSettings, useSnap, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card, Icon, LineBow, Pick } from '../ui/kit';
import { usePhoto } from '../ui/photos';
import { Chooser } from './Biblioteca';
import { Waiting } from './Lembretes';
import { TaskList } from './parts';

const hello = (time: string) => (time < '05:00' ? 'boa madrugada' : time < '12:00' ? 'bom dia' : time < '18:00' ? 'boa tarde' : 'boa noite');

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
  const topPhoto = usePhoto('topo');
  const bill = s.hidden.includes('dinheiro') ? undefined : nextDue(db, today);
  const cardPhoto = usePhoto('cartao');
  const full = mode === 'complete';
  const dark = s.theme === 'dark' || (s.theme === 'auto' && (time >= '18:00' || time < '06:00'));
  const project = all(db, 'project').filter((p) => p.status === 'open').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const parts = project && projectProgress(db, project.id);
  const extra = overload(db, today);
  const total = list.length + care.length;
  const did = list.filter((i) => i.done).length + care.filter((h) => habitCounts(logOf(db, h.id, today))).length;
  return (
    <>
      {away >= 4 && (
        <Card className="soft"><div className="spot-row"><Icon name="xicara" scale={4} /><div className="grow"><h2>Que bom te ver por aqui</h2><p>Nada se perdeu. Quer escolher junto o que ainda importa?</p></div>
          <div className="actions"><Link className="btn main" to="/retorno">Rever com calma</Link><Button kind="text" onClick={store.welcomeBack}>Agora não</Button></div></div></Card>
      )}
      <header className="hero" {...topPhoto}>
        <LineBow className="hero-bow" />
        <div className="hero-tools">
          <Link to="/busca" aria-label="Buscar"><Icon name="busca" /></Link>
          <button type="button" aria-label={dark ? 'Usar tema claro' : 'Usar tema escuro'} onClick={() => store.run((d, c) => A.saveSettings(d, c, { theme: dark ? 'light' : 'dark' }))}><Icon name={dark ? 'dia' : 'lua'} /></button>
          <button type="button" aria-label="Anotar" onClick={() => ui.capture()}><Icon name="soma" /></button>
        </div>
        <div className="hero-hello"><h1>{hello(time)}{s.name ? `, ${s.name}` : ''} <Heart /></h1><p>um passo de cada vez.</p></div>
        <div className="hero-day"><span>{longDay(today)}</span><b>{time}</b></div>
      </header>
      <Waiting />
      <div className="desk">
        <Card className="c-list" title="Hoje" icon="tarefas" action={list.length > 3 && mode !== 'light' ? <Button kind="text" onClick={() => setAll(!allTasks)}>{allTasks ? 'ver só 3' : `ver as ${list.length}`}</Button> : <Link className="btn text" to="/tarefas">ver tudo →</Link>}>
          {shown.length ? <TaskList items={shown} star={allTasks} /> : <p className="fine blank">{list.length ? 'Nada leve marcado para hoje. Tudo bem parar por aqui.' : 'Nada marcado para hoje.'}</p>}
          {extra > 0 && mode === 'complete' && <p className="note">Hoje parece cheio. Se quiser, <Link to="/tarefas">mude algo de dia</Link>.</p>}
          <QuickAdd today={today} />
        </Card>
        {full && <section className="card c-photo" {...cardPhoto}><p>o mínimo<br />também conta</p><Heart /></section>}
        {mode !== 'essential' && care.length > 0 && <Card className="c-care" title="Cuidados" icon="habitos" action={<Link to="/habitos" className="btn text">ver tudo →</Link>}>
          {careShown.length ? <HabitWeek list={careShown.slice(0, 6)} today={today} /> : <p className="fine blank">Hoje pode ficar para depois.</p>}
          <LineBow />
        </Card>}
        <Card className="c-start" title="Comece por aqui" icon="sol">
          <Spot energy={energy} />
          <details><summary>Como estou agora</summary>
            <div className="day-bar">
              <span>Energia</span><Pick label="Minha energia agora" value={energy} options={[[1, 'Baixa'], [2, 'Média'], [3, 'Alta']]} onPick={(e) => store.run((d, c) => A.setDay(d, c, { energy: e as Energy }))} />
              <span>Mostrar</span><Pick label="Quanto mostrar" value={mode} options={[['complete', 'Tudo'], ['essential', 'Essencial'], ['light', 'Leve']] as [Mode, string][]} onPick={(m) => store.run((d, c) => A.setDay(d, c, { mode: m }))} />
            </div>
          </details>
        </Card>
        {full && !s.hidden.includes('projetos') && <Card className="c-project" title="Projeto atual" icon="projetos" action={<Link to="/projetos" className="btn text">ver tudo →</Link>}>
          {project && parts ? <Link className="row-main" to={`/projetos/${project.id}`}><b>{project.name}</b><small>{parts.total ? `${parts.done} de ${parts.total} partes` : 'sem partes ainda'}</small>{parts.total > 0 && <span className="bar"><i style={{ width: `${(parts.done / parts.total) * 100}%` }} /></span>}</Link>
            : <><p className="fine">Um projeto pode começar só com o nome.</p><Button onClick={() => ui.capture({ to: 'project' })}>+ Projeto</Button></>}
          <LineBow />
        </Card>}
        <Card className="c-next" title="Vem aí" icon="agenda" action={<Link to="/agenda" className="btn text">ver tudo →</Link>}>
          {next || bill || deadlines.length > 0 ? <ul className="rows">
            {next && <li className="row"><button type="button" className="row-main" onClick={() => ui.event(next.event.id)}><b>{next.event.title}</b><small>{relativeDay(next.day, today)}{next.event.time ? ` às ${niceTime(next.event.time)}` : ''}</small></button></li>}
            {bill && <li className="row"><Link to="/dinheiro" className="row-main"><b>{bill.title}</b><small>vence {relativeDay(bill.date, today)}, {brl(bill.cents)}</small></Link></li>}
            {deadlines.map((t) => <li className="row" key={t.id}><button type="button" className="row-main" onClick={() => ui.task(t.id)}><b>{t.title}</b><small>prazo {relativeDay(t.deadline!, today)}</small></button></li>)}
          </ul> : <p className="fine">Nenhum compromisso marcado.</p>}
          <LineBow />
        </Card>
      </div>
      {s.showProgress && total > 0 && mode !== 'light' && <p className="fine center">{did} de {total} feitas hoje, {longDay(today)}</p>}
      {s.showOverdue && taskView(db, 'review', today).length > 0 && <p className="fine center"><Link to="/retorno">{taskView(db, 'review', today).length} para rever</Link></p>}
      {today < '2027-01-01' && s.game && <p className="fine center">XP e pontos começam em {shortDay('2027-01-01')}</p>}
    </>
  );
}

const Heart = () => <svg className="heart" viewBox="0 0 24 22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M12 20C5 14.500 2 11 2 7a5 5 0 0 1 10-1.500A5 5 0 0 1 22 7c0 4-3 7.500-10 13Z" /></svg>;

/** A semana dos cuidados. Só hoje é tocável aqui; dias passados ficam na página de hábitos. */
function HabitWeek({ list, today }: { list: Habit[]; today: Day }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const days = Array.from({ length: 7 }, (_, n) => addDays(today, n - weekday(today)));
  return (
    <div className="hweek">
      <div className="hrow hhead" aria-hidden="true"><span />{days.map((d) => <small key={d} className={d === today ? 'now' : ''}>{WEEKDAYS[weekday(d)][0]}</small>)}</div>
      {list.map((h) => {
        const log = logOf(db, h.id, today);
        const on = habitCounts(log);
        const amount = log?.amount ?? 0;
        const tap = () => h.target
          ? store.run((d, c) => A.setHabitAmount(d, c, h, today, amount + 1), 'Anotado, já conta')
          : store.run((d, c) => A.setHabit(d, c, h, today, on ? 'none' : 'full'), on ? 'Desmarcado' : 'Feito! Conta igual');
        return (
          <div className="hrow" key={h.id}>
            <button type="button" className="row-main" onClick={() => ui.habit(h.id)}><b>{h.name}</b>{h.target ? <small>{amount} de {h.target} {h.unit}</small> : h.minimum && <small>{h.minimum}</small>}</button>
            {days.map((d) => d === today
              ? h.target ? <button type="button" key={d} className={`hday now ${on ? 'on' : ''}`} aria-label={`Mais ${h.unit ?? ''} em ${h.name}`} onClick={tap}><i>{on ? amount : '+'}</i></button>
                : <button type="button" key={d} className={`hday now ${on ? 'on' : ''}`} role="checkbox" aria-checked={on} aria-label={`${on ? 'Desmarcar' : 'Marcar'} ${h.name}`} onClick={tap}><i>{on ? '✓' : ''}</i></button>
              : <span key={d} className={`hday ${habitCounts(logOf(db, h.id, d)) ? 'on' : ''}`} aria-hidden="true"><i /></span>)}
          </div>);
      })}
    </div>
  );
}
function QuickAdd({ today }: { today: Day }) {
  const store = useStore();
  const [text, set] = useState('');
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const p = parseCapture(text, today);
    const date = p.date ?? today;
    store.run((_, c) => [A.newTask(c, p.title, { date, time: p.time })], date === today ? 'Tarefa criada' : `Tarefa criada para ${relativeDay(date, today)}`);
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
  const [fun, setFun] = useState(false);
  const [anyway, setAnyway] = useState(false);
  const busy = busyNow(db, { today, time });
  const options = suggest(db, { today, time, energy, minutes });
  // Depois de passar por todas, a volta recomeça.
  const left = options.filter((o) => !skipped.includes(o.key));
  const s: Suggestion | undefined = left[0] ?? options[0];
  if (busy && !anyway) return <div className="spot" aria-live="polite"><p>agora é hora de</p><h3>{busy}</h3><Button kind="text" onClick={() => setAnyway(true)}>ver sugestões mesmo assim</Button></div>;
  return (
    <div className="spot" aria-live="polite">
      {s ? <>
        <h3>{s.title}</h3>
        {s.step && <p className="lead">{s.type === 'habit' ? `${s.step} já conta` : `primeiro, ${s.step}`}</p>}
        <div className="actions">
          {s.type === 'task'
            ? <Button kind="main" onClick={() => go(`/foco/${encodeURIComponent(s.item.key)}`)}>começar</Button>
            : <Button kind="main" onClick={() => store.run((d, c) => A.setHabit(d, c, s.habit, today, s.habit.target ? 'minimum' : 'full', s.habit.target ? (logOf(d, s.habit.id, today)?.amount ?? 0) + 1 : undefined), 'Feito! Conta igual')}>já fiz</Button>}
          {options.length > 1 && <Button kind="text" onClick={() => skip(left.length > 1 ? [...skipped, s.key] : [])}>ver outra</Button>}
        </div>
      </> : <>
        <p>{minutes || energy < 3 ? 'nada combina com esse momento' : 'tudo tranquilo por aqui'}</p>
        <h3>{all(db, 'task').length ? 'Pode descansar' : 'O que está na sua cabeça?'}</h3>
        <div className="actions"><Button kind="main" onClick={() => ui.capture()}>anotar algo</Button>{all(db, 'media').some((m) => m.status !== 'done') && <Button kind="text" onClick={() => setFun(true)}>algo para relaxar</Button>}</div>{fun && <Chooser onClose={() => setFun(false)} />}
      </>}
      <div className="spot-time"><span>tenho</span><Pick label="Tempo disponível" clearable value={minutes} options={[[5, '5 min'], [15, '15 min'], [30, '30 min'], [60, '1 h']]} onPick={(m) => { setMinutes(m); skip([]); }} /></div>
    </div>
  );
}
