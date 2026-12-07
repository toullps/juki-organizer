import type { AppData, ISODate, WishItem } from '@/types';
import { addDays, diffDays, today } from './dates';

export const DEFAULT_WISH_CATEGORIES = ['Coleção', 'Roupas', 'Casa', 'Tech', 'Beleza', 'Livros', 'Presentes', 'Outros'];
export const THINK_OPTIONS = [0, 10, 20, 30];

export const wishItems = (d: AppData) => d.wishlist ?? [];
export const wishCategories = (d: AppData) => (d.wishCategories?.length ? d.wishCategories : DEFAULT_WISH_CATEGORIES);

export type ThinkState = { kind: 'livre' } | { kind: 'pensando'; daysLeft: number; until: ISODate } | { kind: 'decidir'; since: ISODate };

/** Situação do "tempo para pensar" de um item. */
export function thinkState(item: WishItem, ref: ISODate = today()): ThinkState {
  if (item.status !== 'quero' || !item.thinkUntil || item.confirmedAt) return { kind: 'livre' };
  if (ref < item.thinkUntil) return { kind: 'pensando', daysLeft: diffDays(item.thinkUntil, ref), until: item.thinkUntil };
  return { kind: 'decidir', since: item.thinkUntil };
}

export const needsDecision = (items: WishItem[], ref: ISODate = today()) => items.filter((i) => thinkState(i, ref).kind === 'decidir');

export function startThinking(item: WishItem, days: number, ref: ISODate = today()) {
  if (days > 0) { item.thinkDays = days; item.thinkUntil = addDays(ref, days); item.confirmedAt = undefined; }
  else { item.thinkDays = undefined; item.thinkUntil = undefined; }
}

/** Resposta à pergunta "ainda quer?". Sim = nunca mais pergunta. */
export function decide(item: WishItem, answer: 'sim' | 'nao' | 'mais-tempo', ref: ISODate = today(), moreDays = 10) {
  if (answer === 'sim') item.confirmedAt = new Date().toISOString();
  else if (answer === 'nao') { item.status = 'desisti'; item.droppedAt = ref; }
  else item.thinkUntil = addDays(ref, moreDays);
}

export function wishTotals(items: WishItem[]) {
  const active = items.filter((i) => i.status === 'quero');
  const byCategory = new Map<string, { count: number; total: number }>();
  for (const i of active) {
    const c = byCategory.get(i.category) ?? { count: 0, total: 0 };
    c.count++; c.total += i.price ?? 0;
    byCategory.set(i.category, c);
  }
  return { count: active.length, total: active.reduce((s, i) => s + (i.price ?? 0), 0), withoutPrice: active.filter((i) => !i.price).length, byCategory };
}
