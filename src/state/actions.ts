// Mutações de dados (lógica de negócio aplicada sobre um rascunho de AppData).
import type { AppData, Bill, CardPurchase, Category, EventExpense, ISODate, Note, Receivable, ShowEvent, Task, ActivityEntry } from '@/types';
import { uid } from '@/lib/id';
import { nowISO, today } from '@/domain/dates';
import { calcSettlement } from '@/domain/finance';
import { defaultChecklist, defaultPrepReminders } from '@/domain/events';

const stamp = () => new Date().toISOString();

export function logActivity(d: AppData, area: ActivityEntry['area'], text: string) {
  d.activity.unshift({ id: uid(), at: nowISO(), area, text });
  if (d.activity.length > 300) d.activity.length = 300;
}

// ---------------- Tarefas ----------------
export function addTask(d: AppData, t: Partial<Task> & { title: string }): Task {
  const task: Task = {
    id: uid(), kind: 'tarefa', category: 'pessoal', subtasks: [], attachmentIds: [], status: 'pendente',
    createdAt: stamp(), updatedAt: stamp(), ...t, title: t.title.trim(),
  };
  d.tasks.unshift(task);
  logActivity(d, task.category, `Criou "${task.title}"`);
  return task;
}

export function patchTask(d: AppData, id: string, patch: Partial<Task>) {
  const t = d.tasks.find((x) => x.id === id);
  if (!t) return;
  Object.assign(t, patch, { updatedAt: stamp() });
}

export function deleteTask(d: AppData, id: string) {
  const t = d.tasks.find((x) => x.id === id);
  d.tasks = d.tasks.filter((x) => x.id !== id);
  if (t) d.files = d.files.filter((f) => !(f.owner.kind === 'task' && f.owner.id === id));
}

/** Alterna conclusão de uma instância (simples ou ocorrência de rotina). */
export function toggleInstance(d: AppData, taskId: string, occurrence?: ISODate) {
  const t = d.tasks.find((x) => x.id === taskId);
  if (!t) return;
  if (occurrence && t.recurrence) {
    t.occurrences ??= {};
    const cur = t.occurrences[occurrence];
    if (cur?.status === 'concluida') {
      // volta ao estado anterior: se havia sido movida, não temos mais o destino; deixa pendente na data original
      delete t.occurrences[occurrence];
    } else {
      t.occurrences[occurrence] = { status: 'concluida', at: stamp(), movedTo: cur?.movedTo };
      logActivity(d, t.category, `Concluiu "${t.title}" (${occurrence.split('-').reverse().join('/')})`);
    }
  } else {
    const done = t.status === 'concluida';
    t.status = done ? 'pendente' : 'concluida';
    t.completedAt = done ? undefined : stamp();
    if (!done) logActivity(d, t.category, `Concluiu "${t.title}"`);
  }
  t.updatedAt = stamp();
}

/** Reagenda uma instância. `date` undefined = manter sem data (apenas tarefas simples). */
export function rescheduleInstance(d: AppData, taskId: string, occurrence: ISODate | undefined, date: ISODate | undefined) {
  const t = d.tasks.find((x) => x.id === taskId);
  if (!t) return;
  if (occurrence && t.recurrence) {
    t.occurrences ??= {};
    if (!date) t.occurrences[occurrence] = { status: 'cancelada', at: stamp() };
    else if (date === occurrence) delete t.occurrences[occurrence];
    else t.occurrences[occurrence] = { status: 'movida', movedTo: date, at: stamp() };
  } else {
    t.date = date;
    if (!date) t.time = undefined;
  }
  t.updatedAt = stamp();
}

export function cancelInstance(d: AppData, taskId: string, occurrence?: ISODate) {
  const t = d.tasks.find((x) => x.id === taskId);
  if (!t) return;
  if (occurrence && t.recurrence) {
    t.occurrences ??= {};
    t.occurrences[occurrence] = { status: 'cancelada', at: stamp() };
  } else t.status = 'cancelada';
  logActivity(d, t.category, `Cancelou "${t.title}"`);
}

