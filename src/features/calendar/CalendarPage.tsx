import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Plus } from 'lucide-react';
import type { ISODate } from '@/types';
import { useApp } from '@/state/store';
import { useUI } from '@/state/ui';
import { Button, PageHeader } from '@/components/ui';
import { CalendarView, buildCalendarItems, type CalItem, type CalSource } from '@/components/calendar/Calendar';
import { cn } from '@/lib/cn';

const SOURCES: { value: CalSource; label: string; color: string }[] = [
  { value: 'tarefas', label: 'Tarefas e compromissos', color: '#D98EAE' },
  { value: 'shoyo', label: 'Shoyo', color: '#8FA8D9' },
  { value: 'financeiro', label: 'Vencimentos', color: '#7FB394' },
  { value: 'shows', label: 'Shows & Viagens', color: '#B96F91' },
];

export default function CalendarPage() {
  const { data, settings } = useApp();
  const { openTask, openQuickAdd } = useUI();
  const navigate = useNavigate();
  const [active, setActive] = useState<CalSource[]>(['tarefas', 'shoyo', 'financeiro', 'shows']);
  const [meds, setMeds] = useState(false);
  const getItems = useCallback((from: ISODate, to: ISODate) => buildCalendarItems(data, from, to, { sources: active, includeMeds: meds }), [data, active, meds]);
  const onItem = (i: CalItem) => (i.taskId ? openTask(i.taskId, i.occurrence) : i.link && navigate(i.link));
  const toggle = (s: CalSource) => setActive((a) => (a.includes(s) ? a.filter((x) => x !== s) : [...a, s]));
  const chip = (on: boolean) => cn('inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium', on ? 'border-transparent bg-accent-50 text-accent-ink' : 'border-line text-muted');
  return (
    <div className="anim-in">
      <PageHeader title="Calendário" icon={CalendarDays} subtitle="Visão diária, semanal e mensal de tudo que tem data." actions={<Button variant="primary" icon={Plus} onClick={() => openQuickAdd({ kind: 'compromisso' })}>Novo compromisso</Button>} />
      <div className="no-scrollbar mb-4 flex gap-1.5 overflow-x-auto" role="group" aria-label="O que mostrar">
        {SOURCES.map((s) => (
          <button key={s.value} type="button" aria-pressed={active.includes(s.value)} onClick={() => toggle(s.value)} className={chip(active.includes(s.value))}>
            <span className="size-2 rounded-full" style={{ background: s.color }} />
            {s.label}
          </button>
        ))}
        <button type="button" aria-pressed={meds} onClick={() => setMeds((m) => !m)} className={chip(meds)}>
          Doses de medicamento
        </button>
      </div>
      <CalendarView getItems={getItems} onItem={onItem} initialMode={settings.calendarView} weekStartsOn={settings.weekStartsOn} onDayAdd={(d) => openQuickAdd({ kind: 'compromisso', date: d })} />
    </div>
  );
}
