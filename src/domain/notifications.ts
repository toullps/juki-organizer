// Regras de notificações: gera a lista de avisos a partir dos dados.
// Um aviso "cadastrado" não significa "enviado": o envio real é registrado em notificationState[key].shownAt.
import type { AppData, Attention, ISODateTime, Time } from '@/types';
import { addDays, addMinutesDT, combine, nowISO, today, fmtDate, diffDays } from './dates';
import { expandTasks } from './recurrence';
import { summarize } from './medication';
import { openInvoices, fmtMoney } from './finance';

export type NotificationSource = 'tarefa' | 'medicamento' | 'shoyo' | 'financeiro' | 'show' | 'wishlist';

export interface NotificationItem {
  key: string;
  title: string;
  body: string;
  /** horário do aviso (já considerando antecedência e adiamento) */
  at: ISODateTime;
  /** horário do compromisso em si */
  eventAt: ISODateTime;
  level: Attention;
  source: NotificationSource;
  link: string;
  done: boolean;
  snoozed: boolean;
  repeatMinutes?: number;
  med?: { medId: string; index: number };
  task?: { taskId: string; occurrence?: string };
}

export const DEFAULT_TIME: Time = '09:00';

export function offsetLabel(min: number): string {
  if (min === 0) return 'No horário';
  if (min < 60) return `${min} min antes`;
  if (min < 1440) return `${min / 60} h antes`;
  const d = Math.round(min / 1440);
  return `${d} ${d === 1 ? 'dia' : 'dias'} antes`;
}

