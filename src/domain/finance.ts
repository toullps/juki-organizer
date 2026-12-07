// Cálculos financeiros. Todos os valores em centavos (inteiros) para evitar erros de arredondamento.
import type { AppData, Bill, CardPayment, CardPurchase, CreditCard, ISODate, Receivable } from '@/types';
import { addMonthKey, daysInMonth, monthKey, pad, today } from './dates';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export function fmtMoney(cents: number): string {
  return BRL.format(cents / 100);
}
/** Converte "1.234,56" / "1234.56" / "50" em centavos. */
export function parseMoney(input: string | number): number {
  if (typeof input === 'number') return Math.round(input * 100);
  let s = input.replace(/[^\d,.-]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}
export function centsToInput(cents?: number): string {
  if (cents === undefined) return '';
  return (cents / 100).toFixed(2).replace('.', ',');
}

// ---------------- Cartões e faturas ----------------
// Convenção: a fatura é identificada pelo mês de FECHAMENTO (AAAA-MM).
// Compras feitas ANTES do dia de fechamento entram na fatura que fecha naquele mês;
// compras feitas NO dia do fechamento ou depois entram na fatura do mês seguinte.
// O vencimento cai no mesmo mês do fechamento se dueDay > closingDay; caso contrário, no mês seguinte.

function clampDay(key: string, day: number): ISODate {
  const [y, m] = key.split('-').map(Number);
  return `${key}-${pad(Math.min(day, daysInMonth(y, m - 1)))}`;
}

export function closingDate(card: CreditCard, invoiceKey: string): ISODate {
  return clampDay(invoiceKey, card.closingDay);
}
export function dueDate(card: CreditCard, invoiceKey: string): ISODate {
  const dueKey = card.dueDay > card.closingDay ? invoiceKey : addMonthKey(invoiceKey, 1);
  return clampDay(dueKey, card.dueDay);
}

/** Mês de fechamento da fatura em que uma compra feita em `date` entra. */
export function invoiceKeyForPurchase(card: CreditCard, date: ISODate): string {
  const key = monthKey(date);
  return date < closingDate(card, key) ? key : addMonthKey(key, 1);
}

/** Divide um valor em N parcelas; a diferença de centavos vai para a primeira parcela. */
export function splitInstallments(total: number, n: number): number[] {
  const count = Math.max(1, Math.floor(n));
  const base = Math.floor(total / count);
  const rest = total - base * count;
  return Array.from({ length: count }, (_, i) => (i === 0 ? base + rest : base));
}

export interface InvoiceItem {
  purchase: CardPurchase;
  installment: number; // 1-based
  of: number;
  amount: number;
}

export type InvoiceStatus = 'aberta' | 'fechada' | 'paga' | 'parcial' | 'futura';

export interface Invoice {
  key: string;
  card: CreditCard;
  closing: ISODate;
  due: ISODate;
  items: InvoiceItem[];
  total: number;
  paid: number;
  remaining: number;
  payments: CardPayment[];
  status: InvoiceStatus;
}

export function invoiceItems(card: CreditCard, purchases: CardPurchase[]): Map<string, InvoiceItem[]> {
  const map = new Map<string, InvoiceItem[]>();
  for (const p of purchases) {
    if (p.cardId !== card.id) continue;
    const first = invoiceKeyForPurchase(card, p.date);
    const parts = splitInstallments(p.amount, p.installments || 1);
    parts.forEach((amount, i) => {
      const key = addMonthKey(first, i);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push({ purchase: p, installment: i + 1, of: parts.length, amount });
    });
  }
  return map;
}

export function buildInvoice(card: CreditCard, key: string, purchases: CardPurchase[], payments: CardPayment[], ref: ISODate = today()): Invoice {
  const items = (invoiceItems(card, purchases).get(key) ?? []).sort((a, b) => a.purchase.date.localeCompare(b.purchase.date));
  const pays = payments.filter((p) => p.cardId === card.id && p.invoiceKey === key);
  const total = items.reduce((s, i) => s + i.amount, 0);
  const paid = pays.reduce((s, p) => s + p.amount, 0);
  const closing = closingDate(card, key);
  const due = dueDate(card, key);
  const currentKey = currentInvoiceKey(card, ref);
  let status: InvoiceStatus;
  if (total > 0 && paid >= total) status = 'paga';
  else if (key === currentKey) status = 'aberta';
  else if (key > currentKey) status = 'futura';
  else status = paid > 0 ? 'parcial' : total === 0 ? 'paga' : 'fechada';
  return { key, card, closing, due, items, total, paid, remaining: Math.max(0, total - paid), payments: pays, status };
}

/** Fatura "atual" (ainda aberta para novas compras) na data de referência. */
export function currentInvoiceKey(card: CreditCard, ref: ISODate = today()): string {
  return invoiceKeyForPurchase(card, ref);
}

export interface CardOverview {
  current: Invoice;
  closed?: Invoice;
  next: Invoice;
  usedLimit: number;
  availableLimit: number;
}

export function cardOverview(card: CreditCard, purchases: CardPurchase[], payments: CardPayment[], ref: ISODate = today()): CardOverview {
  const cur = currentInvoiceKey(card, ref);
  const current = buildInvoice(card, cur, purchases, payments, ref);
  const closedInv = buildInvoice(card, addMonthKey(cur, -1), purchases, payments, ref);
  const next = buildInvoice(card, addMonthKey(cur, 1), purchases, payments, ref);
  // limite comprometido: tudo que ainda não foi pago (inclui parcelas futuras)
  const all = invoiceItems(card, purchases);
  let used = 0;
  for (const [key, items] of all) {
    const total = items.reduce((s, i) => s + i.amount, 0);
    const paid = payments.filter((p) => p.cardId === card.id && p.invoiceKey === key).reduce((s, p) => s + p.amount, 0);
    used += Math.max(0, total - paid);
  }
  return { current, closed: closedInv.total > 0 ? closedInv : undefined, next, usedLimit: used, availableLimit: card.limit - used };
}

/** Lista de faturas com valor em aberto (fechadas não pagas e a atual), para o painel financeiro. */
export function openInvoices(data: Pick<AppData, 'cards' | 'purchases' | 'cardPayments'>, ref: ISODate = today()): Invoice[] {
  const out: Invoice[] = [];
  for (const card of data.cards) {
    const keys = [...invoiceItems(card, data.purchases).keys()].sort();
    const cur = currentInvoiceKey(card, ref);
    for (const k of keys) {
      if (k > cur) continue;
      const inv = buildInvoice(card, k, data.purchases, data.cardPayments, ref);
      if (inv.remaining > 0) out.push(inv);
    }
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

// ---------------- Acertos entre pessoas ----------------
export interface SettlementCalc {
  theyOwe: number; // valores que a pessoa me deve (a receber)
  iOwe: number; // valores que eu devo a ela (a pagar)
  net: number; // positivo: a pessoa me paga; negativo: eu pago
  direction: 'receber' | 'pagar' | 'quite';
}

export function calcSettlement(receivables: Pick<Receivable, 'amount'>[], bills: Pick<Bill, 'amount'>[]): SettlementCalc {
  const theyOwe = receivables.reduce((s, r) => s + r.amount, 0);
  const iOwe = bills.reduce((s, b) => s + b.amount, 0);
  const net = theyOwe - iOwe;
  return { theyOwe, iOwe, net, direction: net > 0 ? 'receber' : net < 0 ? 'pagar' : 'quite' };
}

export function settlementSentence(name: string, calc: SettlementCalc): string {
  if (calc.direction === 'quite') return `Os valores se compensam: ninguém precisa pagar nada.`;
  if (calc.direction === 'receber') return `${name} precisa pagar ${fmtMoney(calc.net)} para você.`;
  return `Você precisa pagar ${fmtMoney(-calc.net)} para ${name}.`;
}

/** Itens em aberto com um contato (candidatos a acerto). */
export function openWithContact(data: Pick<AppData, 'bills' | 'receivables'>, contactId: string) {
  return {
    receivables: data.receivables.filter((r) => r.contactId === contactId && r.status === 'pendente'),
    bills: data.bills.filter((b) => b.contactId === contactId && b.status === 'pendente'),
  };
}

// ---------------- Painel ----------------
export interface FinanceSummary {
  available: number; // dinheiro em conta (informado)
  toReceive: number; // a receber pendente (não somado ao saldo real)
  toPay: number; // contas pendentes
  invoicesOpen: number; // faturas em aberto (fechadas + atual)
  forecast: number; // saldo previsto
  overdueBills: Bill[];
  upcomingBills: Bill[];
}

export function financeSummary(data: AppData, ref: ISODate = today()): FinanceSummary {
  const available = data.accounts.reduce((s, a) => s + a.balance, 0);
  const pendingR = data.receivables.filter((r) => r.status === 'pendente');
  const pendingB = data.bills.filter((b) => b.status === 'pendente');
  const toReceive = pendingR.reduce((s, r) => s + r.amount, 0);
  const toPay = pendingB.reduce((s, b) => s + (b.amount - (b.paidAmount ?? 0)), 0);
  const invoicesOpen = openInvoices(data, ref).reduce((s, i) => s + i.remaining, 0);
  return {
    available,
    toReceive,
    toPay,
    invoicesOpen,
    forecast: available + toReceive - toPay - invoicesOpen,
    overdueBills: pendingB.filter((b) => b.dueDate < ref).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    upcomingBills: pendingB.filter((b) => b.dueDate >= ref).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
  };
}

export interface MonthHistory { key: string; pago: number; recebido: number; cartao: number }

/** Histórico mensal: contas pagas, valores recebidos e gastos no cartão (por mês da compra/parcela). */
export function monthlyHistory(data: AppData, months = 6, ref: ISODate = today()): MonthHistory[] {
  const end = monthKey(ref);
  const keys = Array.from({ length: months }, (_, i) => addMonthKey(end, i - months + 1));
  const rows = new Map(keys.map((k) => [k, { key: k, pago: 0, recebido: 0, cartao: 0 }]));
  for (const b of data.bills) if (b.status === 'paga' && b.paidAt) rows.get(monthKey(b.paidAt)) && (rows.get(monthKey(b.paidAt))!.pago += b.paidAmount ?? b.amount);
  for (const r of data.receivables) if (r.status === 'recebido' && r.receivedAt) rows.get(monthKey(r.receivedAt)) && (rows.get(monthKey(r.receivedAt))!.recebido += r.amount);
  for (const card of data.cards) {
    for (const [key, items] of invoiceItems(card, data.purchases)) {
      const row = rows.get(key);
      if (row) row.cartao += items.reduce((s, i) => s + i.amount, 0);
    }
  }
  return keys.map((k) => rows.get(k)!);
}

export const BILL_CATEGORIES = ['Moradia', 'Faculdade', 'Saúde', 'Shoyo', 'Transporte', 'Alimentação', 'Lazer', 'Shows e viagens', 'Assinaturas', 'Outros'];