/** Volta uma ocorrência pulada da rotina. */
export function restoreOccurrence(d: AppData, taskId: string, occurrence: ISODate) {
  const t = d.tasks.find((x) => x.id === taskId);
  if (t?.occurrences?.[occurrence]?.status === 'cancelada') delete t.occurrences[occurrence];
}

/** Pausa a rotina num período (feriado, férias). */
export function addPause(d: AppData, taskId: string, from: ISODate, to: ISODate, label?: string) {
  const t = d.tasks.find((x) => x.id === taskId);
  if (!t) return;
  const [a, b] = from <= to ? [from, to] : [to, from];
  t.pauses = [...(t.pauses ?? []), { id: uid(), from: a, to: b, label: label?.trim() || undefined }].sort((x, y) => x.from.localeCompare(y.from));
  logActivity(d, t.category, `Pausou "${t.title}"`);
}

export function removePause(d: AppData, taskId: string, pauseId: string) {
  const t = d.tasks.find((x) => x.id === taskId);
  if (t) t.pauses = (t.pauses ?? []).filter((p) => p.id !== pauseId);
}

// ---------------- Notas ----------------
export function addNote(d: AppData, n: Partial<Note> & { title: string }): Note {
  const note: Note = { id: uid(), content: '', kind: 'nota', inbox: true, attachmentIds: [], createdAt: nowISO(), updatedAt: nowISO(), ...n };
  d.notes.unshift(note);
  return note;
}

export function noteToTask(d: AppData, noteId: string, kind: Task['kind'] = 'tarefa', date?: ISODate): Task | undefined {
  const n = d.notes.find((x) => x.id === noteId);
  if (!n) return;
  const t = addTask(d, { title: n.title, description: n.content || undefined, kind, date: date ?? (kind === 'lembrete' ? today() : undefined), category: n.area ?? (n.subjectId ? 'faculdade' : 'pessoal'), subjectId: n.subjectId });
  n.inbox = false;
  return t;
}

// ---------------- Shoyo ----------------
export function recordDose(d: AppData, medId: string, index: number, scheduledAt: string, status: 'administrada' | 'nao_administrada', givenAt?: string, note?: string) {
  const m = d.medications.find((x) => x.id === medId);
  if (!m) return;
  m.doses = m.doses.filter((x) => x.index !== index);
  m.doses.push({ id: uid(), index, scheduledAt, status, givenAt: status === 'administrada' ? givenAt ?? nowISO() : undefined, note, recordedAt: stamp() });
  m.doses.sort((a, b) => a.index - b.index);
  d.notificationState[`m:${medId}:${index}`] = { ...d.notificationState[`m:${medId}:${index}`], status: 'concluida', doneAt: stamp() };
  logActivity(d, 'shoyo', `${status === 'administrada' ? 'Administrou' : 'Registrou como não administrada'} ${m.name}`);
}

export function removeDose(d: AppData, medId: string, index: number) {
  const m = d.medications.find((x) => x.id === medId);
  if (!m) return;
  m.doses = m.doses.filter((x) => x.index !== index);
  delete d.notificationState[`m:${medId}:${index}`];
}

// ---------------- Financeiro ----------------
export function ensureContact(d: AppData, name: string | undefined, existingId?: string): string | undefined {
  if (existingId) return existingId;
  const n = name?.trim();
  if (!n) return undefined;
  const found = d.contacts.find((c) => c.name.toLowerCase() === n.toLowerCase());
  if (found) return found.id;
  const id = uid();
  d.contacts.push({ id, name: n, kind: 'pessoa' });
  return id;
}

export function payBill(d: AppData, id: string, amount: number, date: ISODate, updateAccountId?: string) {
  const b = d.bills.find((x) => x.id === id);
  if (!b) return;
  const already = b.paidAmount ?? 0;
  const paid = Math.min(b.amount, already + amount);
  b.paidAmount = paid;
  if (paid >= b.amount) {
    b.status = 'paga';
    b.paidAt = date;
  }
  if (updateAccountId) {
    const acc = d.accounts.find((a) => a.id === updateAccountId);
    if (acc) {
      acc.balance -= paid - already;
      acc.updatedAt = stamp();
    }
  }
  logActivity(d, 'financeiro', `Pagou ${b.description}`);
}

