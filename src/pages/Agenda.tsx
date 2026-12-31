import { useState, type CSSProperties } from 'react';
import * as A from '../core/actions';
import { addDays, addMonths, daysBetween, longDay, MONTHS, monthStart, niceTime, range, weekday, shortDay, toDay, weekStart, WEEKDAYS, type Day } from '../core/dates';
import { deadlinesOn, eventsOn, habitsOn, itemsOn, projectDeadlinesOn, type TaskItem } from '../core/items';
import { releasesOn } from '../core/library';
import { brl, duesOn } from '../core/money';
import { all, get, type Db } from '../core/model';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Link, useNavigate } from 'react-router-dom';
import { AutoText, Button, Card, Check, Icon, type IconName } from '../ui/kit';
import { HabitRow, useTaskActions } from './parts';

type View = 'day' | 'week' | 'month' | 'year';
type Type = 'event' | 'task' | 'deadline' | 'bill' | 'media';
interface Entry { id: string; type: Type; title: string; time?: string; end?: string; done?: boolean; block?: boolean; item?: TaskItem; open: () => void }
const ICON: Record<Type, IconName> = { event: 'agenda', task: 'tarefas', deadline: 'meta', bill: 'moeda', media: 'biblioteca' };
const NAME: Record<Type, string> = { event: 'compromisso', task: 'tarefa', deadline: 'prazo', bill: 'conta', media: 'lançamento' };

