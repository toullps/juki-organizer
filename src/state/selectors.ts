import type { AppData, Category, ISODate, Task } from '@/types';
import { addDays, today } from '@/domain/dates';
import { expandTasks, instanceKey, nextOccurrence, onlyNextOfRoutines, type TaskInstance } from '@/domain/recurrence';

export type TaskView = 'hoje' | 'amanha' | 'proximos' | 'todas' | 'semdata' | 'atrasadas' | 'concluidas' | 'arquivadas';

export const TASK_VIEWS: { value: TaskView; label: string }[] = [
  { value: 'hoje', label: 'Hoje' },
  { value: 'amanha', label: 'Amanhã' },
  { value: 'proximos', label: 'Próximos dias' },
  { value: 'todas', label: 'Todas' },
  { value: 'semdata', label: 'Sem data' },
  { value: 'atrasadas', label: 'Atrasadas' },
  { value: 'concluidas', label: 'Concluídas' },
  { value: 'arquivadas', label: 'Arquivadas' },
];

const simple = (task: Task): TaskInstance => ({ task, date: task.date, done: task.status === 'concluida', cancelled: task.status === 'cancelada', key: task.id });

export function sortInstances(list: TaskInstance[]) {
  const prio = { alta: 0, media: 1, baixa: 2 } as const;
  return list.sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    const da = a.date ?? '9999', db = b.date ?? '9999';
    if (da !== db) return da.localeCompare(db);
    const ta = a.task.time ?? '99', tb = b.task.time ?? '99';
    if (ta !== tb) return ta.localeCompare(tb);
    return (prio[a.task.priority ?? 'baixa'] ?? 3) - (prio[b.task.priority ?? 'baixa'] ?? 3);
  });
}

export interface TaskFilter { category?: Category; subjectId?: string; listId?: string; eventId?: string }

function matches(t: Task, f?: TaskFilter) {
  if (!f) return true;
  if (f.category && t.category !== f.category) return false;
  if (f.subjectId && t.subjectId !== f.subjectId) return false;
  if (f.listId && t.listId !== f.listId) return false;
  if (f.eventId && t.eventId !== f.eventId) return false;
  return true;
}

/**
 * Pendências de dias anteriores. Tarefas simples nunca somem; de rotinas recorrentes mostramos
 * apenas a ocorrência mais recente não concluída dos últimos 3 dias (rotinas não acumulam culpa).
 */
export function overdueInstances(tasks: Task[], ref: ISODate = today()) {
  const simpleOnes = tasks.filter((t) => !t.recurrence && !t.archived && t.status === 'pendente' && t.date && t.date < ref).map(simple);
  const routines = tasks.filter((t) => t.recurrence);
  const recent = expandTasks(routines, addDays(ref, -3), addDays(ref, -1)).filter((i) => !i.done && !i.cancelled);
  const latest = new Map<string, TaskInstance>();
  for (const i of recent) if (!latest.has(i.task.id) || (latest.get(i.task.id)!.date ?? '') < (i.date ?? '')) latest.set(i.task.id, i);
  return [...simpleOnes, ...latest.values()];
}

export function instancesForView(data: AppData, view: TaskView, ref: ISODate = today(), filter?: TaskFilter): TaskInstance[] {
  const tasks = data.tasks.filter((t) => matches(t, filter));
  const active = tasks.filter((t) => !t.archived);
  switch (view) {
    case 'hoje':
      return sortInstances(expandTasks(active, ref, ref).filter((i) => !i.cancelled));
    case 'amanha':
      return sortInstances(expandTasks(active, addDays(ref, 1), addDays(ref, 1)).filter((i) => !i.cancelled));
    case 'proximos':
      // Rotinas aparecem só com a próxima ocorrência (não 14 cópias do "trabalho")
      return sortInstances(onlyNextOfRoutines(expandTasks(active, addDays(ref, 1), addDays(ref, 14)).filter((i) => !i.cancelled && !i.done)));
    case 'todas': {
      const out: TaskInstance[] = [];
      for (const t of active) {
        if (t.status !== 'pendente') continue;
        if (t.recurrence && t.date) {
          const next = nextOccurrence(t, ref);
          if (next) out.push({ task: t, date: next, occurrence: next, done: false, cancelled: false, key: instanceKey(t, next) });
        } else out.push(simple(t));
      }
      return sortInstances(out);
    }
    case 'semdata':
      return active.filter((t) => !t.date && t.status === 'pendente').map(simple);
    case 'atrasadas':
      return sortInstances(overdueInstances(active, ref));
    case 'concluidas': {
      const out: TaskInstance[] = active.filter((t) => t.status === 'concluida' && !t.recurrence).map(simple);
      for (const t of active) {
        if (!t.recurrence) continue;
        for (const [occ, st] of Object.entries(t.occurrences ?? {})) if (st.status === 'concluida') out.push({ task: t, date: st.movedTo ?? occ, occurrence: occ, done: true, cancelled: false, key: instanceKey(t, occ) });
      }
      return out.sort((a, b) => (b.task.completedAt ?? b.date ?? '').localeCompare(a.task.completedAt ?? a.date ?? ''));
    }
    case 'arquivadas':
      return tasks.filter((t) => t.archived).map(simple);
  }
}

export function viewCounts(data: AppData, ref: ISODate = today()): Record<TaskView, number> {
  const pending = (l: TaskInstance[]) => l.filter((i) => !i.done).length;
  return {
    hoje: pending(instancesForView(data, 'hoje', ref)),
    amanha: pending(instancesForView(data, 'amanha', ref)),
    proximos: instancesForView(data, 'proximos', ref).length,
    todas: instancesForView(data, 'todas', ref).length,
    semdata: instancesForView(data, 'semdata', ref).length,
    atrasadas: instancesForView(data, 'atrasadas', ref).length,
    concluidas: 0,
    arquivadas: data.tasks.filter((t) => t.archived).length,
  };
}

export const CATEGORY_META: Record<Category, { label: string; color: string }> = {
  pessoal: { label: 'Pessoal', color: '#D98EAE' },
  faculdade: { label: 'Faculdade', color: '#8FA8D9' },
  trabalho: { label: 'Trabalho', color: '#7FB394' },
  outra: { label: 'Outra', color: '#B8A6B3' },
};

export const ACADEMIC_LABEL: Record<string, string> = {
  trabalho: 'Trabalho', atividade: 'Atividade', prova: 'Prova', leitura: 'Leitura', entrega: 'Entrega', prazo: 'Prazo', apresentacao: 'Apresentação',
};

export function subtaskProgress(t: Task) {
  const total = t.subtasks.length;
  const done = t.subtasks.filter((s) => s.done).length;
  return { total, done, ratio: total ? done / total : 0 };
}