export function receive(d: AppData, id: string, date: ISODate, updateAccountId?: string) {
  const r = d.receivables.find((x) => x.id === id);
  if (!r) return;
  r.status = 'recebido';
  r.receivedAt = date;
  if (updateAccountId) {
    const acc = d.accounts.find((a) => a.id === updateAccountId);
    if (acc) {
      acc.balance += r.amount;
      acc.updatedAt = stamp();
    }
  }
  logActivity(d, 'financeiro', `Recebeu ${r.description}`);
}

/** Registra um acerto: os lançamentos originais NÃO são apagados, apenas marcados como compensados. */
export function registerSettlement(d: AppData, contactId: string, receivableIds: string[], billIds: string[], note?: string) {
  const rs = d.receivables.filter((r) => receivableIds.includes(r.id));
  const bs = d.bills.filter((b) => billIds.includes(b.id));
  const calc = calcSettlement(rs, bs);
  const id = uid();
  d.settlements.unshift({ id, contactId, createdAt: stamp(), receivableIds, billIds, theyOwe: calc.theyOwe, iOwe: calc.iOwe, net: calc.net, status: calc.net === 0 ? 'quitado' : 'registrado', settledAt: calc.net === 0 ? today() : undefined, note });
  for (const r of rs) { r.status = 'compensado'; r.settlementId = id; }
  for (const b of bs) { b.status = 'compensada'; b.settlementId = id; }
  logActivity(d, 'financeiro', `Registrou acerto com ${d.contacts.find((c) => c.id === contactId)?.name ?? 'contato'}`);
  return id;
}

export function undoSettlement(d: AppData, id: string) {
  const s = d.settlements.find((x) => x.id === id);
  if (!s) return;
  for (const r of d.receivables) if (r.settlementId === id) { r.status = 'pendente'; r.settlementId = undefined; }
  for (const b of d.bills) if (b.settlementId === id) { b.status = 'pendente'; b.settlementId = undefined; }
  d.settlements = d.settlements.filter((x) => x.id !== id);
}

export function deleteBill(d: AppData, id: string) {
  d.bills = d.bills.filter((b) => b.id !== id);
  for (const ev of d.events) for (const e of ev.expenses) if (e.linkedBillId === id) { e.linkedBillId = undefined; e.financeMode = 'planejamento'; e.status = 'planejado'; }
}
export function deletePurchase(d: AppData, id: string) {
  d.purchases = d.purchases.filter((p) => p.id !== id);
  for (const ev of d.events) for (const e of ev.expenses) if (e.linkedPurchaseId === id) { e.linkedPurchaseId = undefined; e.financeMode = 'planejamento'; e.status = 'planejado'; }
}

// ---------------- Shows & Viagens ----------------
export function addEvent(d: AppData, name: string, date: ISODate, hasTrip = false): ShowEvent {
  const ev: ShowEvent = {
    id: uid(), name: name.trim(), date, status: 'ativo', ticket: { status: 'nao_comprado', fileIds: [] }, hasTrip,
    trip: { legs: [] }, lodging: { status: 'indefinida', fileIds: [] }, expenses: [], checklist: defaultChecklist(hasTrip), itinerary: [],
    prepReminders: defaultPrepReminders(), photoFileIds: [], createdAt: stamp(),
  };
  d.events.unshift(ev);
  logActivity(d, 'shows', `Criou o evento "${ev.name}"`);
  return ev;
}

export interface ExpenseFinanceInput {
  cardId?: string;
  installments?: number;
  purchaseDate?: ISODate;
  dueDate?: ISODate;
  contactId?: string;
}

/**
 * Cria ou atualiza o lançamento financeiro vinculado a uma despesa, sem duplicar valores:
 * a despesa guarda apenas o vínculo; o valor real vive na conta/compra do Financeiro.
 */
