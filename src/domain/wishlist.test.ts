import { describe, expect, it } from 'vitest';
import type { WishItem } from '@/types';
import { decide, needsDecision, startThinking, thinkState, wishTotals } from './wishlist';

const item = (p: Partial<WishItem> = {}): WishItem => ({ id: 'w', title: 'Bolsa', category: 'Roupas', status: 'quero', createdAt: '2026-12-01T10:00:00Z', ...p });

describe('Wishlist: tempo para pensar', () => {
  it('10 dias: pensando até a data, depois pede decisão', () => {
    const i = item();
    startThinking(i, 10, '2026-12-01');
    expect(i.thinkUntil).toBe('2026-12-11');
    expect(thinkState(i, '2026-12-05')).toEqual({ kind: 'pensando', daysLeft: 6, until: '2026-12-11' });
    expect(thinkState(i, '2026-12-11').kind).toBe('decidir');
    expect(needsDecision([i], '2026-12-20')).toHaveLength(1);
  });

  it('respondeu sim: nunca mais pergunta, nem depois de muito tempo', () => {
    const i = item();
    startThinking(i, 30, '2026-11-01');
    decide(i, 'sim', '2026-12-01');
    expect(thinkState(i, '2027-06-01').kind).toBe('livre');
    expect(needsDecision([i], '2028-01-01')).toHaveLength(0);
  });

  it('respondeu não: sai da lista (desisti), com data', () => {
    const i = item();
    startThinking(i, 20, '2026-11-01');
    decide(i, 'nao', '2026-11-21');
    expect(i.status).toBe('desisti');
    expect(i.droppedAt).toBe('2026-11-21');
    expect(thinkState(i, '2026-12-01').kind).toBe('livre');
  });

  it('pedir mais tempo adia a pergunta', () => {
    const i = item();
    startThinking(i, 10, '2026-11-01');
    decide(i, 'mais-tempo', '2026-11-11', 10);
    expect(thinkState(i, '2026-11-15').kind).toBe('pensando');
    expect(thinkState(i, '2026-11-21').kind).toBe('decidir');
  });

  it('sem prazo não pergunta; comprado não pergunta', () => {
    expect(thinkState(item(), '2030-01-01').kind).toBe('livre');
    expect(thinkState(item({ thinkUntil: '2026-01-01', status: 'comprado' }), '2026-12-01').kind).toBe('livre');
  });

  it('totais só contam o que ainda quero', () => {
    const t = wishTotals([item({ price: 10000 }), item({ price: 5000, category: 'Tech' }), item({ status: 'comprado', price: 99999 }), item({ category: 'Tech' })]);
    expect(t).toMatchObject({ count: 3, total: 15000, withoutPrice: 1 });
    expect(t.byCategory.get('Tech')).toEqual({ count: 2, total: 5000 });
  });
});
