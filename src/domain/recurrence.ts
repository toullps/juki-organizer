// Regras de recorrência de tarefas.
// Uma tarefa recorrente é uma "rotina" (série). Cada data gerada é uma ocorrência
// individual; o histórico de cada ocorrência fica em task.occurrences[dataOriginal].
import type { ISODate, Recurrence, Task } from '@/types';
import { addDays, addMonths, diffDays, parseDate, weekday, WEEKDAYS_SHORT, fmtDate } from './dates';

const MAX_ITER = 5000;

/** Gera as datas da recorrência a partir de `start`, dentro de [from, to]. */
export function occurrenceDates(start: ISODate, rule: Recurrence, from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  const end = rule.end ?? { type: 'nunca' };
  const maxCount = end.type === 'vezes' ? end.count : Infinity;
  const endDate = end.type === 'data' ? end.date : undefined;
  let count = 0;
  const push = (d: ISODate) => {
    count++;
    if (d >= from && d <= to) out.push(d);
  };
  const stop = (d: ISODate) => d > to || (endDate !== undefined && d > endDate) || count >= maxCount;

  const interval = Math.max(1, rule.interval ?? 1);
  switch (rule.freq) {
    case 'diaria':
    case 'intervalo': {
      const step = rule.freq === 'diaria' ? 1 : interval;
      // pular direto para perto de `from` quando não há limite de contagem
      let d = start;
      if (maxCount === Infinity && from > start) {
        const k = Math.floor(diffDays(from, start) / step);
        d = addDays(start, k * step);
      }
      for (let i = 0; i < MAX_ITER && !stop(d); i++) {
        push(d);
        d = addDays(d, step);
      }
      break;
    }
    case 'semanal': {
      let d = start;
      for (let i = 0; i < MAX_ITER && !stop(d); i++) {
        push(d);
        d = addDays(d, 7 * interval);
      }
      break;
    }
    case 'dias_semana': {
      const days = new Set(rule.weekdays?.length ? rule.weekdays : [weekday(start)]);
      let d = start;
      for (let i = 0; i < MAX_ITER * 7 && !stop(d); i++) {
        if (days.has(weekday(d))) push(d);
        d = addDays(d, 1);
      }
      break;
    }
    case 'mensal': {
      const anchor = parseDate(start).getDate();
      for (let i = 0; i < MAX_ITER; i++) {
        const d = addMonths(start, i * interval, anchor);
        if (stop(d)) break;
        push(d);
      }
      break;
    }
    case 'anual': {
      const anchor = parseDate(start).getDate();
      for (let i = 0; i < MAX_ITER; i++) {
        const d = addMonths(start, i * 12 * interval, anchor);
        if (stop(d)) break;
        push(d);
      }
      break;
    }
  }
  return out;
}

export interface TaskInstance {
  task: Task;
  /** data em que a instância aparece (pode ser diferente da original se foi movida) */
  date?: ISODate;
  /** data original da ocorrência (chave do histórico); undefined para tarefas simples */
  occurrence?: ISODate;
  done: boolean;
  cancelled: boolean;
  key: string;
}

/** A data cai num período pausado (feriado, férias) da rotina? */
export function isPaused(task: Task, date: ISODate): boolean {
  return !!task.pauses?.some((p) => date >= p.from && date <= p.to);
}

/**
 * Nas listas de "próximos", mostra só a próxima ocorrência de cada rotina
 * (as tarefas simples continuam todas). Com `skipIfPending`, esconde a rotina
 * enquanto a ocorrência de hoje (ou atrasada) ainda não foi feita.
 */
export function onlyNextOfRoutines(list: TaskInstance[], skipIfPending?: Set<string>): TaskInstance[] {
  const seen = new Set<string>();
  const sorted = [...list].sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));
  const keep = new Set<TaskInstance>();
  for (const i of sorted) {
    if (!i.task.recurrence) { keep.add(i); continue; }
    if (seen.has(i.task.id) || skipIfPending?.has(i.task.id)) continue;
    seen.add(i.task.id);
    keep.add(i);
  }
  return list.filter((i) => keep.has(i));
}

export function instanceKey(task: Task, occurrence?: ISODate) {
  return occurrence ? `${task.id}@${occurrence}` : task.id;
}

/** Expande tarefas (simples e recorrentes) em instâncias dentro de um intervalo. */
export function expandTasks(tasks: Task[], from: ISODate, to: ISODate): TaskInstance[] {
  const out: TaskInstance[] = [];
  for (const task of tasks) {
    if (task.archived) continue;
    if (!task.recurrence || !task.date) {
      if (task.date && task.date >= from && task.date <= to) {
        out.push({ task, date: task.date, done: task.status === 'concluida', cancelled: task.status === 'cancelada', key: task.id });
      }
      continue;
    }
    if (task.status === 'cancelada') continue;
    // ocorrências na faixa (procuramos um pouco antes para capturar ocorrências movidas para dentro da faixa)
    const dates = occurrenceDates(task.date, task.recurrence, addDays(from, -60), to);
    for (const occ of dates) {
      const st = task.occurrences?.[occ];
      if (!st && isPaused(task, occ)) continue;
      const shown = st?.status === 'movida' ? st.movedTo : occ;
      if (!shown || shown < from || shown > to) continue;
      out.push({
        task,
        date: shown,
        occurrence: occ,
        done: st?.status === 'concluida',
        cancelled: st?.status === 'cancelada',
        key: instanceKey(task, occ),
      });
    }
    // ocorrências movidas cuja data original está fora da janela de busca
    for (const [occ, st] of Object.entries(task.occurrences ?? {})) {
      if (st.status === 'movida' && st.movedTo && st.movedTo >= from && st.movedTo <= to && !dates.includes(occ)) {
        out.push({ task, date: st.movedTo, occurrence: occ, done: false, cancelled: false, key: instanceKey(task, occ) });
      }
    }
  }
  return out;
}

/** Próxima ocorrência pendente de uma rotina a partir de uma data. */
export function nextOccurrence(task: Task, fromDate: ISODate): ISODate | undefined {
  if (!task.recurrence || !task.date) return task.date;
  const dates = occurrenceDates(task.date, task.recurrence, fromDate, addDays(fromDate, 800));
  return dates.find((d) => !task.occurrences?.[d] && !isPaused(task, d));
}

export function describeRecurrence(r?: Recurrence): string {
  if (!r) return 'Não se repete';
  const n = r.interval ?? 1;
  let base: string;
  switch (r.freq) {
    case 'diaria': base = 'Todos os dias'; break;
    case 'dias_semana': base = `Toda ${(r.weekdays ?? []).slice().sort().map((w) => WEEKDAYS_SHORT[w]).join(', ')}`; break;
    case 'semanal': base = n > 1 ? `A cada ${n} semanas` : 'Toda semana'; break;
    case 'mensal': base = n > 1 ? `A cada ${n} meses` : 'Todo mês'; break;
    case 'anual': base = 'Todo ano'; break;
    case 'intervalo': base = `A cada ${n} dias`; break;
  }
  if (r.end?.type === 'data') base += `, até ${fmtDate(r.end.date)}`;
  if (r.end?.type === 'vezes') base += `, ${r.end.count} vezes`;
  return base;
}