export function buildNotifications(data: AppData, now: ISODateTime = nowISO(), defaultOffsets: number[] = [15]): NotificationItem[] {
  const ref = now.slice(0, 10);
  const from = addDays(ref, -7);
  const to = addDays(ref, 30);
  const items: NotificationItem[] = [];
  const st = data.notificationState;

  const push = (n: Omit<NotificationItem, 'done' | 'snoozed'> & { done?: boolean }) => {
    const s = st[n.key];
    const snoozed = !!s?.snoozeUntil && s.snoozeUntil > n.at;
    items.push({ ...n, at: snoozed ? s!.snoozeUntil! : n.at, done: !!n.done || s?.status === 'concluida' || s?.status === 'dispensada', snoozed });
  };

  // ---- Tarefas, lembretes e compromissos ----
  for (const inst of expandTasks(data.tasks, from, to)) {
    const t = inst.task;
    if (inst.cancelled || !inst.date) continue;
    const hasReminder = !!t.reminder || ((t.kind === 'compromisso' || t.kind === 'lembrete') && !!t.time);
    if (!hasReminder) continue;
    const eventAt = combine(inst.date, t.time ?? DEFAULT_TIME);
    const offsets = t.reminder?.offsets?.length ? t.reminder.offsets : t.kind === 'lembrete' ? [0] : defaultOffsets;
    for (const off of offsets) {
      push({
        key: `t:${inst.key}:${off}`,
        title: t.title,
        body: `${t.kind === 'compromisso' ? 'Compromisso' : t.kind === 'lembrete' ? 'Lembrete' : 'Tarefa'} · ${fmtDate(inst.date)}${t.time ? ' às ' + t.time : ''}${off ? ' · ' + offsetLabel(off) : ''}`,
        at: addMinutesDT(eventAt, -off),
        eventAt,
        level: t.reminder?.attention ?? (t.priority === 'alta' ? 'importante' : 'informativo'),
        source: 'tarefa',
        link: `/tarefas?t=${t.id}`,
        done: inst.done,
        repeatMinutes: t.reminder?.repeatMinutes,
        task: { taskId: t.id, occurrence: inst.occurrence },
      });
    }
  }

  // ---- Medicamentos do pet ----
  for (const med of data.medications) {
    if (med.archived) continue;
    const sum = summarize(med, now);
    for (const slot of sum.slots) {
      if (slot.scheduledAt.slice(0, 10) < from || slot.scheduledAt.slice(0, 10) > addDays(ref, 2)) continue;
      push({
        key: `m:${med.id}:${slot.index}`,
        title: `${data.pet.name}: ${med.name}`,
        body: slot.status === 'revisao'
          ? `Dose de ${fmtDate(slot.scheduledAt.slice(0, 10))} às ${slot.scheduledAt.slice(11)} precisa de revisão`
          : `Administração ${slot.index + 1}${sum.total ? ' de ' + sum.total : ''} · ${slot.scheduledAt.slice(11)}${med.dose ? ' · ' + med.dose + (med.unit ? ' ' + med.unit : '') : ''}`,
        at: slot.scheduledAt,
        eventAt: slot.scheduledAt,
        level: med.reminder?.attention ?? 'importante',
        source: 'medicamento',
        link: `/shoyo/medicamentos/${med.id}`,
        done: !!slot.record || slot.status === 'anterior',
        repeatMinutes: med.reminder?.repeatMinutes ?? 15,
        med: { medId: med.id, index: slot.index },
      });
    }
  }

  // ---- Consultas e retornos ----
  for (const v of data.visits) {
    if (v.date >= from && v.date <= to) {
      const eventAt = combine(v.date, v.time ?? DEFAULT_TIME);
      push({ key: `v:${v.id}`, title: `Consulta do ${data.pet.name}`, body: `${v.reason}${v.clinic ? ' · ' + v.clinic : ''} · ${fmtDate(v.date)}${v.time ? ' às ' + v.time : ''}`, at: addMinutesDT(eventAt, -60), eventAt, level: 'importante', source: 'shoyo', link: '/shoyo/consultas' });
    }
    if (v.returnDate && v.returnReminder && v.returnDate >= from && v.returnDate <= to) {
      const eventAt = combine(v.returnDate, DEFAULT_TIME);
      push({ key: `vr:${v.id}`, title: `Retorno veterinário do ${data.pet.name}`, body: `${v.reason} · retorno previsto para ${fmtDate(v.returnDate)}`, at: addMinutesDT(eventAt, -1440), eventAt, level: 'importante', source: 'shoyo', link: '/shoyo/consultas' });
    }
  }
  for (const p of data.preventives) {
    if (!p.nextDate || p.nextDate < from || p.nextDate > to) continue;
    const latest = data.preventives.filter((x) => x.name === p.name && x.type === p.type).sort((a, b) => b.appliedDate.localeCompare(a.appliedDate))[0];
    if (latest.id !== p.id) continue; // já foi aplicada uma mais recente
    const eventAt = combine(p.nextDate, DEFAULT_TIME);
    push({ key: `p:${p.id}`, title: `${p.name} do ${data.pet.name}`, body: `Próxima data prevista: ${fmtDate(p.nextDate)}`, at: addMinutesDT(eventAt, -1440 * 3), eventAt, level: 'informativo', source: 'shoyo', link: '/shoyo/preventivos' });
  }

  // ---- Financeiro ----
  for (const b of data.bills) {
    if (b.status !== 'pendente' || b.dueDate < addDays(ref, -30) || b.dueDate > to) continue;
    const eventAt = combine(b.dueDate, DEFAULT_TIME);
    push({ key: `b:${b.id}`, title: `Pagamento: ${b.description}`, body: `${fmtMoney(b.amount - (b.paidAmount ?? 0))} · vence em ${fmtDate(b.dueDate)}`, at: addMinutesDT(eventAt, -1440), eventAt, level: 'importante', source: 'financeiro', link: '/financeiro/contas' });
  }
  for (const inv of openInvoices(data, ref)) {
    if (inv.due > to) continue;
    const eventAt = combine(inv.due, DEFAULT_TIME);
    push({ key: `f:${inv.card.id}:${inv.key}`, title: `Fatura ${inv.card.name}`, body: `${fmtMoney(inv.remaining)} · vence em ${fmtDate(inv.due)}`, at: addMinutesDT(eventAt, -1440 * 2), eventAt, level: 'importante', source: 'financeiro', link: `/financeiro/cartoes/${inv.card.id}` });
  }

  // ---- Shows & viagens ----
  for (const ev of data.events) {
    if (ev.status !== 'ativo') continue;
    for (const r of ev.prepReminders) {
      if (!r.enabled) continue;
      const date = addDays(ev.date, -r.daysBefore);
      if (date < from || date > to) continue;
      push({ key: `e:${ev.id}:${r.id}`, title: `${ev.name}: ${r.text}`, body: `${r.daysBefore === 1 ? 'É amanhã!' : `Faltam ${r.daysBefore} dias`} · ${fmtDate(ev.date)}`, at: combine(date, '10:00'), eventAt: combine(ev.date, ev.showTime ?? '20:00'), level: 'informativo', source: 'show', link: `/shows/${ev.id}` });
    }
    for (const c of ev.checklist) {
      if (!c.reminder || !c.date || c.date < from || c.date > to) continue;
      push({ key: `c:${ev.id}:${c.id}`, title: c.text, body: `Preparação para ${ev.name}`, at: combine(c.date, DEFAULT_TIME), eventAt: combine(c.date, DEFAULT_TIME), level: 'informativo', source: 'show', link: `/shows/${ev.id}`, done: c.done });
    }
    if (ev.date >= ref && diffDays(ev.date, ref) <= 1) {
      push({ key: `ed:${ev.id}`, title: ev.name, body: diffDays(ev.date, ref) === 0 ? 'É hoje!' : 'É amanhã!', at: combine(ev.date, '08:00'), eventAt: combine(ev.date, ev.showTime ?? '20:00'), level: 'importante', source: 'show', link: `/shows/${ev.id}` });
    }
  }

  // ---- Wishlist: tempo para pensar ----
  for (const w of data.wishlist ?? []) {
    if (w.status !== 'quero' || !w.thinkUntil || w.confirmedAt || w.thinkUntil > to) continue;
    push({ key: `w:${w.id}:${w.thinkUntil}`, title: `Ainda quer "${w.title}"?`, body: w.thinkDays ? `Passaram ${w.thinkDays} dias desde que você colocou na wishlist. Confirme se continua.` : 'O tempo para pensar acabou. Confirme se continua.', at: combine(w.thinkUntil, '10:00'), eventAt: combine(w.thinkUntil, '10:00'), level: 'informativo', source: 'wishlist', link: '/wishlist' });
  }

  return items.sort((a, b) => a.at.localeCompare(b.at));
}

