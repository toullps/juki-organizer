import { useState } from 'react';
import { addDays, addMonths, longDay, MONTHS, monthStart, niceTime, range, weekday, weekStart, WEEKDAYS, type Day } from '../core/dates';
import { deadlinesOn, eventsOn, habitsOn, itemsOn, projectDeadlinesOn } from '../core/items';
import { releasesOn } from '../core/library';
import { brl, duesOn } from '../core/money';
import { all, type Db } from '../core/model';
import { useDb, useNow, useSettings } from '../app/store';
import { useUi } from '../app/ui';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Icon, Pick, type IconName } from '../ui/kit';
import { HabitRow, PageTitle } from './parts';

type View = 'day' | 'week' | 'month' | 'year';
type Type = 'event' | 'task' | 'deadline' | 'bill' | 'media';
interface Entry { id: string; type: Type; title: string; time?: string; end?: string; done?: boolean; block?: boolean; open: () => void }
const ICON: Record<Type, IconName> = { event: 'agenda', task: 'tarefas', deadline: 'relogio', bill: 'moeda', media: 'biblioteca' };
const NAME: Record<Type, string> = { event: 'compromisso', task: 'tarefa', deadline: 'prazo', bill: 'conta', media: 'lançamento' };

/** Lê os registros originais; a agenda não guarda nada próprio. */
function entries(db: Db, day: Day, types: Type[], ui: ReturnType<typeof useUi>, go: (to: string) => void, today: Day): Entry[] {
  const out: Entry[] = [];
  if (types.includes('event')) for (const e of eventsOn(db, day)) out.push({ id: e.id, type: 'event', title: e.title, time: e.time, end: e.endTime, block: e.block, open: () => ui.event(e.id) });
  if (types.includes('task')) for (const i of itemsOn(db, day)) out.push({ id: i.key, type: 'task', title: i.task.title, time: i.task.time, done: i.done, open: () => ui.task(i.key) });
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
export function Agenda() {
  const db = useDb();
  const ui = useUi();
  const go = useNavigate();
  const s = useSettings();
  const { today } = useNow();
  const [view, setView] = useState<View>('week');
  const [day, setDay] = useState(today);
  const [types, setTypes] = useState<Type[]>(['event', 'task', 'deadline', 'bill', 'media']);
  const at = (d: Day) => entries(db, d, types, ui, go, today);
  const move = (n: number) => setDay(view === 'day' ? addDays(day, n) : view === 'week' ? addDays(day, 7 * n) : addMonths(day, view === 'month' ? n : 12 * n));
  const [y, m] = day.split('-').map(Number);
  const from = weekStart(day);
  const title = view === 'day' ? longDay(day) : view === 'year' ? String(y) : view === 'month' ? `${MONTHS[m - 1]} de ${y}` : `${Number(from.slice(8))}/${from.slice(5, 7)} a ${Number(addDays(from, 6).slice(8))}/${addDays(from, 6).slice(5, 7)}`;
  const open = (d: Day) => { setDay(d); setView('day'); };
  const line = (e: Entry) => <li key={e.id} className={`row ${e.done ? 'done' : ''}`}><Icon name={ICON[e.type]} /><button type="button" className="row-main" onClick={e.open}><b>{e.title}</b><small>{[e.time && `${niceTime(e.time)}${e.end ? ` às ${niceTime(e.end)}` : ''}`, e.block ? 'período reservado' : NAME[e.type]].filter(Boolean).join(' · ')}</small></button></li>;
  const work = (d: Day) => s.work?.days.includes(weekday(d)) ? <p className="fine">Trabalho das {niceTime(s.work.start)} às {niceTime(s.work.end)}</p> : null;
  return (
    <>
      <PageTitle icon="agenda" title="Agenda"><Button kind="main" onClick={() => ui.capture({ to: 'event', date: day })}>+ Compromisso</Button></PageTitle>
      <div className="agenda-bar">
        <Pick label="Ver por" value={view} options={[['day', 'Dia'], ['week', 'Semana'], ['month', 'Mês'], ['year', 'Ano']]} onPick={(v) => setView(v ?? 'week')} />
        <div className="agenda-nav"><Button aria-label="Anterior" onClick={() => move(-1)}>‹</Button><h2>{title}</h2><Button aria-label="Próximo" onClick={() => move(1)}>›</Button>{day !== today && <Button kind="text" onClick={() => setDay(today)}>hoje</Button>}</div>
      </div>
      {view === 'day' && <div className="columns">
        <Card>{work(day)}{at(day).length ? <ul className="rows">{at(day).map(line)}</ul> : <p className="fine">Dia livre.</p>}</Card>
        {habitsOn(db, day).length > 0 && <Card title="Cuidados"><ul className="rows">{day <= today ? habitsOn(db, day).map((h) => <HabitRow key={h.id} habit={h} date={day} />) : habitsOn(db, day).map((h) => <li key={h.id} className="row"><b>{h.name}</b></li>)}</ul></Card>}
        {all(db, 'focus').some((f) => f.date === day) && <Card title="Foco"><ul className="rows">{all(db, 'focus').filter((f) => f.date === day).map((f) => <li key={f.id} className="row"><div className="row-main"><b>{f.label}</b><small>{f.minutes} min, até {niceTime(f.start)}</small></div></li>)}</ul></Card>}
      </div>}
      {view === 'week' && <Card><ul className="week">{range(from, addDays(from, 6)).map((d) => { const list = at(d); return (
        <li key={d} className={d === today ? 'today' : ''}><button type="button" className="week-day" onClick={() => open(d)} aria-label={longDay(d)}><small>{WEEKDAYS[weekday(d)].slice(0, 3)}</small><b>{Number(d.slice(8))}</b></button>
          <div>{list.length ? <ul className="rows">{list.map(line)}</ul> : <p className="fine">livre</p>}</div></li>); })}</ul></Card>}
      {view === 'month' && <Card><div className="month">{WEEKDAYS.map((w) => <span key={w} className="month-head" aria-label={w}>{w.slice(0, 3)}</span>)}
        {range(weekStart(monthStart(day)), addDays(weekStart(addDays(addMonths(monthStart(day), 1), -1)), 6)).map((d) => { const list = at(d); return (
          <button type="button" key={d} className={`${d.slice(0, 7) !== day.slice(0, 7) ? 'out' : ''} ${d === today ? 'today' : ''}`} onClick={() => open(d)} aria-label={`${longDay(d)}, ${list.length ? `${list.length} registros` : 'livre'}`}>
            <b>{Number(d.slice(8))}</b>{list.slice(0, 2).map((e) => <span key={e.id} className="month-item">{e.title}</span>)}{list.length > 0 && <span className="month-more">{list.length > 2 ? `+${list.length - 2}` : ''}</span>}{list.length > 0 && <i aria-hidden="true" />}</button>); })}</div></Card>}
      {view === 'year' && <div className="year">{MONTHS.map((name, i) => { const first = `${y}-${String(i + 1).padStart(2, '0')}-01`; return (
        <Card key={name}><button type="button" className="year-name" onClick={() => { setDay(first); setView('month'); }}>{name}</button><div className="mini-month">{range(first, addDays(addMonths(first, 1), -1)).map((d, n) => <span key={d} style={n === 0 ? { gridColumnStart: weekday(d) + 1 } : undefined} className={`${d === today ? 'today' : ''} ${eventsOn(db, d).length || deadlinesOn(db, d).length ? 'has' : ''}`}>{n + 1}</span>)}</div></Card>); })}</div>}
      {view !== 'year' && <div className="filters"><span>Mostrar</span><div className="pick" role="group" aria-label="Mostrar na agenda">{([['event', 'Compromissos'], ['task', 'Tarefas'], ['deadline', 'Prazos'], ['bill', 'Contas'], ['media', 'Estreias']] as [Type, string][]).map(([t, n]) => <button type="button" key={t} aria-pressed={types.includes(t)} onClick={() => setTypes(types.includes(t) ? types.filter((x) => x !== t) : [...types, t])}>{n}</button>)}</div></div>}
    </>
  );
}
