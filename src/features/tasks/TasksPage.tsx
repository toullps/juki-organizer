import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, CheckSquare, List, Plus, X } from 'lucide-react';
import type { Category, ISODate } from '@/types';
import { useApp } from '@/state/store';
import { useUI } from '@/state/ui';
import { CATEGORY_META, TASK_VIEWS, instancesForView, viewCounts, type TaskView } from '@/state/selectors';
import { Button, Card, Empty, IconButton, PageHeader, Segmented } from '@/components/ui';
import { TaskList } from '@/components/tasks/TaskRow';
import { TaskDetailBody } from '@/components/tasks/TaskDetail';
import { CalendarView, buildCalendarItems, type CalItem } from '@/components/calendar/Calendar';
import { useIsWide } from '@/lib/hooks';
import { addDays, relativeDayLabel, fmtWeekday, today } from '@/domain/dates';
import { cn } from '@/lib/cn';

const EMPTY: Record<TaskView, string> = {
  hoje: 'Nada para hoje. Aproveite ou adicione algo leve.',
  amanha: 'Nada marcado para amanhã ainda.',
  proximos: 'Nenhuma tarefa nos próximos 14 dias.',
  todas: 'Nenhuma tarefa pendente.',
  semdata: 'Nenhuma tarefa sem data. Use para ideias de longo prazo.',
  atrasadas: 'Nada pendente de dias anteriores.',
  concluidas: 'As tarefas concluídas aparecem aqui.',
  arquivadas: 'Nenhuma tarefa arquivada.',
};

export default function TasksPage() {
  const { data, settings } = useApp();
  const { openQuickAdd, taskOpen, openTask, closeTask } = useUI();
  const [params, setParams] = useSearchParams();
  const view = (params.get('v') as TaskView) || 'hoje';
  const mode = params.get('modo') === 'calendario' ? 'calendario' : 'lista';
  const [cat, setCat] = useState<Category | 'todas'>('todas');
  const wide = useIsWide();
  const ref = today();

  const counts = useMemo(() => viewCounts(data, ref), [data, ref]);
  const items = useMemo(() => instancesForView(data, view, ref, cat === 'todas' ? undefined : { category: cat }), [data, view, ref, cat]);

  const setView = (v: TaskView) => setParams((p) => { p.set('v', v); return p; });
  const setMode = (m: string) => setParams((p) => { p.set('modo', m); return p; });

  const groups = useMemo(() => {
    if (view !== 'proximos' && view !== 'atrasadas' && view !== 'todas') return null;
    const g = new Map<string, typeof items>();
    for (const i of items) {
      const k = i.date ?? 'sem';
      (g.get(k) ?? g.set(k, []).get(k)!).push(i);
    }
    return [...g.entries()];
  }, [items, view]);

  const getItems = useCallback((from: ISODate, to: ISODate) => buildCalendarItems(data, from, to, { sources: ['tarefas'] }).filter((i) => cat === 'todas' || data.tasks.find((t) => t.id === i.taskId)?.category === cat), [data, cat]);
  const onItem = (i: CalItem) => i.taskId && openTask(i.taskId, i.occurrence);

  const selectedKey = taskOpen ? (taskOpen.occurrence ? `${taskOpen.id}@${taskOpen.occurrence}` : taskOpen.id) : undefined;
  const showPanel = wide && !!taskOpen;

  return (
    <div className="anim-in">
      <PageHeader
        title="Tarefas"
        icon={CheckSquare}
        subtitle="Tudo em um lugar: pessoal, faculdade e trabalho."
        actions={
          <>
            <Segmented size="sm" value={mode} onChange={setMode} options={[{ value: 'lista', label: 'Lista', icon: List }, { value: 'calendario', label: 'Calendário', icon: CalendarDays }]} />
            <Button variant="primary" icon={Plus} onClick={() => openQuickAdd({ kind: 'tarefa', date: view === 'hoje' ? ref : undefined })}>Nova tarefa</Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3">
        {mode === 'lista' && <Segmented value={view} onChange={setView} options={TASK_VIEWS.map((v) => ({ ...v, count: v.value === 'concluidas' ? undefined : counts[v.value] }))} />}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto" role="group" aria-label="Filtrar por categoria">
          {(['todas', 'pessoal', 'faculdade', 'trabalho', 'outra'] as const).map((c) => (
            <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} className={cn('inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium', cat === c ? 'border-transparent bg-accent-50 text-accent-ink' : 'border-line text-muted hover:text-ink')}>
              {c !== 'todas' && <span className="size-2 rounded-full" style={{ background: CATEGORY_META[c].color }} />}
              {c === 'todas' ? 'Todas as categorias' : CATEGORY_META[c].label}
            </button>
          ))}
        </div>
      </div>

      <div className={cn('grid gap-5', showPanel && 'grid-cols-[minmax(0,1fr)_420px]')}>
        <div className="min-w-0">
          {mode === 'calendario' ? (
            <CalendarView getItems={getItems} onItem={onItem} initialMode={settings.calendarView} weekStartsOn={settings.weekStartsOn} onDayAdd={(d) => openQuickAdd({ kind: 'tarefa', date: d })} />
          ) : items.length === 0 ? (
            <Card>
              <Empty icon={CheckSquare} title={EMPTY[view]} action={view !== 'concluidas' && view !== 'arquivadas' ? <Button variant="soft" icon={Plus} onClick={() => openQuickAdd({ kind: 'tarefa' })}>Adicionar tarefa</Button> : undefined} />
            </Card>
          ) : groups ? (
            <div className="flex flex-col gap-4">
              {view === 'atrasadas' && <p className="text-sm text-muted">Essas tarefas ainda estão pendentes. Nada é apagado automaticamente: escolha uma nova data quando fizer sentido.</p>}
              {groups.map(([day, list]) => (
                <Card key={day} className="py-2">
                  <div className="px-5 pt-2 pb-1 text-sm font-semibold text-ink first-letter:uppercase">
                    {day === 'sem' ? 'Sem data' : day === ref || day === addDays(ref, 1) ? `${relativeDayLabel(day)} · ${fmtWeekday(day)}` : relativeDayLabel(day)}
                  </div>
                  <div className="px-2">
                    <TaskList items={list} showDate={false} selectedKey={showPanel ? selectedKey : undefined} />
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="px-2 py-2">
              <TaskList items={items} showDate={view !== 'hoje' && view !== 'amanha'} selectedKey={showPanel ? selectedKey : undefined} />
            </Card>
          )}
        </div>
        {showPanel && taskOpen && (
          <Card className="sticky top-6 max-h-[calc(100dvh-3rem)] self-start overflow-y-auto p-5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wide text-muted uppercase">Detalhes</span>
              <IconButton icon={X} label="Fechar detalhes" size="sm" onClick={closeTask} />
            </div>
            <TaskDetailBody key={taskOpen.id + (taskOpen.occurrence ?? '')} taskId={taskOpen.id} occurrence={taskOpen.occurrence} onClose={closeTask} />
          </Card>
        )}
      </div>
    </div>
  );
}
