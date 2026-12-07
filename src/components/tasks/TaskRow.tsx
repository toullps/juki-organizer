import { CalendarClock, Clock, Repeat, ListTree, Paperclip, Flag, CalendarDays, Bell } from 'lucide-react';
import type { TaskInstance } from '@/domain/recurrence';
import { CheckCircle, Tag } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useApp } from '@/state/store';
import { useUI } from '@/state/ui';
import { toggleInstance } from '@/state/actions';
import { ACADEMIC_LABEL, CATEGORY_META, subtaskProgress } from '@/state/selectors';
import { relativeDayLabel, today } from '@/domain/dates';

export function TaskRow({ inst, showDate = true, compact, selected, onSelect }: { inst: TaskInstance; showDate?: boolean; compact?: boolean; selected?: boolean; onSelect?: () => void }) {
  const { data, update } = useApp();
  const { openTask, openReschedule } = useUI();
  const t = inst.task;
  const subject = t.subjectId ? data.subjects.find((s) => s.id === t.subjectId) : undefined;
  const list = t.listId ? data.lists.find((l) => l.id === t.listId) : undefined;
  const ev = t.eventId ? data.events.find((e) => e.id === t.eventId) : undefined;
  const cat = CATEGORY_META[t.category];
  const sp = subtaskProgress(t);
  const overdue = !inst.done && !!inst.date && inst.date < today();
  const color = subject?.color ?? cat.color;

  const toggle = () =>
    update((d) => toggleInstance(d, t.id, inst.occurrence), {
      undo: inst.done ? 'Tarefa reaberta' : t.recurrence ? 'Ocorrência concluída. A rotina continua.' : 'Tarefa concluída',
    });

  const open = () => (onSelect ? onSelect() : openTask(t.id, inst.occurrence));

  return (
    <div
      className={cn(
        'group flex items-start gap-3 rounded-2xl px-3 transition-colors',
        compact ? 'py-2.5' : 'py-3',
        selected ? 'bg-accent-50' : 'hover:bg-sunken/70',
      )}
    >
      <div className="pt-0.5">
        <CheckCircle checked={inst.done} onChange={toggle} label={inst.done ? `Reabrir ${t.title}` : `Concluir ${t.title}`} color={color} />
      </div>
      <button type="button" onClick={open} className="min-w-0 flex-1 text-left">
        <div className={cn('text-[0.95rem] leading-snug text-ink', inst.done && 'text-muted line-through decoration-faint')}>
          {t.title}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
          {showDate && inst.date && (
            <span className={cn('inline-flex items-center gap-1', overdue && 'text-warn')}>
              <CalendarDays className="size-3.5" aria-hidden />
              {relativeDayLabel(inst.date)}
            </span>
          )}
          {t.time && (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden />
              {t.time}
            </span>
          )}
          <Tag dot={color} tone="neutral" className="bg-transparent px-0">
            {subject ? subject.name : list ? list.name : ev ? ev.name : cat.label}
          </Tag>
          {t.academicType && <Tag tone="neutral">{ACADEMIC_LABEL[t.academicType]}</Tag>}
          {t.kind !== 'tarefa' && <Tag tone="accent">{t.kind === 'compromisso' ? 'Compromisso' : 'Lembrete'}</Tag>}
          {t.recurrence && <Repeat className="size-3.5" aria-label="Rotina recorrente" />}
          {t.reminder && <Bell className="size-3.5" aria-label="Com lembrete" />}
          {sp.total > 0 && (
            <span className="inline-flex items-center gap-1">
              <ListTree className="size-3.5" aria-hidden />
              {sp.done}/{sp.total}
            </span>
          )}
          {t.attachmentIds.length > 0 && <Paperclip className="size-3.5" aria-label="Com anexos" />}
          {t.estimateMin && !compact && <span>~{t.estimateMin >= 60 ? `${Math.round((t.estimateMin / 60) * 10) / 10} h` : `${t.estimateMin} min`}</span>}
        </div>
      </button>
      <div className="flex shrink-0 items-center gap-1 pt-0.5">
        {t.priority && t.priority !== 'baixa' && (
          <Flag className={cn('size-3.5', t.priority === 'alta' ? 'text-accent-600' : 'text-faint')} aria-label={`Prioridade ${t.priority === 'alta' ? 'alta' : 'média'}`} />
        )}
        {overdue && (
          <button
            type="button"
            onClick={() => openReschedule(inst)}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-warn-bg px-2.5 text-xs font-medium text-warn"
          >
            <CalendarClock className="size-3.5" aria-hidden />
            Nova data
          </button>
        )}
      </div>
    </div>
  );
}

export function TaskList({ items, emptyText, showDate = true, compact, selectedKey, onSelect }: { items: TaskInstance[]; emptyText?: string; showDate?: boolean; compact?: boolean; selectedKey?: string; onSelect?: (i: TaskInstance) => void }) {
  if (!items.length) return <p className="px-3 py-4 text-sm text-muted">{emptyText ?? 'Nada por aqui.'}</p>;
  return (
    <div className="flex flex-col">
      {items.map((i) => (
        <TaskRow key={i.key} inst={i} showDate={showDate} compact={compact} selected={selectedKey === i.key} onSelect={onSelect ? () => onSelect(i) : undefined} />
      ))}
    </div>
  );
}
