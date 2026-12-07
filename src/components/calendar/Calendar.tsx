import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AppData, ISODate } from '@/types';
import { Button, IconButton, Segmented } from '@/components/ui';
import { addDays, addMonths, fmtDate, fmtLongDate, fmtMonthYear, monthKey, startOfMonth, startOfWeek, today, WEEKDAYS_SHORT, rangeDays, parseDate } from '@/domain/dates';
import { expandTasks } from '@/domain/recurrence';
import { CATEGORY_META } from '@/state/selectors';
import { computeSchedule } from '@/domain/medication';
import { cn } from '@/lib/cn';

export interface CalItem {
  id: string;
  date: ISODate;
  time?: string;
  title: string;
  color: string;
  kind: 'tarefa' | 'compromisso' | 'lembrete' | 'conta' | 'show' | 'roteiro' | 'consulta' | 'medicamento' | 'preventivo' | 'fatura';
  done?: boolean;
  taskId?: string;
  occurrence?: string;
  link?: string;
}

export type CalSource = 'tarefas' | 'financeiro' | 'shows' | 'shoyo';

export function buildCalendarItems(data: AppData, from: ISODate, to: ISODate, opts: { sources?: CalSource[]; subjectId?: string; eventsOnly?: boolean; includeMeds?: boolean } = {}): CalItem[] {
  const sources = new Set(opts.sources ?? ['tarefas', 'financeiro', 'shows', 'shoyo']);
  const items: CalItem[] = [];
  if (sources.has('tarefas')) {
    const tasks = opts.subjectId ? data.tasks.filter((t) => t.subjectId === opts.subjectId) : data.tasks;
    for (const i of expandTasks(tasks, from, to)) {
      if (i.cancelled || !i.date) continue;
      const subj = i.task.subjectId ? data.subjects.find((s) => s.id === i.task.subjectId) : undefined;
      items.push({ id: i.key, date: i.date, time: i.task.time, title: i.task.title, color: subj?.color ?? CATEGORY_META[i.task.category].color, kind: i.task.kind, done: i.done, taskId: i.task.id, occurrence: i.occurrence });
    }
  }
  if (sources.has('financeiro')) {
    for (const b of data.bills) if (b.status === 'pendente' && b.dueDate >= from && b.dueDate <= to) items.push({ id: 'b' + b.id, date: b.dueDate, title: `Vence: ${b.description}`, color: '#7FB394', kind: 'conta', link: '/financeiro/contas' });
  }
  if (sources.has('shows')) {
    for (const e of data.events) {
      if (e.status === 'cancelado') continue;
      if (e.date >= from && e.date <= to) items.push({ id: 'e' + e.id, date: e.date, time: e.showTime, title: e.name, color: e.color ?? '#B96F91', kind: 'show', link: `/shows/${e.id}` });
      for (const it of e.itinerary) if (it.inCalendar && it.date >= from && it.date <= to && !(it.date === e.date && it.title === 'Show')) items.push({ id: 'i' + it.id, date: it.date, time: it.time, title: `${it.title} · ${e.name}`, color: e.color ?? '#B96F91', kind: 'roteiro', link: `/shows/${e.id}` });
    }
  }
  if (sources.has('shoyo')) {
    for (const v of data.visits) {
      if (v.date >= from && v.date <= to) items.push({ id: 'v' + v.id, date: v.date, time: v.time, title: `Consulta Shoyo: ${v.reason}`, color: '#8FA8D9', kind: 'consulta', link: '/shoyo/consultas' });
      if (v.returnDate && v.returnDate >= from && v.returnDate <= to) items.push({ id: 'vr' + v.id, date: v.returnDate, title: `Retorno Shoyo: ${v.reason}`, color: '#8FA8D9', kind: 'consulta', link: '/shoyo/consultas' });
    }
    for (const p of data.preventives) if (p.nextDate && p.nextDate >= from && p.nextDate <= to) items.push({ id: 'p' + p.id, date: p.nextDate, title: `${p.name} (Shoyo)`, color: '#8FA8D9', kind: 'preventivo', link: '/shoyo/preventivos' });
    if (opts.includeMeds) {
      for (const m of data.medications) {
        if (m.archived) continue;
        for (const s of computeSchedule(m, `${to}T23:59`)) {
          const d = s.scheduledAt.slice(0, 10);
          if (d < from || d > to) continue;
          items.push({ id: `m${m.id}-${s.index}`, date: d, time: s.scheduledAt.slice(11), title: `${m.name}`, color: '#8FA8D9', kind: 'medicamento', done: m.doses.some((x) => x.index === s.index), link: `/shoyo/medicamentos/${m.id}` });
        }
      }
    }
  }
  return items.sort((a, b) => (a.date + (a.time ?? '99')).localeCompare(b.date + (b.time ?? '99')));
}

export type CalMode = 'dia' | 'semana' | 'mes';

