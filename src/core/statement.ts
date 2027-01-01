import type { Change, Ctx } from './actions';
import { addDays, addMonths, type Day } from './dates';
import { all, get, type CreditCard, type Db, type Invoice, type Money } from './model';
import { sameBuy } from './bank';
import { account, dueOn, guessCategory, invoiceId, newMoney, parseCents, shiftMonth } from './money';

/** Faturas em CSV do Nubank: colunas date, title e amount, com o vencimento no nome do arquivo. */
export interface Row { date: Day; title: string; cents: number; n: number; of: number }
export interface Statement { due: Day; rows: Row[]; payments: { date: Day; cents: number }[] }

function cells(line: string): string[] {
  const out = [''];
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (quoted && line[i + 1] === '"') { out[out.length - 1] += '"'; i++; } else quoted = !quoted; }
    else if (ch === ',' && !quoted) out.push('');
    else out[out.length - 1] += ch;
  }
  return out.map((x) => x.trim());
}
const PAYMENT = /^pagamento (recebido|em \d)/i;
const PARCEL = /\s*-\s*(?:parcela\s+)?(\d{1,2})\/(\d{1,2})$/i;
export function readStatement(name: string, text: string): Statement {
  const due = name.match(/(\d{4}-\d{2}-\d{2})(?!.*\d{4}-\d{2}-\d{2})/)?.[1];
  if (!due) throw new Error(`Não achei o vencimento no nome de "${name}". Use o arquivo com o nome que o Nubank deu.`);
  const [head, ...lines] = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!head || cells(head).join().toLowerCase() !== 'date,title,amount') throw new Error(`"${name}" não parece uma fatura do Nubank em CSV.`);
  const out: Statement = { due, rows: [], payments: [] };
  for (const line of lines) {
    const [date, full, amount, ...rest] = cells(line);
    const minus = /^[-−]/.test(amount ?? '');
    const value = parseCents((amount ?? '').replace(/^[-−]\s*/, ''));
    if (rest.length || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !full || value === undefined) throw new Error(`Não entendi uma linha de "${name}". Nada foi trazido.`);
    if (!value) continue;
    if (minus && PAYMENT.test(full)) { out.payments.push({ date, cents: value }); continue; }
    const m = full.match(PARCEL);
    const n = Number(m?.[1] ?? 1), of = Number(m?.[2] ?? 1);
    const real = m && n >= 1 && n <= of && of <= 72;
    out.rows.push({ date, title: real ? full.replace(PARCEL, '') : full, cents: minus ? -value : value, n: real ? n : 1, of: real ? of : 1 });
  }
  return out;
}

