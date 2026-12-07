// Regras de Shows & Viagens: orçamento, integração com o financeiro e preparação.
import type { AppData, Bill, ChecklistItem, EventExpense, ExpenseStatus, ISODate, ShowEvent } from '@/types';
import { buildInvoice, invoiceItems } from './finance';
import { addDays, diffDays, today } from './dates';
import { uid } from '@/lib/id';

export interface ExpenseView {
  expense: EventExpense;
  real?: number; // valor real comprometido
  paid: number; // valor efetivamente pago
  toPay: number;
  status: ExpenseStatus;
  bill?: Bill;
}

export function expenseView(e: EventExpense, data: Pick<AppData, 'bills' | 'purchases' | 'cards' | 'cardPayments'>, ref: ISODate = today()): ExpenseView {
  if (e.status === 'cancelado') return { expense: e, paid: 0, toPay: 0, status: 'cancelado' };
  if (e.financeMode === 'conta' && e.linkedBillId) {
    const bill = data.bills.find((b) => b.id === e.linkedBillId);
    if (bill) {
      const paid = bill.status === 'paga' ? bill.paidAmount ?? bill.amount : bill.paidAmount ?? 0;
      const status: ExpenseStatus = bill.status === 'cancelada' ? 'cancelado' : bill.status === 'paga' ? 'pago' : paid > 0 ? 'parcial' : 'a_pagar';
      return { expense: e, real: bill.amount, paid, toPay: status === 'cancelado' ? 0 : Math.max(0, bill.amount - paid), status, bill };
    }
  }
  if (e.financeMode === 'cartao' && e.linkedPurchaseId) {
    const purchase = data.purchases.find((p) => p.id === e.linkedPurchaseId);
    const card = purchase && data.cards.find((c) => c.id === purchase.cardId);
    if (purchase && card) {
      let paid = 0;
      for (const [key, items] of invoiceItems(card, [purchase])) {
        const inv = buildInvoice(card, key, data.purchases, data.cardPayments, ref);
        if (inv.status === 'paga') paid += items.reduce((s, i) => s + i.amount, 0);
      }
      const status: ExpenseStatus = paid >= purchase.amount ? 'pago' : paid > 0 ? 'parcial' : 'a_pagar';
      return { expense: e, real: purchase.amount, paid, toPay: purchase.amount - paid, status };
    }
  }
  if (e.financeMode === 'pago') {
    const real = e.actual ?? e.estimated;
    return { expense: e, real, paid: real, toPay: 0, status: 'pago' };
  }
  // apenas planejamento: não gera lançamento financeiro
  const real = e.actual;
  const paid = e.status === 'pago' ? real ?? e.estimated : e.status === 'parcial' ? e.actual ?? 0 : 0;
  const toPay = e.status === 'a_pagar' ? e.estimated : e.status === 'parcial' ? Math.max(0, e.estimated - paid) : 0;
  return { expense: e, real: e.status === 'pago' ? real ?? e.estimated : real, paid, toPay, status: e.status };
}

export interface BudgetSummary {
  planned: number;
  spent: number; // gasto real comprometido
  paid: number;
  toPay: number;
  difference: number; // planejado - gasto real
  views: ExpenseView[];
}

export function eventBudget(ev: ShowEvent, data: Pick<AppData, 'bills' | 'purchases' | 'cards' | 'cardPayments'>, ref: ISODate = today()): BudgetSummary {
  const views = ev.expenses.map((e) => expenseView(e, data, ref));
  const active = views.filter((v) => v.status !== 'cancelado');
  const planned = active.reduce((s, v) => s + v.expense.estimated, 0);
  const spent = active.reduce((s, v) => s + (v.real ?? 0), 0);
  const paid = active.reduce((s, v) => s + v.paid, 0);
  const toPay = active.reduce((s, v) => s + v.toPay, 0);
  return { planned, spent, paid, toPay, difference: planned - spent, views };
}

export interface UpcomingPayment { date: ISODate; description: string; amount: number; source: 'conta' | 'cartao' | 'planejado' }

export function eventUpcomingPayments(ev: ShowEvent, data: AppData, ref: ISODate = today()): UpcomingPayment[] {
  const out: UpcomingPayment[] = [];
  for (const e of ev.expenses) {
    if (e.status === 'cancelado') continue;
    if (e.financeMode === 'conta' && e.linkedBillId) {
      const bill = data.bills.find((b) => b.id === e.linkedBillId);
      if (bill && bill.status === 'pendente') out.push({ date: bill.dueDate, description: bill.description, amount: bill.amount - (bill.paidAmount ?? 0), source: 'conta' });
    } else if (e.financeMode === 'cartao' && e.linkedPurchaseId) {
      const p = data.purchases.find((x) => x.id === e.linkedPurchaseId);
      const card = p && data.cards.find((c) => c.id === p.cardId);
      if (p && card) {
        for (const [key, items] of invoiceItems(card, [p])) {
          const inv = buildInvoice(card, key, data.purchases, data.cardPayments, ref);
          if (inv.status === 'paga') continue;
          for (const it of items) out.push({ date: inv.due, description: `${p.description} (${it.installment}/${it.of}) · fatura ${card.name}`, amount: it.amount, source: 'cartao' });
        }
      }
    } else if (e.financeMode === 'planejamento' && e.status === 'a_pagar' && e.plannedPayDate) {
      out.push({ date: e.plannedPayDate, description: e.description, amount: e.estimated, source: 'planejado' });
    }
  }
  return out.filter((p) => p.date >= addDays(ref, -60)).sort((a, b) => a.date.localeCompare(b.date));
}

