import { addDays, daysBetween, lastDayOfMonth, range, toDay, type Day } from './dates';
import { goalProgress } from './goals';
import { balance } from './ledger';
import { all, settingsOf, type Db, type Goal, type Media, type Money, type Treat, type Wish } from './model';
import { brl, invoiceMonth, overview, spentIn, type Spent } from './money';
import { occursOn } from './recurrence';
import { shopWishes, treats } from './shop';
import { plain } from './search';

/* ---------- metas ---------- */
/** Até quando a meta vai: o prazo ou o fim do trimestre escolhido. */
export const goalEnd = (g: Goal, today: Day): Day | undefined => {
  if (g.deadline) return g.deadline;
  if (!g.quarter) return undefined;
  const y = Number((g.from > today ? g.from : today).slice(0, 4)), m = g.quarter * 3;
  return `${y}-${String(m).padStart(2, '0')}-${lastDayOfMonth(y, m)}`;
};
const ONE: Record<string, string> = { livros: 'livro', 'páginas': 'página', 'capítulos': 'capítulo', dias: 'dia', fanfics: 'fanfic', jogos: 'jogo', horas: 'hora', vezes: 'vez', aulas: 'aula' };
/** "Cerca de 2 livros por mês". Some quando não há número, prazo ou nada mais a fazer. */
export function pace(db: Db, g: Goal, today: Day): string | undefined {
  const end = goalEnd(g, today), p = goalProgress(db, g, today);
  if (g.status !== 'open' || !end || end < today || !p?.total || p.now >= p.total || g.type === 'steps') return undefined;
  const from = g.from > today ? g.from : today, days = daysBetween(from, end) + 1, left = p.total - p.now;
  if (days < 1) return undefined;
  const say = (n: number, per: string) => `cerca de ${p.money ? brl(Math.ceil(n / 100) * 100) : `${String(n).replace('.', ',')} ${n === 1 ? ONE[p.unit ?? ''] ?? p.unit ?? '' : p.unit ?? ''}`.trim()} ${per}`;
  const up = (n: number) => (p.money ? n : Math.ceil(n - 1e-9));
  const week = left / (days / 7), month = left / (days / 30.44);
  if (days <= 7) return `falta ${p.money ? brl(left) : `${String(Math.round(left * 10) / 10).replace('.', ',')} ${p.unit ?? ''}`.trim()}`;
  if (p.money ? days <= 31 : week >= 1 || days <= 31) return say(up(week), 'por semana');
  if (month >= 1) return say(up(month), 'por mês');
  const every = Math.floor(days / 30.44 / left);
  return every > 1 ? `cerca de ${say(1, '').slice(9).trim()} a cada ${every} meses` : say(1, 'por mês');
}

/* ---------- dinheiro ---------- */
/** O que deve sobrar no mês, dividido pelos dias que faltam, menos o que já saiu hoje. */
export function dayMoney(db: Db, today: Day): { cents: number; spent: number; days: number } {
  const o = overview(db, today);
  const days = lastDayOfMonth(Number(today.slice(0, 4)), Number(today.slice(5, 7))) - Number(today.slice(8)) + 1;
  // Só conta como gasto do dia o que apareceu hoje: pagar uma conta que já estava prevista não muda o que sobra.
  const fresh = (s: Spent) => s.date === today && s.money.date === today && !s.money.rule && toDay(new Date(s.money.createdAt)) === today;
  const list = spentIn(db, today.slice(0, 7), today).filter(fresh);
  const spent = list.reduce((n, s) => n + s.cents, 0);
  const dueNow = new Set(o.bills.map((b) => b.key));
  const counted = list.filter((s) => { const card = all(db, 'card').find((k) => k.id === s.money.cardId); return !card || dueNow.has(`invoice:${card.id}:${invoiceMonth(card, today)}`); }).reduce((n, s) => n + s.cents, 0);
  return { cents: Math.max(0, Math.floor((o.after + counted) / days) - spent), spent, days };
}
export interface Sub { money: Money; cents: number; /** Quanto dá em um ano. */ year: number; /** Notado pelas compras, sem ter sido marcado como repetido. */ guess?: boolean }
/** Tudo o que volta a cobrar sozinho: o que repete e o que aparece no cartão mês após mês. */
export function subscriptions(db: Db, today: Day): Sub[] {
  const list = all(db, 'money').filter((m) => m.flow === 'out' && !m.adjust && !m.debtId);
  const sure = list.filter((m) => m.rule && !(m.rule.until && m.rule.until < today)).map((money): Sub => {
    const from = money.date > today ? money.date : today;
    return { money, cents: money.cents, year: money.cents * range(from, addDays(from, 364)).filter((d) => occursOn(money.rule!, money.date, d)).length };
  });
  const known = new Set(sure.map((s) => plain(s.money.title.trim())));
  const groups = new Map<string, Money[]>();
  for (const m of list) if (m.cardId && !m.rule && (m.times ?? 1) === 1 && m.date <= today && daysBetween(m.date, today) <= 125) { const k = plain(m.title.trim()); groups.set(k, [...(groups.get(k) ?? []), m]); }
  const guess = [...groups].filter(([k, ms]) => {
    const months = new Set(ms.map((m) => m.date.slice(0, 7))), v = ms.map((m) => m.cents), last = ms.map((m) => m.date).sort().at(-1)!;
    return !known.has(k) && months.size >= 3 && months.size === ms.length && Math.max(...v) <= Math.min(...v) * 1.15 && daysBetween(last, today) <= 45;
  }).map(([, ms]): Sub => { const money = ms.sort((a, b) => b.date.localeCompare(a.date))[0]; return { money, cents: money.cents, year: money.cents * 12, guess: true }; });
  return [...sure, ...guess].filter((s) => s.year > 0).sort((a, b) => b.year - a.year);
}
/** O que já foi comprado da wishlist no mês. */
export const wishSpent = (db: Db, today: Day): number => all(db, 'money').filter((m) => m.wishId && m.flow === 'out' && m.date.slice(0, 7) === today.slice(0, 7)).reduce((n, m) => n + m.cents, 0);
/** Quanto ainda cabe no teto do mês. Negativo quando passou. */
export const capLeft = (db: Db, today: Day): number | undefined => { const cap = settingsOf(db).wishCap; return cap ? cap - wishSpent(db, today) : undefined; };

/* ---------- biblioteca ---------- */
export const coverYears = (db: Db): string[] => [...new Set(all(db, 'media').flatMap((m) => m.finishes.map((d) => d.slice(0, 4))))].sort().reverse();
/** O que terminou no ano, na ordem em que terminou. */
export const yearCovers = (db: Db, year: string): Media[] => all(db, 'media').map((m) => ({ m, on: m.finishes.filter((d) => d.startsWith(year)).sort().at(-1) })).filter((x) => x.on).sort((a, b) => a.on!.localeCompare(b.on!)).map((x) => x.m);
export const quotesOf = (db: Db) => all(db, 'media').flatMap((media) => (media.quotes ?? []).map((q) => ({ ...q, media }))).sort((a, b) => b.on.localeCompare(a.on));

/* ---------- loja ---------- */
/** Recompensas que os pontos já pagam. */
export const affordable = (db: Db): (Wish | Treat)[] => { const { points } = balance(db); return [...treats(db), ...shopWishes(db)].filter((g) => g.points! > 0 && g.points! <= points); };
export const surprise = (db: Db, last?: string, random = Math.random): Wish | Treat | undefined => { const list = affordable(db), pool = list.length > 1 ? list.filter((g) => g.id !== last) : list; return pool[Math.floor(random() * pool.length)]; };
