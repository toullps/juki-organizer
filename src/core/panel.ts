import { addDays, lastDayOfMonth, MONTHS, range, type Day } from './dates';
import { all, type Db } from './model';
import { brl, byCategory, chargesOf, closesOn, dueOn, linesOf, monthEnd, shiftMonth, spentIn, type Spent } from './money';

/** Dias de um mês escrito como AAAA-MM. */
export const daysOf = (month: string): Day[] => range(`${month}-01`, monthEnd(`${month}-01`));
/** Quanto já tinha saído até cada dia. */
export function running(list: Spent[], days: Day[]): number[] {
  let sum = 0;
  return days.map((d) => (sum += list.reduce((n, s) => (s.date === d ? n + s.cents : n), 0)));
}
/** Topo do gráfico em número redondo, com três ou quatro linhas. */
export function scale(max: number): { top: number; ticks: number[] } {
  const want = Math.max(max, 1000) / 4, base = 10 ** Math.floor(Math.log10(want));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * base).find((v) => v >= want)!;
  const top = Math.ceil(Math.max(max, 1000) / step) * step;
  return { top, ticks: range0(Math.round(top / step) + 1).map((i) => i * step) };
}
const range0 = (n: number) => Array.from({ length: n }, (_, i) => i);

export interface Look { list: Spent[]; total: number; prev: Spent[]; prevMonth: string; prevTotal: number; /** O mês anterior até a mesma altura. */ prevSoFar: number; current: boolean }
/** Um mês ao lado do anterior. */
export function lookAt(db: Db, month: string, today: Day): Look {
  const sum = (l: Spent[]) => l.reduce((n, s) => n + s.cents, 0);
  const prevMonth = shiftMonth(month, -1), current = month === today.slice(0, 7);
  const list = spentIn(db, month, today), prev = spentIn(db, prevMonth, today), day = today.slice(8);
  return { list, prev, prevMonth, current, total: sum(list), prevTotal: sum(prev), prevSoFar: sum(current ? prev.filter((s) => s.date.slice(8) <= day) : prev) };
}
export const nameOf = (month: string) => MONTHS[Number(month.slice(5)) - 1];
/** Até duas frases sobre o mês, só com o que está anotado. */
export function notices(l: Look, budgets: Record<string, number>): string[] {
  const out: string[] = [];
  const cats = byCategory(l.list);
  const gap = l.total - l.prevSoFar;
  if (l.total > 0 && l.prevSoFar > 0) out.push(Math.abs(gap) < 100 ? `Quase igual a ${nameOf(l.prevMonth)}${l.current ? ' nesta altura' : ''}.` : `${brl(Math.abs(gap))} a ${gap < 0 ? 'menos' : 'mais'} que ${nameOf(l.prevMonth)}${l.current ? ' nesta altura' : ''}.`);
  const near = cats.filter(([k, v]) => budgets[k] && v >= budgets[k] * 0.8).sort((a, b) => b[1] / budgets[b[0]] - a[1] / budgets[a[0]])[0];
  if (near) { const left = budgets[near[0]] - near[1]; out.push(left < 0 ? `${near[0]} passou ${brl(-left)} do limite.` : left === 0 ? `${near[0]} chegou ao limite.` : `Em ${near[0]} ainda cabem ${brl(left)}.`); }
  else if (l.total > 0 && cats.length > 1) out.push(`${cats[0][0]} é para onde mais foi: ${Math.round((cats[0][1] / l.total) * 100)}% do mês.`);
  return out;
}
/** Quanto cabe por dia até o fim do mês, dentro do limite. */
export const perDay = (left: number, today: Day): number => Math.max(0, Math.floor(left / (lastDayOfMonth(Number(today.slice(0, 4)), Number(today.slice(5, 7))) - Number(today.slice(8)) + 1)));
/** O que sai do bolso no mês: contas com vencimento nele e as compras das faturas que vencem nele. */
export function dueIn(db: Db, month: string): Spent[] {
  const from = `${month}-01`;
  const lines = linesOf(db, from, monthEnd(from)).filter((l) => l.money.flow === 'out' && !l.money.adjust).map((l): Spent => ({ id: l.key, money: l.money, date: l.date, cents: l.cents, label: l.paid ? '' : 'a pagar' }));
  const cards = all(db, 'card').flatMap((card) => [shiftMonth(month, -1), month].filter((m) => dueOn(card, m).startsWith(month)).flatMap((m) => chargesOf(db, card, addDays(closesOn(card, m), -1)).filter((x) => x.month === m))
    .map((x): Spent => ({ id: `${x.money.id}:${x.date}`, money: x.money, date: x.date, cents: x.cents, label: [`fatura ${card.name}`, x.of > 1 && `${x.n} de ${x.of}`].filter(Boolean).join(', ') })));
  return [...lines, ...cards].sort((a, b) => b.date.localeCompare(a.date));
}