export function checklistProgress(items: ChecklistItem[]) {
  const done = items.filter((i) => i.done).length;
  return { done, total: items.length, ratio: items.length ? done / items.length : 0 };
}

export function planningStatus(ev: ShowEvent): { label: string; tone: 'ok' | 'atencao' | 'neutro' } {
  if (ev.status === 'cancelado') return { label: 'Cancelado', tone: 'neutro' };
  if (ev.status === 'concluido') return { label: 'Concluído', tone: 'ok' };
  const p = checklistProgress(ev.checklist);
  const ticketOk = ev.ticket.status === 'comprado';
  const lodgingOk = !ev.hasTrip || ['reservada', 'gratuita', 'casa_de_alguem'].includes(ev.lodging.status);
  if (ticketOk && lodgingOk && p.ratio >= 0.99) return { label: 'Tudo pronto', tone: 'ok' };
  if (ticketOk && lodgingOk) return { label: `Preparação ${Math.round(p.ratio * 100)}%`, tone: 'neutro' };
  return { label: 'Em planejamento', tone: 'atencao' };
}

export const TICKET_STATUS_LABEL: Record<string, string> = {
  nao_comprado: 'Ainda não comprado',
  planejado: 'Compra planejada',
  aguardando_pagamento: 'Aguardando pagamento',
  comprado: 'Comprado',
  cancelado: 'Cancelado',
  reembolsado: 'Reembolsado',
};
export const LODGING_STATUS_LABEL: Record<string, string> = {
  indefinida: 'Ainda não definida',
  pesquisando: 'Pesquisando opções',
  planejada: 'Reserva planejada',
  reservada: 'Reserva realizada',
  gratuita: 'Hospedagem gratuita',
  casa_de_alguem: 'Vou ficar na casa de alguém',
  cancelada: 'Cancelada',
};
export const LODGING_FREE = new Set(['gratuita', 'casa_de_alguem']);
export const EXPENSE_CATEGORY_LABEL: Record<string, string> = {
  ingresso: 'Ingresso',
  transporte: 'Transporte',
  passagens: 'Passagens',
  hospedagem: 'Hospedagem',
  alimentacao: 'Alimentação',
  transporte_local: 'Transporte local',
  compras: 'Compras',
  outros: 'Outros gastos',
};
export const EXPENSE_STATUS_LABEL: Record<string, string> = {
  planejado: 'Apenas planejado',
  a_pagar: 'A pagar',
  parcial: 'Parcialmente pago',
  pago: 'Pago',
  cancelado: 'Cancelado',
};
export const TRANSPORT_LABEL: Record<string, string> = {
  onibus: 'Ônibus', aviao: 'Avião', carro: 'Carro', trem: 'Trem', carona: 'Carona', app: 'Aplicativo/táxi', outro: 'Outro',
};

export function defaultChecklist(hasTrip: boolean): ChecklistItem[] {
  const groups: [string, string[]][] = [
    ...(hasTrip ? [['Antes da viagem', ['Comprar ingresso', 'Comprar passagem', 'Organizar hospedagem', 'Conferir documentos', 'Separar dinheiro', 'Conferir reservas']] as [string, string[]]] : [['Antes do show', ['Comprar ingresso']] as [string, string[]]]),
    ['Preparação para o show', ['Conferir ingresso', 'Verificar regras do evento', 'Separar roupa', 'Preparar bolsa', 'Carregar celular', 'Separar carregador e bateria portátil', 'Conferir documentos', 'Verificar transporte até o local']],
    ...(hasTrip ? [['Durante a viagem', ['Fazer check-in', 'Conferir endereço da hospedagem', 'Conferir horários', 'Guardar comprovantes']] as [string, string[]]] : []),
  ];
  return groups.flatMap(([group, items]) => items.map((text) => ({ id: uid(), text, group, done: false })));
}

export function defaultPrepReminders() {
  return [
    { id: uid(), daysBefore: 30, text: 'Revisar orçamento', enabled: true },
    { id: uid(), daysBefore: 15, text: 'Conferir transporte e hospedagem', enabled: true },
    { id: uid(), daysBefore: 7, text: 'Revisar checklist', enabled: true },
    { id: uid(), daysBefore: 1, text: 'Conferir ingresso e documentos', enabled: true },
  ];
}

export function daysUntil(ev: ShowEvent, ref: ISODate = today()) {
  return diffDays(ev.date, ref);
}