export function CalendarView({ getItems, onItem, initialMode = 'semana', weekStartsOn = 0, onDayAdd }: { getItems: (from: ISODate, to: ISODate) => CalItem[]; onItem: (i: CalItem) => void; initialMode?: CalMode; weekStartsOn?: 0 | 1; onDayAdd?: (d: ISODate) => void }) {
  const [mode, setMode] = useState<CalMode>(initialMode);
  const [cursor, setCursor] = useState(today());
  const ref = today();

  const range = useMemo(() => {
    if (mode === 'dia') return { from: cursor, to: cursor };
    if (mode === 'semana') {
      const s = startOfWeek(cursor, weekStartsOn);
      return { from: s, to: addDays(s, 6) };
    }
    const first = startOfMonth(cursor);
    const s = startOfWeek(first, weekStartsOn);
    return { from: s, to: addDays(s, 41) };
  }, [mode, cursor, weekStartsOn]);

  const items = useMemo(() => getItems(range.from, range.to), [getItems, range]);
  const byDay = useMemo(() => {
    const m = new Map<string, CalItem[]>();
    for (const i of items) (m.get(i.date) ?? m.set(i.date, []).get(i.date)!).push(i);
    return m;
  }, [items]);

  const move = (n: number) => setCursor((c) => (mode === 'dia' ? addDays(c, n) : mode === 'semana' ? addDays(c, 7 * n) : addMonths(startOfMonth(c), n)));
  const title = mode === 'mes' ? fmtMonthYear(monthKey(cursor)) : mode === 'semana' ? `${fmtDate(range.from)} a ${fmtDate(range.to)}` : fmtLongDate(cursor);

  const Item = ({ i, small }: { i: CalItem; small?: boolean }) => (
    <button
      type="button"
      onClick={() => onItem(i)}
      className={cn('flex w-full min-w-0 items-center gap-1.5 rounded-lg text-left transition-colors hover:bg-sunken', small ? 'px-1 py-0.5 text-[0.7rem]' : 'px-2 py-1.5 text-sm', i.done && 'opacity-55')}
    >
      <span className="size-2 shrink-0 rounded-full" style={{ background: i.color }} />
      {i.time && <span className="shrink-0 text-muted tabular-nums">{i.time}</span>}
      <span className={cn('truncate text-ink', i.done && 'line-through')}>{i.title}</span>
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} label="Anterior" onClick={() => move(-1)} />
          <IconButton icon={ChevronRight} label="Próximo" onClick={() => move(1)} />
          <Button size="sm" variant="ghost" onClick={() => setCursor(ref)}>Hoje</Button>
          <h2 className="ml-1 text-base font-semibold text-ink first-letter:uppercase">{title}</h2>
        </div>
        <Segmented size="sm" value={mode} onChange={setMode} options={[{ value: 'dia', label: 'Dia' }, { value: 'semana', label: 'Semana' }, { value: 'mes', label: 'Mês' }]} />
      </div>

      {mode === 'mes' && (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="grid grid-cols-7 border-b border-line bg-surface-2">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="py-2 text-center text-xs font-medium text-muted">{WEEKDAYS_SHORT[(i + weekStartsOn) % 7]}</div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {rangeDays(range.from, range.to).map((d) => {
              const list = byDay.get(d) ?? [];
              const out = monthKey(d) !== monthKey(cursor);
              return (
                <div key={d} className={cn('min-h-20 border-r border-b border-line p-1 md:min-h-28', out && 'bg-sunken/50')}>
                  <button type="button" onClick={() => { setCursor(d); setMode('dia'); }} className={cn('mb-0.5 grid size-7 place-items-center rounded-full text-xs font-medium', d === ref ? 'bg-primary text-primary-ink' : out ? 'text-faint' : 'text-ink hover:bg-sunken')} aria-label={`Ver ${fmtDate(d)}`}>
                    {parseDate(d).getDate()}
                  </button>
                  <div className="hidden flex-col md:flex">
                    {list.slice(0, 3).map((i) => <Item key={i.id} i={i} small />)}
                    {list.length > 3 && <span className="px-1 text-[0.68rem] text-muted">+{list.length - 3}</span>}
                  </div>
                  <div className="flex flex-wrap gap-0.5 px-1 md:hidden">
                    {list.slice(0, 4).map((i) => <span key={i.id} className="size-1.5 rounded-full" style={{ background: i.color }} />)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {mode === 'semana' && (
        <div className="grid gap-2 md:grid-cols-7">
          {rangeDays(range.from, range.to).map((d) => {
            const list = byDay.get(d) ?? [];
            return (
              <div key={d} className={cn('min-w-0 rounded-2xl border bg-surface p-2', d === ref ? 'border-accent-200' : 'border-line')}>
                <div className="mb-1 flex items-center justify-between px-1">
                  <button type="button" onClick={() => { setCursor(d); setMode('dia'); }} className="text-left">
                    <span className="text-xs text-muted uppercase">{WEEKDAYS_SHORT[parseDate(d).getDay()]}</span>{' '}
                    <span className={cn('text-sm font-semibold', d === ref ? 'text-accent-ink' : 'text-ink')}>{parseDate(d).getDate()}</span>
                  </button>
                  {onDayAdd && <button type="button" onClick={() => onDayAdd(d)} className="rounded-md px-1.5 text-lg leading-none text-faint hover:text-accent-ink" aria-label={`Adicionar em ${fmtDate(d)}`}>+</button>}
                </div>
                <div className="flex flex-col">
                  {list.length === 0 ? <span className="px-2 py-1 text-xs text-faint md:hidden">Livre</span> : list.map((i) => <Item key={i.id} i={i} small />)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {mode === 'dia' && (
        <div className="rounded-2xl border border-line bg-surface p-3">
          {(byDay.get(cursor) ?? []).length === 0 ? (
            <p className="p-4 text-center text-sm text-muted">Nada marcado para este dia.</p>
          ) : (
            <div className="flex flex-col divide-y divide-line">
              {(byDay.get(cursor) ?? []).map((i) => (
                <div key={i.id} className="flex items-center gap-3 py-1">
                  <span className="w-12 shrink-0 text-right text-sm text-muted tabular-nums">{i.time ?? '—'}</span>
                  <Item i={i} />
                </div>
              ))}
            </div>
          )}
          {onDayAdd && <Button size="sm" variant="soft" className="mt-3" onClick={() => onDayAdd(cursor)}>Adicionar neste dia</Button>}
        </div>
      )}
    </div>
  );
}
