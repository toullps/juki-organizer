import { useState, type CSSProperties } from 'react';
import { addDays, addMonths, daysBetween, longDay, MONTHS, monthStart, range, relativeDay, toDay, weekStart, WEEKDAYS, type Day } from '../core/dates';
import type { TaskItem } from '../core/items';
import { occursOn } from '../core/recurrence';
import { useNow } from '../app/store';
import { useUi } from '../app/ui';
import { Button } from '../ui/kit';
import { TaskList } from './parts';

/** Calendário só deste projeto. Lê as mesmas tarefas da agenda. */
export function ProjectCalendar({ items, deadline }: { items: TaskItem[]; deadline?: Day }) {
  const { today } = useNow();
  const [month, setMonth] = useState(monthStart(today));
  const [day, setDay] = useState<Day>();
  const at = (d: Day) => items.filter((i) => i.day === d || i.task.deadline === d || (!i.done && i.task.rule && i.task.date && d >= today && occursOn(i.task.rule, i.task.date, d)));
  const first = weekStart(month);
  return (
    <div className="stack">
      <div className="agenda-nav"><Button aria-label="Mês anterior" onClick={() => setMonth(addMonths(month, -1))}>‹</Button><h2>{MONTHS[Number(month.slice(5, 7)) - 1]} de {month.slice(0, 4)}</h2><Button aria-label="Próximo mês" onClick={() => setMonth(addMonths(month, 1))}>›</Button></div>
      <div className="month">{WEEKDAYS.map((w) => <span key={w} className="month-head" aria-label={w}>{w.slice(0, 3)}</span>)}
        {range(first, addDays(weekStart(addDays(addMonths(month, 1), -1)), 6)).map((d) => { const titles = [...(deadline === d ? ['Prazo do projeto'] : []), ...at(d).map((i) => i.task.title)]; return (
          <button type="button" key={d} aria-pressed={d === day} className={`${d.slice(0, 7) !== month.slice(0, 7) ? 'out' : ''} ${d === today ? 'today' : ''}`} onClick={() => setDay(d)} aria-label={`${longDay(d)}, ${titles.join(', ') || 'livre'}`}>
            <b>{Number(d.slice(8))}</b>{titles.slice(0, 2).map((t, n) => <span key={n} className="month-item">{t}</span>)}{titles.length > 0 && <i aria-hidden="true" />}</button>); })}</div>
      {day && <div><h3>{longDay(day)}</h3>{day === deadline && <p>Prazo do projeto</p>}{at(day).length ? <TaskList items={at(day)} /> : day !== deadline && <p className="fine">Dia livre.</p>}</div>}
    </div>
  );
}
/** Cada tarefa como uma barra, de quando começa até o prazo. */
export function ProjectTimeline({ items, deadline }: { items: TaskItem[]; deadline?: Day }) {
  const ui = useUi();
  const { today } = useNow();
  const dated = items.filter((i) => i.day || i.task.deadline).map((i) => {
    const end = i.task.deadline && i.task.deadline > (i.day ?? '') ? i.task.deadline : i.day ?? i.task.deadline!;
    const made = toDay(new Date(i.task.createdAt));
    return { i, from: i.day && i.day < end ? i.day : i.day ? end : made < end ? made : end, end };
  }).sort((a, b) => a.from.localeCompare(b.from));
  const loose = items.filter((i) => !i.day && !i.task.deadline);
  if (!dated.length && !deadline) return <p className="fine blank">Ponha data ou prazo em uma tarefa para ela aparecer aqui.</p>;
  const days = [today, ...dated.flatMap((d) => [d.from, d.end]), ...(deadline ? [deadline] : [])].sort();
  const from = days[0], to = addDays(days.at(-1)!, 1), size = Math.max(7, daysBetween(from, to));
  const spot = (d: Day) => (daysBetween(from, d) / size) * 100;
  const months: Day[] = [];
  for (let m = monthStart(from); m < to; m = addMonths(m, 1)) months.push(m);
  const every = Math.ceil(months.length / 5);
  const marks = size < 45 ? [from, ...months.slice(1)] : months.filter((_, n) => n % every === 0).map((m) => (m < from ? from : m));
  const bar = (a: Day, b: Day) => ({ '--l': `${Math.min(spot(a), 97)}%`, '--w': `${((daysBetween(a, b) + 1) / size) * 100}%` }) as CSSProperties;
  return (
    <div className="timeline">
      <div className="tl-months" aria-hidden="true">{marks.filter((m, n) => n === 0 || spot(m) - spot(marks[n - 1]) > 14).map((m) => <span key={m} style={{ left: `${spot(m)}%` }}>{MONTHS[Number(m.slice(5, 7)) - 1].slice(0, 3)}</span>)}</div>
      <div>{dated.map(({ i, from: a, end }) => <button type="button" key={i.key} className={`tl-row ${i.done ? 'done' : ''}`} onClick={() => ui.task(i.key)}><span>{i.task.title}<small>{a === end ? relativeDay(end, today) : `${relativeDay(a, today)} até ${relativeDay(end, today)}`}</small></span><i style={bar(a, end)} aria-hidden="true" /></button>)}
        {deadline && <div className="tl-row end"><span>Prazo do projeto<small>{relativeDay(deadline, today)}</small></span><i style={bar(deadline, deadline)} aria-hidden="true" /></div>}</div>
      {loose.length > 0 && <details><summary>Sem data ({loose.length})</summary><TaskList items={loose} /></details>}
    </div>
  );
}
