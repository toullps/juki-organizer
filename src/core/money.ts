import type { Change, Ctx } from './actions';
import { parseCapture } from './capture';
import { addDays, addMonths, lastDayOfMonth, monthStart, range, type Day } from './dates';
import { all, get, type CreditCard, type Db, type Debt, type Invoice, type Jar, type Money, type MoneyOcc, type Rec, type Wish } from './model';
import { occursOn } from './recurrence';

/* ---------- texto ---------- */
export const brl = (cents: number): string => `${cents < 0 ? '−' : ''}R$ ${(Math.abs(cents) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const NUM = '(?:\\d{1,3}(?:\\.\\d{3})+|\\d+)(?:,\\d{1,2})?';
/** "1.234,5", "45" e "45.90" viram centavos. */
export function parseCents(text: string): number | undefined {
  const t = text.replace(/R\$|\s/gi, '');
  const m = /^\d+\.\d{1,2}$/.test(t) ? t : new RegExp(`^${NUM}$`).test(t) ? t.replace(/\./g, '').replace(',', '.') : undefined;
  const n = m === undefined ? NaN : Math.round(Number(m) * 100);
  return Number.isSafeInteger(n) && n < 1e12 ? n : undefined;
}
export interface ParsedMoney { title: string; cents?: number; date?: Day; times?: number }
/** Entende "mercado 45,90 ontem" e "tênis R$ 300 em 3x". */
export function parseMoney(text: string, today: Day): ParsedMoney {
  let rest = ` ${text.trim()} `;
  let times: number | undefined;
  let cents: number | undefined;
  let date: Day | undefined;
  rest = rest.replace(/\s(?:em\s+)?(\d{1,2})\s?x(?=\s|$)/i, (all, n) => { const v = Number(n); if (v < 2 || v > 72) return all; times = v; return ' '; });
  rest = rest.replace(/\sontem(?=\s|$)/i, () => { date = addDays(today, -1); return ' '; });
  // Data antes do valor: assim "10/01" e "dia 5/02" não viram dinheiro.
  if (!date) { const p = parseCapture(rest, today); if (p.date && !p.time) { date = p.date; rest = ` ${p.title} `; } }
  const tries = [new RegExp(`\\sR\\$\\s?(${NUM})(?:\\s?reais)?(?=\\s|$)`, 'i'), new RegExp(`\\s(${NUM}|\\d+\\.\\d{2})\\s?reais(?=\\s|$)`, 'i'), /\s((?:\d{1,3}(?:\.\d{3})+|\d+),\d{1,2}|\d+\.\d{2})(?=\s|$)/, new RegExp(`\\s(${NUM})(?=\\s*$)`), new RegExp(`\\s(${NUM})(?=\\s)`)];
  for (const re of tries) {
    const m = rest.match(re);
    const v = m && parseCents(m[1]);
    if (m && v) { cents = v; rest = rest.replace(m[0], ' '); break; }
  }
  const title = rest.replace(/\s+/g, ' ').trim().replace(/\s(?:de|por|no valor de|em|,)$/i, '');
  return { title, cents, date, times };
}

/* ---------- fora do cartão ---------- */
/** Uma conta ou recebimento em um dia. Para o que se repete, há uma linha por ocorrência. */
export interface Line { key: string; money: Money; date: Day; cents: number; paid: boolean; paidOn?: Day; occ: boolean }
export const moneyOccId = (id: string, date: Day) => `mocc:${id}:${date}`;
const sign = (m: Money) => (m.flow === 'in' ? 1 : -1);

export function linesOf(db: Db, from: Day, to: Day): Line[] {
  const out: Line[] = [];
  for (const m of all(db, 'money')) {
    if (m.cardId) continue;
    if (!m.rule) {
      if (m.date >= from && m.date <= to) out.push({ key: m.id, money: m, date: m.date, cents: m.cents, paid: !!m.paid, paidOn: m.paidOn, occ: false });
      continue;
    }
    for (const d of range(from > m.date ? from : m.date, to)) {
      const o = get(db, 'moneyOcc', moneyOccId(m.id, d));
      if (o ? o.status === 'skipped' : !occursOn(m.rule, m.date, d)) continue;
      out.push({ key: o?.id ?? moneyOccId(m.id, d), money: m, date: d, cents: o?.cents ?? m.cents, paid: !!o, paidOn: o?.paidOn, occ: true });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.money.createdAt.localeCompare(b.money.createdAt));
}
/** O que ainda falta pagar ou receber até o dia pedido, incluindo o que já venceu. */
export const pendingLines = (db: Db, today: Day, to: Day): Line[] => linesOf(db, addDays(today, -365), to).filter((l) => !l.paid);

export const newMoney = (c: Ctx, f: Partial<Money> & Pick<Money, 'title' | 'cents' | 'flow'>): Money => {
  const date = f.date ?? c.today;
  const now = !f.cardId && !f.rule && (f.paid ?? date <= c.today);
  return { ...c.base(), kind: 'money', ...f, title: f.title.trim(), date, paid: now, paidOn: now ? (date <= c.today ? date : c.today) : undefined };
};
export function payLine(db: Db, c: Ctx, l: Line): Change {
  const debt = get(db, 'debt', l.money.debtId);
  const cents = debt ? Math.max(0, Math.min(l.cents, debtLeft(db, debt))) : l.cents;
  if (!l.occ) return [{ ...l.money, cents, paid: true, paidOn: c.today }];
  return [{ ...c.base(moneyOccId(l.money.id, l.date)), kind: 'moneyOcc', moneyId: l.money.id, date: l.date, status: 'paid', cents, paidOn: c.today }];
}
export function unpayLine(db: Db, c: Ctx, l: Line): Change {
  if (!l.occ) return [{ ...l.money, paid: false, paidOn: undefined }];
  const o = get(db, 'moneyOcc', l.key);
  return o ? [{ ...o, deletedAt: c.now }] : [];
}
export const skipLine = (c: Ctx, l: Line): Change => l.occ ? [{ ...c.base(moneyOccId(l.money.id, l.date)), kind: 'moneyOcc', moneyId: l.money.id, date: l.date, status: 'skipped', cents: 0, paidOn: c.today }] : [];
/** Passar a repetir não pode "despagar" o que já foi pago. */
export function setMoneyRule(c: Ctx, m: Money, rule: Money['rule']): Change {
  if (!rule) return [{ ...m, rule: undefined }];
  const paid: MoneyOcc[] = m.paid ? [{ ...c.base(moneyOccId(m.id, m.date)), kind: 'moneyOcc', moneyId: m.id, date: m.date, status: 'paid', cents: m.cents, paidOn: m.paidOn ?? m.date }] : [];
  return [{ ...m, rule, paid: false, paidOn: undefined }, ...paid];
}
export const hasPaidOcc = (db: Db, id: string) => all(db, 'moneyOcc').some((o) => o.moneyId === id && o.status === 'paid');
export const removeMoney = (db: Db, c: Ctx, m: Money): Change => [m, ...all(db, 'moneyOcc').filter((o) => o.moneyId === m.id)].map((r): Rec => ({ ...r, deletedAt: c.now }));

/* ---------- cartão ---------- */
const ym = (d: Day) => d.slice(0, 7);
const dayIn = (month: string, day: number): Day => `${month}-${String(Math.min(day, lastDayOfMonth(Number(month.slice(0, 4)), Number(month.slice(5))))).padStart(2, '0')}`;
export const shiftMonth = (month: string, n: number) => ym(addMonths(`${month}-01`, n));
export const closesOn = (card: CreditCard, month: string): Day => dayIn(month, card.closeDay);
export const dueOn = (card: CreditCard, month: string): Day => dayIn(card.dueDay > card.closeDay ? month : shiftMonth(month, 1), card.dueDay);
/** Compra feita no dia do fechamento já entra na fatura seguinte. */
export const invoiceMonth = (card: CreditCard, date: Day) => (date >= closesOn(card, ym(date)) ? shiftMonth(ym(date), 1) : ym(date));

export interface Charge { money: Money; n: number; of: number; cents: number; date: Day; month: string }
/** Parcelas em centavos exatos: a sobra da divisão fica na primeira. */
export const split = (cents: number, times: number): number[] => { const base = Math.floor(cents / times); return Array.from({ length: times }, (_, i) => base + (i === 0 ? cents - base * times : 0)); };
export function chargesOf(db: Db, card: CreditCard, until: Day): Charge[] {
  const out: Charge[] = [];
  for (const m of all(db, 'money')) {
    if (m.cardId !== card.id) continue;
    const s = -sign(m);
    if (m.rule) { for (const d of range(m.date, until)) if (occursOn(m.rule, m.date, d) && get(db, 'moneyOcc', moneyOccId(m.id, d))?.status !== 'skipped') out.push({ money: m, n: 1, of: 1, cents: s * m.cents, date: d, month: invoiceMonth(card, d) }); continue; }
    const first = m.bill ?? invoiceMonth(card, m.date);
    split(m.cents, m.times ?? 1).forEach((v, i, list) => i >= (m.skip ?? 0) && out.push({ money: m, n: i + 1, of: list.length, cents: s * v, date: addMonths(m.date, i), month: shiftMonth(first, i) }));
  }
  return out;
}
export interface Bill { key: string; card: CreditCard; month: string; charges: Charge[]; total: number; paid: number; left: number; due: Day; closed: boolean }
export const invoiceId = (cardId: string, month: string) => `invoice:${cardId}:${month}`;
export function billsOf(db: Db, card: CreditCard, today: Day): Bill[] {
  const now = invoiceMonth(card, today);
  const charges = chargesOf(db, card, addDays(closesOn(card, now), -1));
  const months = new Set([now, ...charges.map((x) => x.month), ...all(db, 'invoice').filter((i) => i.cardId === card.id).map((i) => i.month)]);
  return [...months].sort().map((month) => {
    const list = charges.filter((x) => x.month === month).sort((a, b) => a.date.localeCompare(b.date));
    const total = list.reduce((n, x) => n + x.cents, 0);
    const paid = get(db, 'invoice', invoiceId(card.id, month))?.cents ?? 0;
    return { key: invoiceId(card.id, month), card, month, charges: list, total, paid, left: Math.max(0, total - paid), due: dueOn(card, month), closed: month < now };
  });
}
/** Faturas que pedem pagamento: as fechadas com valor em aberto e as que vencem até o dia pedido. */
export const pendingBills = (db: Db, today: Day, to: Day): Bill[] => all(db, 'card').flatMap((card) => billsOf(db, card, today)).filter((b) => b.left > 0 && (b.closed || b.due <= to)).sort((a, b) => a.due.localeCompare(b.due));
export const cardUsed = (db: Db, card: CreditCard, today: Day) => billsOf(db, card, today).reduce((n, b) => n + b.left, 0);
export function payBill(db: Db, c: Ctx, b: Bill, cents = b.left): Change {
  const old = get(db, 'invoice', b.key);
  const rec: Invoice = { ...(old ?? { ...c.base(b.key), kind: 'invoice', cardId: b.card.id, month: b.month }), cents: b.paid + cents, paidOn: c.today };
  return cents > 0 ? [rec] : [];
}

/* ---------- dívidas e reservas ---------- */
export const debtPaid = (db: Db, debt: Debt): number => {
  const mine = all(db, 'money').filter((m) => m.debtId === debt.id);
  const ids = new Set(mine.map((m) => m.id));
  return mine.filter((m) => m.paid && !m.rule).reduce((n, m) => n + m.cents, 0) + all(db, 'moneyOcc').filter((o) => ids.has(o.moneyId) && o.status === 'paid').reduce((n, o) => n + o.cents, 0);
};
export const debtLeft = (db: Db, debt: Debt): number => Math.max(0, debt.total - debtPaid(db, debt));
/** Combina um valor por mês até quitar. */
export const planDebt = (db: Db, c: Ctx, debt: Debt, cents: number, start: Day): Change => {
  const left = debtLeft(db, debt);
  if (cents <= 0 || !left) return [];
  return [newMoney(c, { title: debt.name, cents, flow: 'out', date: start, debtId: debt.id, category: 'Dívidas', rule: { freq: 'month', every: 1, until: addMonths(start, Math.ceil(left / cents) - 1) } })];
};
export const jarBalance = (db: Db, id: string): number => all(db, 'jarMove').filter((m) => m.jarId === id).reduce((n, m) => n + m.cents, 0);
export const jarGoal = (db: Db, jar: Jar): number | undefined => get(db, 'wish', jar.wishId)?.cents ?? jar.goal;
export const jarName = (db: Db, jar: Jar): string => get(db, 'wish', jar.wishId)?.title ?? jar.name;
export const jarOfWish = (db: Db, wishId: string): Jar | undefined => all(db, 'jar').find((j) => j.wishId === wishId);
export const moveJar = (db: Db, c: Ctx, jarId: string, cents: number): Change => {
  const v = cents < 0 ? -Math.min(-cents, jarBalance(db, jarId)) : cents;
  return v ? [{ ...c.base(), kind: 'jarMove', jarId, cents: v, date: c.today }] : [];
};
/** Apagar uma reserva devolve o dinheiro ao disponível. */
export const removeJar = (db: Db, c: Ctx, jar: Jar): Change => [jar, ...all(db, 'jarMove').filter((m) => m.jarId === jar.id)].map((r): Rec => ({ ...r, deletedAt: c.now }));

/* ---------- visão geral ---------- */
/** Dinheiro de verdade que saiu ou entrou. Compra no cartão só conta quando a fatura é paga. */
export function account(db: Db): number {
  let n = 0;
  for (const m of all(db, 'money')) if (!m.cardId && !m.rule && m.paid) n += sign(m) * m.cents;
  for (const o of all(db, 'moneyOcc')) { const m = get(db, 'money', o.moneyId); if (m && !m.cardId && o.status === 'paid') n += sign(m) * o.cents; }
  for (const i of all(db, 'invoice')) n -= i.cents;
  return n;
}
export const reserved = (db: Db): number => { const jars = new Set(all(db, 'jar').map((j) => j.id)); return all(db, 'jarMove').filter((m) => jars.has(m.jarId)).reduce((n, m) => n + m.cents, 0); };
export const monthEnd = (d: Day): Day => dayIn(ym(d), 31);
export function overview(db: Db, today: Day) {
  const to = monthEnd(today);
  const lines = pendingLines(db, today, to);
  const bills = pendingBills(db, today, to);
  const sum = (flow: 'in' | 'out') => lines.filter((l) => l.money.flow === flow).reduce((n, l) => n + l.cents, 0);
  const inAccount = account(db);
  const kept = reserved(db);
  const toPay = sum('out') + bills.reduce((n, b) => n + b.left, 0);
  const toGet = sum('in');
  return { account: inAccount, reserved: kept, free: inAccount - kept, toPay, toGet, after: inAccount - kept - toPay + toGet, lines, bills };
}
/** O saldo informado vira um acerto, sem apagar o histórico. */
export const setAccount = (db: Db, c: Ctx, cents: number): Change => {
  const gap = cents - account(db);
  return gap ? [newMoney(c, { title: 'Acerto do saldo', cents: Math.abs(gap), flow: gap > 0 ? 'in' : 'out', adjust: true })] : [];
};

export interface Spent { id: string; money: Money; date: Day; cents: number; label: string }
/** Gastos do mês, sem contar duas vezes: no cartão valem as compras e parcelas, nunca o pagamento da fatura. */
export function spentIn(db: Db, month: string, today: Day): Spent[] {
  const from = `${month}-01`, to = monthEnd(from);
  const lines = linesOf(db, addDays(from, -370), addDays(to, 60)).filter((l) => l.paid && l.money.flow === 'out' && !l.money.adjust && ym(l.paidOn ?? l.date) === month)
    .map((l): Spent => ({ id: l.key, money: l.money, date: l.paidOn ?? l.date, cents: l.cents, label: '' }));
  const limit = to < today ? to : today;
  const cards = all(db, 'card').flatMap((card) => chargesOf(db, card, limit).filter((x) => x.date >= from && x.date <= limit)
    .map((x): Spent => ({ id: `${x.money.id}:${x.date}`, money: x.money, date: x.date, cents: x.cents, label: [card.name, x.of > 1 && `${x.n} de ${x.of}`].filter(Boolean).join(', ') })));
  return [...lines, ...cards].sort((a, b) => b.date.localeCompare(a.date) || b.money.createdAt.localeCompare(a.money.createdAt));
}
export const earnedIn = (db: Db, month: string): Line[] => linesOf(db, addDays(`${month}-01`, -370), addDays(monthEnd(`${month}-01`), 60)).filter((l) => l.paid && l.money.flow === 'in' && !l.money.adjust && ym(l.paidOn ?? l.date) === month);
export function byCategory(list: Spent[]): [string, number][] {
  const map = new Map<string, number>();
  for (const s of list) { const k = s.money.category ?? 'Outros'; map.set(k, (map.get(k) ?? 0) + s.cents); }
  return [...map].sort((a, b) => b[1] - a[1]);
}
/** Reaproveita a categoria da última vez que o mesmo nome apareceu. */
export const guessCategory = (db: Db, title: string): string | undefined => {
  const t = title.trim().toLowerCase();
  return all(db, 'money').filter((m) => m.category && m.title.toLowerCase() === t).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.category;
};
/** Contas e faturas que vencem em um dia, para a agenda. */
export const duesOn = (db: Db, day: Day, today: Day) => ({
  lines: linesOf(db, day, day).filter((l) => !l.money.adjust && (l.occ || !l.paid || l.date !== l.paidOn)),
  bills: all(db, 'card').flatMap((card) => billsOf(db, card, today)).filter((b) => b.due === day && b.total > 0),
});
export const nextDue = (db: Db, today: Day, days = 7): { title: string; date: Day; cents: number } | undefined => {
  const to = addDays(today, days);
  return [...pendingLines(db, today, to).filter((l) => l.money.flow === 'out').map((l) => ({ title: l.money.title, date: l.date, cents: l.cents })),
    ...pendingBills(db, today, to).map((b) => ({ title: `Fatura ${b.card.name}`, date: b.due, cents: b.left }))].filter((x) => x.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
};
export const firstOfMonth = monthStart;

/* ---------- compra de um desejo ---------- */
/** Só roda depois da confirmação. Registra a despesa uma vez e solta a reserva que era dela. */
export function buyWish(db: Db, c: Ctx, w: Wish, register?: { cents: number; cardId?: string; times?: number }): Change {
  const jar = jarOfWish(db, w.id);
  const has = all(db, 'money').some((m) => m.wishId === w.id);
  const cost: Rec[] = register && register.cents > 0 && !has ? [newMoney(c, { title: w.title, cents: register.cents, flow: 'out', category: 'Compras', cardId: register.cardId, times: register.cardId ? register.times : undefined, wishId: w.id })] : [];
  const release = jar && register ? moveJar(db, c, jar.id, -jarBalance(db, jar.id)) : [];
  const media = get(db, 'media', w.mediaId);
  return [{ ...w, status: 'got' }, ...cost, ...release, ...(media ? [{ ...media, owned: true }] : [])];
}
