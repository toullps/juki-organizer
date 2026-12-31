import { useState, type FormEvent, type ReactNode } from 'react';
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

const hello = (time: string) => (time < '05:00' ? 'Boa madrugada' : time < '12:00' ? 'Bom dia' : time < '18:00' ? 'Boa tarde' : 'Boa noite');
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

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
  const [minutes, setMinutes] = useState<number>();
  const full = mode === 'complete';
  const dark = s.theme === 'dark' || (s.theme === 'auto' && (time >= '18:00' || time < '06:00'));
  const projects = all(db, 'project').filter((p) => p.status === 'open').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3);
  const extra = overload(db, today);
  const total = list.length + care.length;
  const did = list.filter((i) => i.done).length + care.filter((h) => habitCounts(logOf(db, h.id, today))).length;
  return (
    <>
      {away >= 4 && (
        <Card className="soft"><div className="spot-row"><Icon name="xicara" scale={4} /><div className="grow"><h2>Que bom te ver por aqui</h2><p>Nada se perdeu. Quer escolher junto o que ainda importa?</p></div>
          <div className="actions"><Link className="btn main" to="/retorno">Rever com calma</Link><Button kind="text" onClick={store.welcomeBack}>Agora não</Button></div></div></Card>
      )}
      <div className="hero" {...topPhoto}>
        <div className="hero-tools">
          <Link to="/busca" className="icon-btn" aria-label="Buscar"><Icon name="busca" /></Link>
          <button type="button" className="icon-btn" aria-label={dark ? 'Usar tema claro' : 'Usar tema escuro'} onClick={() => store.run((d, c) => A.saveSettings(d, c, { theme: dark ? 'light' : 'dark' }))}><Icon name={dark ? 'dia' : 'lua'} /></button>
        </div>
      </div>
      <header className="day-title">
        <span className={`emblem ${topPhoto['data-photo'] ? 'photo-on' : ''}`} aria-hidden="true"><LineBow className="" /></span>
        <h1>{cap(longDay(today))}</h1><p>{hello(time)}{s.name ? `, ${s.name}` : ''}. Um passo de cada vez.</p>
      </header>
      <Waiting />
      <div className="props">
        <Now energy={energy} mode={mode} minutes={minutes} setMinutes={setMinutes} />
        {(next || bill || deadlines.length > 0) && <div className="prop c-next"><span><Icon name="agenda" />Vem aí</span><div>
          {next && <button type="button" className="soon" onClick={() => ui.event(next.event.id)}>{next.event.title}<small>{relativeDay(next.day, today)}{next.event.time ? ` às ${niceTime(next.event.time)}` : ''}</small></button>}
          {bill && <Link to="/dinheiro" className="soon">{bill.title}<small>vence {relativeDay(bill.date, today)}, {brl(bill.cents)}</small></Link>}
          {deadlines.map((t) => <button type="button" className="soon" key={t.id} onClick={() => ui.task(t.id)}>{t.title}<small>prazo {relativeDay(t.deadline!, today)}</small></button>)}
        </div></div>}
      </div>
      <Spot key={minutes ?? 0} energy={energy} minutes={minutes} />
      <Card className="c-list" title="Hoje" action={list.length > 3 && mode !== 'light' ? <Button kind="text" onClick={() => setAll(!allTasks)}>{allTasks ? 'ver só 3' : `ver as ${list.length}`}</Button> : <Link className="btn text" to="/tarefas">ver tudo</Link>}>
        {shown.length ? <TaskList items={shown} star={allTasks} tag /> : list.length > 0 && <p className="fine">Nada leve marcado para hoje. Tudo bem parar por aqui.</p>}
        <QuickAdd today={today} />
        {extra > 0 && mode === 'complete' && <p className="fine">Hoje parece cheio. Se quiser, <Link to="/tarefas">mude algo de dia</Link>.</p>}
      </Card>
      {mode !== 'essential' && <div className="pair">
        {care.length > 0 && <Card className="c-care" title="Cuidados" action={<Link to="/habitos" className="btn text">ver tudo</Link>}>
          {careShown.length ? <HabitWeek list={careShown.slice(0, 6)} today={today} /> : <p className="fine">Hoje pode ficar para depois.</p>}
        </Card>}
        {full && projects.length > 0 && !s.hidden.includes('projetos') && <Card className="c-project" title="Projetos" action={<Link to="/projetos" className="btn text">ver tudo</Link>}>
          <ul className="rows">{projects.map((p) => { const n = projectProgress(db, p.id); return <li className="row" key={p.id}><Icon name="projetos" /><Link className="row-main flat" to={`/projetos/${p.id}`}><b>{p.name}</b><span><small>{n.total ? `${n.done} de ${n.total}` : 'sem partes ainda'}</small></span></Link></li>; })}</ul>
        </Card>}
      </div>}
      {s.showProgress && total > 0 && mode !== 'light' && <p className="fine center">{did} de {total} feitas hoje, {longDay(today)}</p>}
      {s.showOverdue && taskView(db, 'review', today).length > 0 && <p className="fine center"><Link to="/retorno">{taskView(db, 'review', today).length} para rever</Link></p>}
      {today < '2027-01-01' && s.game && <p className="fine center">XP e pontos começam em {shortDay('2027-01-01')}</p>}
    </>
  );
}