export function syncExpenseFinance(d: AppData, ev: ShowEvent, e: EventExpense, input: ExpenseFinanceInput = {}) {
  const amount = e.actual ?? e.estimated;
  const desc = `${e.description} · ${ev.name}`;
  // remove vínculos que não se aplicam mais
  if (e.financeMode !== 'conta' && e.linkedBillId) { d.bills = d.bills.filter((b) => b.id !== e.linkedBillId); e.linkedBillId = undefined; }
  if (e.financeMode !== 'cartao' && e.linkedPurchaseId) { d.purchases = d.purchases.filter((p) => p.id !== e.linkedPurchaseId); e.linkedPurchaseId = undefined; }

  if (e.financeMode === 'conta') {
    let bill: Bill | undefined = d.bills.find((b) => b.id === e.linkedBillId);
    if (!bill) {
      bill = { id: uid(), description: desc, amount, dueDate: input.dueDate ?? e.plannedPayDate ?? ev.date, category: 'Shows e viagens', status: 'pendente', contactId: input.contactId, origin: { eventId: ev.id, expenseId: e.id } };
      d.bills.push(bill);
      e.linkedBillId = bill.id;
    } else {
      bill.description = desc;
      bill.amount = amount;
      if (input.dueDate ?? e.plannedPayDate) bill.dueDate = (input.dueDate ?? e.plannedPayDate)!;
    }
    e.status = bill.status === 'paga' ? 'pago' : 'a_pagar';
  } else if (e.financeMode === 'cartao') {
    const cardId = input.cardId ?? e.cardId ?? d.cards[0]?.id;
    if (!cardId) { e.financeMode = 'planejamento'; return; }
    e.cardId = cardId;
    let p: CardPurchase | undefined = d.purchases.find((x) => x.id === e.linkedPurchaseId);
    if (!p) {
      p = { id: uid(), cardId, description: desc, amount, date: input.purchaseDate ?? e.paidDate ?? today(), category: 'Shows e viagens', installments: input.installments ?? e.installments ?? 1, origin: { eventId: ev.id, expenseId: e.id } };
      d.purchases.push(p);
      e.linkedPurchaseId = p.id;
    } else {
      Object.assign(p, { description: desc, amount, cardId, installments: input.installments ?? e.installments ?? p.installments });
    }
    e.status = 'a_pagar';
  } else if (e.financeMode === 'pago') {
    e.status = 'pago';
    e.paidDate ??= today();
  }
}

export function removeExpense(d: AppData, eventId: string, expenseId: string) {
  const ev = d.events.find((x) => x.id === eventId);
  if (!ev) return;
  const e = ev.expenses.find((x) => x.id === expenseId);
  if (e?.linkedBillId) d.bills = d.bills.filter((b) => b.id !== e.linkedBillId);
  if (e?.linkedPurchaseId) d.purchases = d.purchases.filter((p) => p.id !== e.linkedPurchaseId);
  ev.expenses = ev.expenses.filter((x) => x.id !== expenseId);
}

export function deleteEvent(d: AppData, id: string) {
  const ev = d.events.find((x) => x.id === id);
  if (!ev) return;
  for (const e of ev.expenses) removeExpense(d, id, e.id);
  d.tasks = d.tasks.filter((t) => t.eventId !== id || t.status === 'concluida');
  d.events = d.events.filter((x) => x.id !== id);
}

export const CATEGORY_LABEL: Record<Category, string> = { pessoal: 'Pessoal', faculdade: 'Faculdade', trabalho: 'Trabalho', outra: 'Outra' };

export function addReceivable(d: AppData, r: Omit<Receivable, 'id' | 'status'> & { status?: Receivable['status'] }) {
  const rec: Receivable = { id: uid(), status: 'pendente', ...r };
  d.receivables.push(rec);
  return rec;
}
export function addBill(d: AppData, b: Omit<Bill, 'id' | 'status'> & { status?: Bill['status'] }) {
  const bill: Bill = { id: uid(), status: 'pendente', ...b };
  d.bills.push(bill);
  return bill;
}
