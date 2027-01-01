import type { Change, Ctx } from './actions';
import { daysBetween, type Day } from './dates';
import { all, get, type Bank, type CreditCard, type Db, type Money } from './model';
import { guessCategory, newMoney, parseCents } from './money';
import { kindOf, niceTitle } from './statement';

/** Avisos do banco viram gastos "para conferir". Nada conta no dinheiro antes do ok da pessoa. */
const VALUE = /R\$\s?((?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?)/i;
/** O que não é dinheiro que entrou ou saiu. */
const NOT_DONE = /\b(?:recusad|negad|n[ãa]o (?:foi )?(?:aprovad|autorizad|realizad|conclu[ií]d)|n[ãa]o (?:passou|deu certo)|cancelad|expirou|falhou|agendad|tentativa)/i;
const JUST_TALK = /\bfatura\b|\blimite\b|empr[ée]stimo|\bofertas?\b|\bdescontos?\b|cupom|\bpromo|cashback|parcele|invista|investimento|rend(?:eu|imento)|\bmetas?\b|aumente|aproveite|\bganhe\b|contrat[ea]|\bseguros?\b|c[óo]digo|senha|boleto (?:dispon[ií]vel|vence)|vence (?:hoje|amanh)|\bat[ée] R\$/i;
const CAME = /\breceb(?:eu|emos|ida|ido)\b|\bcaiu\b|\bentrou\b|estorn|reembols|devolu[çc][ãa]o|devolvid/i;
const LEFT = /\bcompras?\b|\bpag(?:ou|amento|o)\b|\bpix\b|transfer[êe]ncia|transferiu|d[ée]bito|cr[ée]dito|\bsaque\b|\benvi(?:ou|ado|ada)\b|\bgastou\b/i;
const END = /(?:\s+(?:foi\s+)?(?:aprovad[ao]|autorizad[ao]|realizad[ao]|conclu[ií]d[ao])\b|\s+(?:no|com o|pelo|via|para o)\s+(?:seu\s+)?(?:cart[ãa]o|d[ée]bito|cr[ée]dito|pix)\b|\s+(?:com )?final\s+\d{4}|,?\s+(?:no dia|em|dia)\s+\d{1,2}\/\d{1,2}|,?\s+[àa]s\s+\d{1,2}[h:]|\s+em\s+\d{1,2}\s?x\b|\.\s|\.$|\n|!|\s+-\s+).*$/is;

export interface Read { title: string; cents: number; flow: 'in' | 'out'; how?: Bank['how']; times?: number }
/** Devolve o que entendeu, 'talk' quando não é compra nem pagamento, ou 'unknown' quando há valor e o resto não ficou claro. */
export function readBank(title: string, body: string): Read | 'talk' | 'unknown' {
  const text = `${title}\n${body}`.replace(/\u00a0/g, ' ').trim();
  const m = text.match(VALUE), cents = m ? parseCents(m[1]) : undefined;
  if (!cents) return 'talk';
  const after = text.slice(m!.index! + m![0].length), before = text.slice(0, m!.index!);
  // O nome da loja não pode decidir: "em Seguros da Ana" continua sendo uma compra.
  const place = after.match(/^[^\n]{0,60}?\s(?:em|no estabelecimento|na loja|para|de|a|ao|à)\s+(?!\d{1,2}\s?x\b|\d{1,2}\/)([^\n]+)/i)?.[1];
  const rest = place ? text.replace(place, ' ') : text;
  if (NOT_DONE.test(rest)) return 'talk';
  if (JUST_TALK.test(rest)) return 'talk';
  const flow = CAME.test(rest) ? 'in' as const : LEFT.test(rest) ? 'out' as const : undefined;
  if (!flow) return 'unknown';
  const how = /\bpix\b/i.test(rest) ? 'pix' as const : /d[ée]bito/i.test(rest) ? 'debit' as const : /cr[ée]dito/i.test(rest) ? 'credit' as const : /boleto/i.test(rest) ? 'boleto' as const : /transfer/i.test(rest) || flow === 'in' ? 'pix' as const : undefined;
  const times = Number(rest.match(/\bem\s+(\d{1,2})\s?x\b/i)?.[1] ?? 0);
  const who = place?.replace(END, '').trim() || before.match(/\b(?:para|de|em)\s+([^\n]{2,60}?)\s+(?:no valor|de|recebeu)\s*$/i)?.[1];
  return { title: who ? niceTitle(who).slice(0, 80) : flow === 'in' ? 'Entrada' : how === 'pix' ? 'Pix' : how === 'boleto' ? 'Boleto' : 'Compra', cents, flow, how, times: times > 1 && times <= 72 ? times : undefined };
}
/** Número de cartão ou de conta nunca é guardado. */
const quiet = (t: string) => t.replace(/\b(final|conta|ag[êe]ncia|cart[ãa]o)\s+[\d.*-]{3,}/gi, '$1').replace(/\s+/g, ' ').trim().slice(0, 400);
export function newBank(c: Ctx, title: string, body: string, id?: string): Bank | undefined {
  const r = readBank(title, body), text = quiet(`${title}. ${body}`);
  if (r === 'talk') return undefined;
  const base = { ...c.base(id), kind: 'bank' as const, date: c.today, time: c.time, text };
  return r === 'unknown' ? { ...base, title: '', cents: parseCents(`${title} ${body}`.match(VALUE)![1]), flow: 'out' } : { ...base, ...r };
}

export const pendingBank = (db: Db): Bank[] => all(db, 'bank').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
/** Mesma compra: mesmo valor e no máximo três dias de diferença, a mais próxima primeiro. A parcela pode ter um centavo de sobra. */
export function sameBuy(list: Money[], flow: Money['flow'], cents: number, of: number, date: Day): Money | undefined {
  const gap = (m: Money) => Math.abs(daysBetween(m.date, date));
  return list.filter((m) => m.flow === flow && gap(m) <= 3 && (m.cents === cents * of || (of > 1 && Math.abs(m.cents - cents * of) < of))).sort((a, b) => gap(a) - gap(b))[0];
}
/** O cartão provável. Débito, Pix e boleto saem da conta. */
export function cardOf(db: Db, b: Bank): CreditCard | undefined {
  if (b.flow === 'in' && !/estorn/i.test(b.text)) return undefined;
  if (b.how && b.how !== 'credit') return undefined;
  const cards = all(db, 'card');
  return cards.find((k) => /nubank|roxo/i.test(k.name)) ?? cards[0];
}
export const kindFor = (db: Db, b: Bank): string | undefined => (b.flow === 'in' ? undefined : guessCategory(db, b.title) ?? kindOf(b.title));
/** A compra que a fatura já trouxe antes de o aviso ser conferido. */
export const alreadyIn = (db: Db, b: Bank, cardId?: string): Money | undefined =>
  (b.cents && cardId ? sameBuy(all(db, 'money').filter((m) => m.cardId === cardId && !!m.src && !m.notice), b.flow, b.cents, 1, b.date) : undefined);

export interface Fix { title?: string; cents?: number; flow?: Money['flow']; category?: string; /** Vazio é "na conta". */ cardId?: string; date?: Day }
/** O ok: cria o gasto uma vez só, mesmo que dois aparelhos confirmem juntos. */
export function acceptBank(db: Db, c: Ctx, b: Bank, fix: Fix = {}): Change {
  if (!get(db, 'bank', b.id)) return [];
  const gone: Bank = { ...b, deletedAt: c.now };
  const cents = fix.cents ?? b.cents;
  if (!cents) return [];
  const cardId = 'cardId' in fix ? fix.cardId || undefined : cardOf(db, b)?.id;
  const flow = fix.flow ?? b.flow, date = fix.date ?? b.date;
  const twin = alreadyIn(db, { ...b, cents, flow, date }, cardId);
  if (twin) return [{ ...twin, notice: true }, gone];
  const title = (fix.title ?? b.title).trim() || (flow === 'in' ? 'Entrada' : 'Gasto');
  const m = newMoney(c, { title, cents, flow, date, cardId, times: cardId ? b.times : undefined, category: flow === 'in' ? undefined : 'category' in fix ? fix.category : kindFor(db, { ...b, title }) });
  return [{ ...m, id: `money:${b.id}`, notice: true }, gone];
}
export const dropBank = (c: Ctx, b: Bank): Change => [{ ...b, deletedAt: c.now }];
