// Regras de administração de medicamentos do Shoyo.
// O sistema apenas organiza o calendário definido pelo responsável veterinário:
// não sugere doses, não desloca a programação e não presume dose dobrada.
import type { DoseRecord, ISODateTime, Medication } from '@/types';
import { addDays, addHoursDT, combine, diffDays, diffMinutes, nowISO, weekday } from './dates';

export interface DoseSlot {
  index: number;
  scheduledAt: ISODateTime;
}

/** 'anterior' = horário que já tinha passado quando o medicamento foi cadastrado. */
export type SlotStatus = 'administrada' | 'nao_administrada' | 'anterior' | 'revisao' | 'agora' | 'futura';

export interface DoseSlotView extends DoseSlot {
  status: SlotStatus;
  record?: DoseRecord;
}

/** Janela (em minutos) após o horário previsto em que a dose ainda é considerada "agora". */
export const DUE_WINDOW_MIN = 120;

/** Total previsto de administrações (undefined = contínuo/sem total). */
export function plannedTotal(med: Medication): number | undefined {
  if (med.continuous) return undefined;
  if (med.totalDoses && med.totalDoses > 0) return med.totalDoses;
  if (med.durationDays && med.durationDays > 0) {
    if (med.schedule.type === 'intervalo') {
      return Math.max(1, Math.floor((med.durationDays * 24) / med.schedule.hours));
    }
    // dias específicos: conta os dias da semana dentro do período
    const days = new Set(med.schedule.weekdays);
    let n = 0;
    for (let i = 0; i < med.durationDays; i++) if (days.has(weekday(addDays(med.startDate, i)))) n++;
    return n;
  }
  if (med.endDate) {
    return computeSchedule({ ...med, continuous: true }, combine(med.endDate, '23:59')).length;
  }
  return undefined;
}

/**
 * Calcula os horários previstos de administração.
 * `until` limita a geração para tratamentos contínuos (padrão: 60 dias à frente).
 */
export function computeSchedule(med: Medication, until?: ISODateTime): DoseSlot[] {
  const total = med.continuous ? undefined : plannedTotal(med);
  const limit = until ?? addHoursDT(nowISO(), 24 * 60);
  const endLimit = med.endDate ? combine(med.endDate, '23:59') : undefined;
  const out: DoseSlot[] = [];
  const first = combine(med.startDate, med.firstTime);
  const MAX = 3000;
  const shouldStop = (dt: ISODateTime) =>
    (total !== undefined ? out.length >= total : dt > limit) || (endLimit !== undefined && dt > endLimit) || out.length >= MAX;

  if (med.schedule.type === 'intervalo') {
    const hours = Math.max(1, med.schedule.hours);
    let dt = first;
    while (!shouldStop(dt)) {
      out.push({ index: out.length, scheduledAt: dt });
      dt = addHoursDT(dt, hours);
    }
  } else {
    const days = new Set(med.schedule.weekdays);
    if (days.size === 0) return out;
    let d = med.startDate;
    for (let i = 0; i < MAX * 7; i++) {
      const dt = combine(d, med.firstTime);
      if (days.has(weekday(d))) {
        if (shouldStop(dt)) break;
        out.push({ index: out.length, scheduledAt: dt });
      } else if (total === undefined && dt > limit) break;
      d = addDays(d, 1);
    }
  }
  return out;
}

export function slotStatus(slot: DoseSlot, record: DoseRecord | undefined, now: ISODateTime, trackedFrom?: ISODateTime): SlotStatus {
  if (record) return record.status;
  // Já tinha passado (fora da janela de confirmação) quando o medicamento foi cadastrado.
  if (trackedFrom && diffMinutes(trackedFrom, slot.scheduledAt) > DUE_WINDOW_MIN) return 'anterior';
  const late = diffMinutes(now, slot.scheduledAt);
  if (late > DUE_WINDOW_MIN) return 'revisao';
  if (late >= -30) return 'agora';
  return 'futura';
}

export interface MedicationSummary {
  slots: DoseSlotView[];
  total?: number;
  given: number;
  skipped: number;
  /** doses de antes do cadastro (contam como já feitas no progresso) */
  before: number;
  remaining?: number;
  progress?: number; // 0..1
  next?: DoseSlotView;
  needsReview: DoseSlotView[];
  finished: boolean;
  lastGiven?: DoseRecord;
}

export function summarize(med: Medication, now: ISODateTime = nowISO()): MedicationSummary {
  const total = plannedTotal(med);
  const horizon = addHoursDT(now, 24 * 30);
  const raw = computeSchedule(med, horizon);
  const byIndex = new Map(med.doses.map((d) => [d.index, d]));
  const slots: DoseSlotView[] = raw.map((s) => {
    const record = byIndex.get(s.index);
    return { ...s, record, status: slotStatus(s, record, now, med.trackedFrom) };
  });
  const given = med.doses.filter((d) => d.status === 'administrada').length;
  const skipped = med.doses.filter((d) => d.status === 'nao_administrada').length;
  const before = slots.filter((s) => s.status === 'anterior').length;
  const resolved = given + skipped + before;
  const remaining = total !== undefined ? Math.max(0, total - resolved) : undefined;
  const next = slots.find((s) => s.status === 'agora' || s.status === 'futura');
  const needsReview = slots.filter((s) => s.status === 'revisao');
  const lastGiven = [...med.doses]
    .filter((d) => d.status === 'administrada')
    .sort((a, b) => (a.givenAt ?? '').localeCompare(b.givenAt ?? ''))
    .pop();
  return {
    slots,
    total,
    given,
    skipped,
    before,
    remaining,
    progress: total ? resolved / total : undefined,
    next,
    needsReview,
    finished: total !== undefined && resolved >= total,
    lastGiven,
  };
}

/** Rótulo de frequência legível. */
export function describeSchedule(med: Medication): string {
  if (med.schedule.type === 'intervalo') {
    const h = med.schedule.hours;
    if (h === 24) return `Uma vez por dia, às ${med.firstTime}`;
    if (h % 24 === 0) return `A cada ${h / 24} dias (${h} horas)`;
    return `A cada ${h} horas`;
  }
  const names = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  return `${med.schedule.weekdays.slice().sort().map((w) => names[w]).join(', ')} às ${med.firstTime}`;
}

export function treatmentDay(med: Medication, date: string): number {
  return diffDays(date, med.startDate) + 1;
}