/* ---------- nomes e categorias ---------- */
const BRANDS: [RegExp, string][] = [[/^uber\b/i, 'Uber'], [/^ifood\b/i, 'iFood'], [/^99 ?food\b/i, '99Food'], [/^99\b/i, '99'], [/^keeta\b/i, 'Keeta'], [/^anthropic\b/i, 'Claude'], [/^x corp\b/i, 'X'], [/\bcanva\b/i, 'Canva']];
const SMALL = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
export function niceTitle(raw: string): string {
  const t = raw.replace(/^pix no cr[ée]dito\s*-\s*/i, '').replace(/\s*-\s*nupay$/i, '').trim();
  if (/^limite convertido em saldo/i.test(t)) return 'Limite convertido em saldo';
  const brand = BRANDS.find(([re]) => re.test(t));
  if (brand) return brand[1];
  const short = t.replace(/[\s.,]+(?:ltda|limitada|s[./ ]?a|me|epp|eireli)\.?$/i, '').trim() || t;
  if (short !== short.toUpperCase()) return short;
  return short.toLowerCase().split(/\s+/).map((w, i) => (i && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
}
const KINDS: [RegExp, string][] = [
  [/limite convertido em saldo/i, 'Dívidas'],
  [/\b(?:99 ?food|ifood|keeta|rappi|zamp|burger|mc ?donald|restaurante|lanchonete|padaria|p[aã]o|sorvete|sorveteria|pizzaria|caf[eé]|a[cç]a[ií])/i, 'Comida fora'],
  [/^(?:pix no cr[ée]dito - )?(?:uber|99|buser|bus servi\w*|metr[oô])\b/i, 'Transporte'],
  [/supermercado|hortifruti|atacad|sacol[aã]o/i, 'Mercado'],
  [/\bpetz?\b|veterin[aá]ri/i, 'Pets'],
  [/drogaria|farm[aá]cia|[oó]ptica|\w+optica|cl[ií]nica|laborat[oó]rio/i, 'Saúde'],
  [/canva|anthropic|x corp|spotify|netflix|google one|icloud|disney|prime video/i, 'Assinaturas'],
  [/cosm[eé]tic|merch|shopee|mercado ?livre|shein|amazon/i, 'Compras'],
];
export const kindOf = (raw: string): string | undefined => KINDS.find(([re]) => re.test(raw))?.[1];

/* ---------- montar as compras ---------- */
export const newCard = (c: Ctx, due: Day): CreditCard => ({ ...c.base(), kind: 'card', name: 'Nubank', closeDay: Number(addDays(due, -7).slice(8)), dueDay: Number(due.slice(8)) });
/** Mês de fechamento, como o app guarda, da fatura que vence nesse dia. */
const monthOf = (card: CreditCard, due: Day) => (card.dueDay > card.closeDay ? due.slice(0, 7) : shiftMonth(due.slice(0, 7), -1));
export interface PlanBill { month: string; due: Day; total: number; count: number; fresh: number; early: number; earlyOn?: Day; past: boolean }
export interface Plan { recs: Money[]; bills: PlanBill[]; fresh: number }

/** Junta as parcelas da mesma compra, mesmo em faturas diferentes, e reconhece o que já foi trazido antes. */
export function planStatements(db: Db, c: Ctx, card: CreditCard, files: Statement[]): Plan {
  const list = [...new Map(files.map((f) => [f.due, f])).values()].sort((a, b) => a.due.localeCompare(b.due));
  const pool = new Map<string, Money[]>();
  for (const m of all(db, 'money')) if (m.cardId === card.id && m.src) pool.set(m.src.key, [...(pool.get(m.src.key) ?? []), m]);
  const changed = new Map<string, Money>();
  const fresh = new Set<string>();
  // Compras que chegaram antes pelo aviso do banco: a fatura as completa, sem criar outra.
  const early = all(db, 'money').filter((m) => m.cardId === card.id && m.notice && !m.src);
  const bills = list.map((f): PlanBill => {
    const month = monthOf(card, f.due);
    const used = new Set<string>();
    let count = 0;
    for (const r of f.rows) {
      const start = shiftMonth(month, 1 - r.n);
      const key = `${start}|${r.of}|${r.title.toLowerCase()}`;
      const group = pool.get(key) ?? [];
      // Em compra parcelada, a primeira pode ter um centavo a mais ou a menos por causa da divisão.
      const near = r.of > 1 ? r.of : 0;
      const gap = (m: Money) => Math.abs(m.src!.cents - r.cents);
      const old = group.filter((m) => !used.has(m.id) && gap(m) <= Math.min(near, 5)).sort((a, b) => gap(a) - gap(b))[0];
      if (old) {
        used.add(old.id);
        const next = { ...old };
        if ((old.skip ?? 0) >= r.n) next.skip = r.n - 1 || undefined;
        // A primeira parcela carrega a sobra dos centavos; as outras valem o valor de base.
        if (gap(old) && Math.abs(old.cents) === Math.abs(old.src!.cents) * r.of) {
          const base = r.n > 1 ? r.cents : old.src!.cents, head = r.n > 1 ? old.src!.cents : r.cents;
          next.cents = Math.abs(head + base * (r.of - 1)); next.src = { key, cents: base };
        }
        if (next.skip !== old.skip || next.cents !== old.cents) { pool.set(key, group.map((m) => (m.id === old.id ? next : m))); changed.set(old.id, next); }
        continue;
      }
      const bought = addMonths(r.date, 1 - r.n), known = sameBuy(early, r.cents < 0 ? 'in' : 'out', Math.abs(r.cents), r.of, bought);
      if (known) {
        early.splice(early.indexOf(known), 1);
        const next: Money = { ...known, times: r.of > 1 ? r.of : undefined, bill: start, skip: r.n - 1 || undefined, src: { key, cents: r.cents }, category: known.category ?? kindOf(r.title) };
        used.add(known.id); changed.set(known.id, next); pool.set(key, [...group, next]);
        continue;
      }
      const title = niceTitle(r.title);
      const m: Money = {
        ...newMoney(c, { title, cents: Math.abs(r.cents) * r.of, flow: r.cents < 0 ? 'in' : 'out', date: addMonths(r.date, 1 - r.n), cardId: card.id, times: r.of > 1 ? r.of : undefined, category: r.cents < 0 ? undefined : guessCategory(db, title) ?? kindOf(r.title) }),
        bill: start, skip: r.n - 1 || undefined, src: { key, cents: r.cents }, note: title === r.title ? undefined : r.title,
      };
      used.add(m.id); fresh.add(m.id); changed.set(m.id, m); pool.set(key, [...group, m]);
      count++;
    }
    // Pagamento até o vencimento anterior é da fatura anterior. Depois disso, foi adiantado para esta.
    const before = dueOn(card, shiftMonth(month, -1));
    const paidEarly = f.payments.filter((p) => p.date > before);
    return { month, due: f.due, total: f.rows.reduce((n, r) => n + r.cents, 0), count: f.rows.length, fresh: count, early: paidEarly.reduce((n, p) => n + p.cents, 0), earlyOn: paidEarly.map((p) => p.date).sort().at(-1), past: f.due < c.today };
  });
  return { recs: [...changed.values()], bills, fresh: fresh.size };
}
/** Quanto da fatura já entra como pago: tudo, se já venceu; senão, só o que foi adiantado. */
export const settled = (b: PlanBill) => (b.past ? Math.max(0, b.total) : b.early);
export function bringStatements(db: Db, c: Ctx, card: CreditCard, files: Statement[], paid: (b: PlanBill) => boolean = () => true): Change {
  const { recs, bills } = planStatements(db, c, card, files);
  const invoices = bills.flatMap((b): Invoice[] => {
    const id = invoiceId(card.id, b.month), old = get(db, 'invoice', id), cents = paid(b) ? settled(b) : 0;
    return cents > (old?.cents ?? 0) ? [{ ...(old ?? c.base(id)), kind: 'invoice', cardId: card.id, month: b.month, cents, paidOn: b.past ? b.due : b.earlyOn! }] : [];
  });
  // O saldo que ela informou já contava esses pagamentos: trazer a fatura não pode descontar de novo.
  const moved = invoices.reduce((n, i) => n + i.cents - (get(db, 'invoice', i.id)?.cents ?? 0), 0);
  const known = moved > 0 && (all(db, 'money').some((m) => m.adjust) || account(db) !== 0);
  const fix = known ? [newMoney(c, { title: 'Acerto do saldo', cents: moved, flow: 'in', adjust: true })] : [];
  return [...(get(db, 'card', card.id) ? [] : [card]), ...recs, ...invoices, ...fix];
}
