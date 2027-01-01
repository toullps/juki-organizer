import type { Day } from './dates';
import { all, settingsOf, START, type Db, type Ledger, type Reward } from './model';
import type { Ctx } from './actions';

export const entriesOf = (db: Db, source: string): Ledger[] => all(db, 'ledger').filter((l) => l.source === source);
const sum = (list: Ledger[]) => list.reduce((a, l) => ({ xp: a.xp + l.xp, points: a.points + l.points }), { xp: 0, points: 0 });
export const net = (db: Db, source: string) => sum(entriesOf(db, source));
export const balance = (db: Db) => sum(all(db, 'ledger'));

function entry(db: Db, ctx: Ctx, source: string, label: string, date: Day, xp: number, points: number): Ledger {
  // O número da linha entra no id: dois aparelhos que registram a mesma conclusão geram a mesma linha.
  return { ...ctx.base(`xp:${source}:${entriesOf(db, source).length}`), kind: 'ledger', source, label, date, xp, points };
}
/** Uma ação só pontua se ainda não estiver valendo. */
export function grant(db: Db, ctx: Ctx, reward: Reward, source: string, label: string, date: Day): Ledger[] {
  const s = settingsOf(db);
  const value = Math.max(0, Math.round(s.rewards[reward] ?? 0));
  const now = net(db, source);
  if (!s.game || date < START || !value || now.xp !== 0 || now.points !== 0) return [];
  return [entry(db, ctx, source, label, date, value, value)];
}
export function revoke(db: Db, ctx: Ctx, source: string): Ledger[] {
  const now = net(db, source);
  if (now.xp === 0 && now.points === 0) return [];
  return [entry(db, ctx, source, `${entriesOf(db, source)[0].label} (desfeito)`, ctx.today, -now.xp, -now.points)];
}
/** Leva o saldo de uma fonte de volta ao valor que tinha, sem apagar linhas. */
export function restoreNet(db: Db, ctx: Ctx, source: string, target: { xp: number; points: number }): Ledger[] {
  const now = net(db, source);
  if (now.xp === target.xp && now.points === target.points) return [];
  const label = entriesOf(db, source)[0]?.label.replace(' (desfeito)', '') ?? source;
  const back = target.xp > now.xp;
  return [entry(db, ctx, source, back ? `${label} (refeito)` : `${label} (desfeito)`, ctx.today, target.xp - now.xp, target.points - now.points)];
}
/** Gasta pontos em um resgate. O XP nunca muda. */
export const spend = (db: Db, ctx: Ctx, source: string, label: string, points: number): Ledger => entry(db, ctx, source, label, ctx.today, 0, -points);