export interface NotificationGroups {
  atrasadas: NotificationItem[];
  hoje: NotificationItem[];
  proximas: NotificationItem[];
  concluidas: NotificationItem[];
}

export function groupNotifications(items: NotificationItem[], now: ISODateTime = nowISO()): NotificationGroups {
  const ref = now.slice(0, 10);
  const g: NotificationGroups = { atrasadas: [], hoje: [], proximas: [], concluidas: [] };
  for (const n of items) {
    if (n.done) {
      if (n.eventAt.slice(0, 10) >= addDays(ref, -7)) g.concluidas.push(n);
      continue;
    }
    if (n.eventAt < now && n.eventAt.slice(0, 10) < ref) g.atrasadas.push(n);
    else if (n.eventAt < now && n.at < now && n.source !== 'tarefa') g.atrasadas.push(n);
    else if (n.eventAt.slice(0, 10) === ref) g.hoje.push(n);
    else if (n.eventAt.slice(0, 10) <= addDays(ref, 14)) g.proximas.push(n);
  }
  g.concluidas.reverse();
  return g;
}

/** Está dentro do horário de silêncio? (suporta intervalos que cruzam a meia-noite) */
export function inQuietHours(time: Time, start: Time, end: Time): boolean {
  if (start === end) return false;
  return start < end ? time >= start && time < end : time >= start || time < end;
}

/** Avisos que devem ser exibidos agora pelo sistema (com repetição se não houver confirmação). */
export function dueForDisplay(items: NotificationItem[], state: AppData['notificationState'], now: ISODateTime): NotificationItem[] {
  return items.filter((n) => {
    if (n.done || n.at > now) return false;
    // não exibir avisos muito antigos (mais de 12h)
    if (addMinutesDT(n.at, 720) < now) return false;
    const s = state[n.key];
    if (!s?.shownAt) return true;
    if (!n.repeatMinutes) return false;
    if ((s.shownCount ?? 1) >= 3) return false; // evita excesso de repetição
    return addMinutesDT(s.shownAt.slice(0, 16), n.repeatMinutes) <= now;
  });
}

export function todayISO() { return today(); }