/** Lê os registros originais; a agenda não guarda nada próprio. */
function entries(db: Db, day: Day, types: Type[], ui: ReturnType<typeof useUi>, go: (to: string) => void, today: Day): Entry[] {
  const out: Entry[] = [];
  if (types.includes('event')) for (const e of eventsOn(db, day)) out.push({ id: e.id, type: 'event', title: e.title, time: e.time, end: e.endTime, block: e.block, open: () => ui.event(e.id) });
  if (types.includes('task')) for (const i of itemsOn(db, day)) out.push({ id: i.key, type: 'task', title: i.task.title, time: i.task.time, done: i.done, item: i, open: () => ui.task(i.key) });
  if (types.includes('deadline')) {
    for (const t of deadlinesOn(db, day)) out.push({ id: `d${t.id}`, type: 'deadline', title: t.title, open: () => ui.task(t.id) });
    for (const p of projectDeadlinesOn(db, day)) out.push({ id: `p${p.id}`, type: 'deadline', title: p.name, open: () => go(`/projetos/${p.id}`) });
  }
  if (types.includes('media')) for (const m of releasesOn(db, day)) out.push({ id: `m${m.id}`, type: 'media', title: m.title, open: () => ui.media(m.id) });
  if (types.includes('deadline')) for (const g of all(db, 'goal')) if (g.status === 'open' && g.deadline === day) out.push({ id: `g${g.id}`, type: 'deadline', title: g.name, open: () => go(`/metas/${g.id}`) });
  if (types.includes('bill')) {
    const { lines, bills } = duesOn(db, day, today);
    for (const l of lines) out.push({ id: l.key, type: 'bill', title: `${l.money.title}, ${brl(l.cents)}`, done: l.paid, open: () => ui.money(l.money.id) });
    for (const b of bills) out.push({ id: b.key, type: 'bill', title: `Fatura ${b.card.name}, ${brl(b.total)}`, done: b.left === 0, open: () => go('/dinheiro') });
  }
  return out.sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
}
const VIEWS: [View, string][] = [['year', 'Ano'], ['month', 'Mês'], ['week', 'Semana'], ['day', 'Dia']];
const TYPES: [Type, string][] = [['event', 'Compromissos'], ['task', 'Tarefas'], ['deadline', 'Prazos'], ['bill', 'Contas'], ['media', 'Estreias']];
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
export function Agenda() {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const go = useNavigate();
  const s = useSettings();
  const act = useTaskActions();
  const { today } = useNow();
  const [view, setView] = useState<View>('month');
  const [day, setDay] = useState(today);
  const [types, setTypes] = useState<Type[]>(TYPES.map(([t]) => t));
  const [picking, setPicking] = useState(false);
  const at = (d: Day) => entries(db, d, types, ui, go, today);
  const move = (n: number) => setDay(view === 'day' ? addDays(day, n) : view === 'week' ? addDays(day, 7 * n) : addMonths(day, view === 'month' ? n : 12 * n));
  const [y, m] = day.split('-').map(Number);
  const sunday = weekStart(day), saturday = addDays(sunday, 6);
  const first = monthStart(day), last = addDays(addMonths(first, 1), -1);
  const title = view === 'day' ? cap(longDay(day)) : view === 'year' ? String(y) : view === 'month' ? `${cap(MONTHS[m - 1])} de ${y}` : `${shortDay(sunday)} a ${shortDay(saturday)}`;
  const open = (d: Day) => { setDay(d); setView('day'); };
  const line = (e: Entry) => <li key={e.id} className={`row ${e.done ? 'done' : ''}`}>{e.item ? <Check on={!!e.done} label={`${e.done ? 'Reabrir' : 'Concluir'} ${e.title}`} onClick={() => act.toggle(e.item!)} /> : <Icon name={ICON[e.type]} />}<button type="button" className="row-main flat" onClick={e.open}><b>{e.title}</b><span><small>{[e.time && `${niceTime(e.time)}${e.end ? ` às ${niceTime(e.end)}` : ''}`, e.block ? 'período reservado' : !e.item && NAME[e.type]].filter(Boolean).join(' · ')}</small></span></button></li>;
  const slip = (e: Entry) => <div key={e.id} className={`slip ${e.done ? 'done' : ''}`}>
    {e.item ? <button type="button" className="slip-box" role="checkbox" aria-checked={!!e.done} aria-label={`${e.done ? 'Reabrir' : 'Concluir'} ${e.title}`} onClick={() => act.toggle(e.item!)}><i>{e.done ? '✓' : ''}</i></button> : e.type !== 'event' && <Icon name={ICON[e.type]} scale={1.4} />}
    <button type="button" className="slip-name" title={e.title} onClick={e.open}>{e.time && <small>{niceTime(e.time)}</small>} {e.title}</button></div>;
  const works = (d: Day) => s.work?.days.includes(weekday(d));
  const work = (d: Day) => works(d) ? <p className="fine">Trabalho das {niceTime(s.work!.start)} às {niceTime(s.work!.end)}</p> : null;
  const memo = (w: Day) => <AutoText key={w} multiline aria-label={`Recados da semana de ${shortDay(w)}`} placeholder={w === weekStart(today) ? 'Anote aqui' : ''} value={get(db, 'day', A.dayId(w))?.memo ?? ''} onSave={(v) => store.run((d, c) => A.setMemo(d, c, w, v))} />;
  /** Uma semana ou o mês, no mesmo desenho: recados à esquerda e sete colunas. */
  const grid = (weeks: Day[], most: number) => (
    <div className={`plan ${weeks.length === 1 ? 'one' : ''}`}>
      <div className="plan-week plan-head"><span>Recados</span>{WEEKDAYS.map((w) => <span key={w} aria-label={w}>{w.slice(0, 3)}</span>)}</div>
      {weeks.map((w) => <div key={w} className="plan-week"><div className="plan-memo">{memo(w)}</div>
        {range(w, addDays(w, 6)).map((d) => { const list = at(d); const more = list.length - most; return (
          <div key={d} className={`plan-day ${view === 'month' && d.slice(0, 7) !== day.slice(0, 7) ? 'out' : ''} ${d === today ? 'today' : ''}`}>
            <button type="button" className="plan-num" onClick={() => open(d)} aria-label={`${longDay(d)}, ${list.length ? `${list.length} registros` : 'livre'}`}><small>{WEEKDAYS[weekday(d)].slice(0, 3)}</small><b>{Number(d.slice(8))}</b>{d === today && <span>hoje</span>}{list.length > 0 && <i aria-hidden="true" />}</button>
            <div className="slips">{list.slice(0, more > 0 ? most - 1 : most).map(slip)}{more > 0 && <button type="button" className="slip-more" onClick={() => open(d)}>mais {more + 1}</button>}</div>
          </div>); })}</div>)}
    </div>);
  const agenda = (days: Day[], empty: string) => { const full = days.map((d) => [d, at(d)] as const).filter(([, l]) => l.length); return full.length ? <ul className="week">{full.map(([d, l]) => (
    <li key={d} className={d === today ? 'today' : ''}><button type="button" className="week-day" onClick={() => open(d)} aria-label={longDay(d)}><small>{WEEKDAYS[weekday(d)].slice(0, 3)}</small><b>{Number(d.slice(8))}</b></button><ul className="rows">{l.map(line)}</ul></li>))}</ul> : <p className="fine">{empty}</p>; };
  const size = daysBetween(first, last) + 1;
  const spans = view !== 'month' || s.hidden.includes('projetos') ? [] : all(db, 'project').filter((p) => p.status === 'open' && p.deadline && p.deadline >= first && toDay(new Date(p.createdAt)) <= last).sort((a, b) => a.deadline!.localeCompare(b.deadline!)).slice(0, 3);
  const spot = (d: Day) => (Math.min(size, Math.max(0, daysBetween(first, d))) / size) * 100;
  const focus = all(db, 'focus').filter((f) => f.date === day);
  const care = habitsOn(db, day);
  return (
    <>
      <header className="agenda-bar">
        <div className="agenda-nav"><button type="button" className="icon-btn" aria-label="Anterior" onClick={() => move(-1)}>‹</button><button type="button" className="icon-btn" aria-label="Próximo" onClick={() => move(1)}>›</button><h1 aria-live="polite"><span className="sr">Agenda, </span>{title}</h1>{day !== today && <Button onClick={() => setDay(today)}>Hoje</Button>}</div>
        <div className="actions quiet"><button type="button" className="icon-btn" aria-label="Escolher o que aparece" aria-expanded={picking} onClick={() => setPicking(!picking)}><Icon name="olho" /></button><Button kind="main" aria-label="+ Compromisso" onClick={() => ui.capture({ to: 'event', date: day })}><span>+<span className="wide-only"> Compromisso</span></span></Button></div>
        {picking && <div className="pick" role="group" aria-label="Mostrar na agenda">{TYPES.map(([t, n]) => <button type="button" key={t} aria-pressed={types.includes(t)} onClick={() => setTypes(types.includes(t) ? types.filter((x) => x !== t) : [...types, t])}>{n}</button>)}</div>}
      </header>
      <div className="binder" data-view={view}>
        <div className="binder-tabs" role="group" aria-label="Ver por">{VIEWS.map(([v, n]) => <button type="button" key={v} aria-pressed={v === view} onClick={() => setView(v)}>{n}</button>)}</div>
        <section className="leaf">
          <div className="holes" aria-hidden="true">{Array.from({ length: 6 }, (_, n) => <i key={n} />)}</div>
          <div className="leaf-in">
            {view !== 'year' && <div className="leaf-top">
              <p className="big-date"><small>{view === 'month' ? y : view === 'week' ? 'semana' : MONTHS[m - 1]}</small><b>{view === 'month' ? m : view === 'week' ? `${Number(sunday.slice(8))}–${Number(saturday.slice(8))}` : Number(day.slice(8))}</b></p>
              {spans.length > 0 && <div className="spans"><small>Projetos</small>{[7, 14, 21, 28].map((n) => <i key={n} className="mark" style={{ left: `${((n - 1) / size) * 100}%` }}><small>{n}</small></i>)}{today >= first && today <= last && <i className="mark now" style={{ left: `${spot(today)}%` }} />}
                {spans.map((p) => { const from = toDay(new Date(p.createdAt)); const l = Math.min(spot(from), 55); return <Link key={p.id} to={`/projetos/${p.id}`} className={`span ${p.deadline! > last ? 'goes' : ''}`} style={{ '--l': `${l}%`, '--w': `${Math.max(12, spot(addDays(p.deadline!, 1)) - l)}%` } as CSSProperties}><b>{p.name}</b><small>até {shortDay(p.deadline!)}</small><i aria-hidden="true" /></Link>; })}</div>}
            </div>}
            {view === 'month' && <>{grid(range(weekStart(first), last).filter((d) => weekday(d) === 0), 4)}<div className="narrow-only">{agenda(range(first, last), 'Nada marcado neste mês.')}</div></>}
            {view === 'week' && <>{grid([sunday], 14)}<div className="narrow-only"><h3>Recados da semana</h3><div className="plan-memo">{memo(sunday)}</div></div></>}
            {view === 'day' && <div className="columns">
              <Card>{work(day)}{at(day).length ? <ul className="rows">{at(day).map(line)}</ul> : <p className="fine">Dia livre.</p>}</Card>
              {care.length > 0 && <Card title="Cuidados"><ul className="rows">{care.map((h) => day <= today ? <HabitRow key={h.id} habit={h} date={day} /> : <li key={h.id} className="row"><b>{h.name}</b></li>)}</ul></Card>}
              {focus.length > 0 && <Card title="Foco"><ul className="rows">{focus.map((f) => <li key={f.id} className="row"><div className="row-main"><b>{f.label}</b><small>{f.minutes} min, até {niceTime(f.start)}</small></div></li>)}</ul></Card>}
            </div>}
            {view === 'year' && <div className="year">{MONTHS.map((name, i) => { const start = `${y}-${String(i + 1).padStart(2, '0')}-01`; return (
              <section key={name}><button type="button" className="year-name" onClick={() => { setDay(start); setView('month'); }}>{name}</button><div className="mini-month">{range(start, addDays(addMonths(start, 1), -1)).map((d, n) => <span key={d} style={n === 0 ? { gridColumnStart: weekday(d) + 1 } : undefined} className={`${d === today ? 'today' : ''} ${eventsOn(db, d).length || deadlinesOn(db, d).length ? 'has' : ''}`}>{n + 1}</span>)}</div></section>); })}</div>}
          </div>
        </section>
      </div>
    </>
  );
}
