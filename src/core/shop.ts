import type { Change, Ctx } from './actions';
import { addDays } from './dates';
import { habits } from './items';
import { balance, spend } from './ledger';
import { all, settingsOf, type Db, type Redeem, type Treat, type Wish } from './model';

export const newTreat = (c: Ctx, title: string, points: number): Treat => ({ ...c.base(), kind: 'treat', title: title.trim(), points });
/** Desejos com custo em pontos aparecem na loja; são o mesmo registro da wishlist. */
export const shopWishes = (db: Db): Wish[] => all(db, 'wish').filter((w) => !!w.points && ['want', 'research', 'plan', 'unlocked'].includes(w.status)).sort((a, b) => a.points! - b.points!);
export const treats = (db: Db): Treat[] => all(db, 'treat').sort((a, b) => a.points - b.points);
/** Resgata se houver saldo. Não mexe no XP e não registra compra nenhuma. */
export function redeem(db: Db, c: Ctx, item: Wish | Treat): Change {
  const cost = item.points ?? 0;
  if (cost <= 0 || balance(db).points < cost || (item.kind === 'wish' && item.status === 'redeemed')) return [];
  const rec: Redeem = { ...c.base(), kind: 'redeem', refId: item.id, title: item.title, points: cost, date: c.today };
  return [rec, ...(item.kind === 'wish' ? [{ ...item, status: 'redeemed' as const }] : []), spend(db, c, `redeem:${rec.id}`, `Resgate: ${item.title}`, cost)];
}
/** Pontos por dia: pela média real das últimas 4 semanas ou, sem histórico, por uma estimativa da rotina. */
export function pointsPerDay(db: Db, today: string): number {
  const from = addDays(today, -27);
  const got = all(db, 'ledger').filter((l) => l.date >= from && l.date <= today && !l.source.startsWith('redeem:'));
  const days = new Set(got.map((l) => l.date)).size;
  if (days >= 5) return Math.max(1, got.reduce((n, l) => n + l.points, 0) / 28);
  const r = settingsOf(db).rewards;
  return Math.max(10, habits(db).filter((h) => !h.paused).length * r.habit * 0.6 + r.task * 2);
}
export function suggestCosts(db: Db, today: string): [string, number][] {
  const d = pointsPerDay(db, today);
  const round = (n: number) => Math.max(10, Math.round(n / 10) * 10);
  return [['pequena, uns 3 dias', round(d * 3)], ['média, umas 2 semanas', round(d * 14)], ['grande, um mês', round(d * 30)]];
}