const MODES: [Mode, string][] = [['complete', 'Tudo'], ['essential', 'Essencial'], ['light', 'Leve']];
const TIMES: [number, string][] = [[5, '5 min'], [15, '15 min'], [30, '30 min'], [60, '1 h']];
const ENERGY: [Energy, string][] = [[1, 'Baixa'], [2, 'Média'], [3, 'Alta']];
/** Como a pessoa está agora: três etiquetas, e cada uma abre só as suas opções. */
function Now({ energy, mode, minutes, setMinutes }: { energy: Energy; mode: Mode; minutes?: number; setMinutes: (m?: number) => void }) {
  const store = useStore();
  const [open, set] = useState<'energy' | 'time' | 'mode'>();
  const name = <T,>(list: [T, string][], v: T) => list.find(([k]) => k === v)?.[1] ?? '';
  const pill = (id: 'energy' | 'time' | 'mode', tone: string, text: ReactNode) => <button type="button" className="pill" aria-expanded={open === id} onClick={() => set(open === id ? undefined : id)}><span className={`tag ${tone}`}>{text}</span></button>;
  return (
    <div className="prop"><span><Icon name="energia" />Agora</span><div>
      {pill('energy', 't3', `Energia ${name(ENERGY, energy).toLowerCase()}`)}{pill('time', 't1', minutes ? `Tenho ${name(TIMES, minutes)}` : 'Sem pressa')}{pill('mode', 't5', `Ver ${name(MODES, mode).toLowerCase()}`)}
      {open === 'energy' && <Pick label="Minha energia agora" value={energy} options={ENERGY} onPick={(e) => { store.run((d, c) => A.setDay(d, c, { energy: e as Energy })); set(undefined); }} />}
      {open === 'time' && <Pick label="Tempo disponível" clearable value={minutes} options={TIMES} onPick={(m) => { setMinutes(m); set(undefined); }} />}
      {open === 'mode' && <Pick label="Quanto mostrar" value={mode} options={MODES} onPick={(m) => { store.run((d, c) => A.setDay(d, c, { mode: m })); set(undefined); }} />}
    </div></div>
  );
}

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

function Spot({ energy, minutes }: { energy: Energy; minutes?: number }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const go = useNavigate();
  const { today, time } = useNow();
  const [skipped, skip] = useState<string[]>([]);
  const [fun, setFun] = useState(false);
  const [anyway, setAnyway] = useState(false);
  const busy = busyNow(db, { today, time });
  const options = suggest(db, { today, time, energy, minutes });
  // Depois de passar por todas, a volta recomeça.
  const left = options.filter((o) => !skipped.includes(o.key));
  const s: Suggestion | undefined = left[0] ?? options[0];
  if (busy && !anyway) return <section className="spot" aria-live="polite"><Icon name="relogio" /><div className="grow"><h3>Agora é hora de {busy.toLowerCase()}</h3></div><Button kind="text" onClick={() => setAnyway(true)}>Ver sugestões mesmo assim</Button></section>;
  return (
    <section className="spot" aria-live="polite">
      {s ? <>
        <Icon name="seta" />
        <div className="grow"><h3>Comece por: <span>{s.title}</span></h3>{s.step && <p>{s.type === 'habit' ? `${s.step} já conta` : `Primeiro, ${s.step}`}</p>}</div>
        <div className="actions">
          {options.length > 1 && <Button kind="text" onClick={() => skip(left.length > 1 ? [...skipped, s.key] : [])}>Ver outra</Button>}
          {s.type === 'task'
            ? <Button kind="main" onClick={() => go(`/foco/${encodeURIComponent(s.item.key)}`)}>Começar</Button>
            : <Button kind="main" onClick={() => store.run((d, c) => A.setHabit(d, c, s.habit, today, s.habit.target ? 'minimum' : 'full', s.habit.target ? (logOf(d, s.habit.id, today)?.amount ?? 0) + 1 : undefined), 'Feito! Conta igual')}>Já fiz</Button>}
        </div>
      </> : <>
        <Icon name="xicara" />
        <div className="grow"><h3>{all(db, 'task').length ? 'Pode descansar' : 'O que está na sua cabeça?'}</h3><p>{minutes || energy < 3 ? 'Nada combina com esse momento.' : 'Tudo tranquilo por aqui.'}</p></div>
        <div className="actions">{all(db, 'media').some((m) => m.status !== 'done') && <Button kind="text" onClick={() => setFun(true)}>Algo para relaxar</Button>}<Button kind="main" onClick={() => ui.capture()}>Anotar algo</Button></div>{fun && <Chooser onClose={() => setFun(false)} />}
      </>}
    </section>
  );
}
