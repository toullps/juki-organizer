import { describe, expect, it } from 'vitest';
import type { CardPurchase, CreditCard, Medication, ShowEvent, Task } from '@/types';
import { computeSchedule, plannedTotal, summarize } from './medication';
import { buildInvoice, calcSettlement, cardOverview, closingDate, dueDate, invoiceKeyForPurchase, splitInstallments, parseMoney, fmtMoney, settlementSentence } from './finance';
import { occurrenceDates, expandTasks } from './recurrence';
import { eventBudget } from './events';
import { inQuietHours, dueForDisplay, type NotificationItem } from './notifications';

const med = (m: Partial<Medication>): Medication => ({
  id: 'm', name: 'Teste', startDate: '2026-11-25', firstTime: '19:00', schedule: { type: 'intervalo', hours: 24 },
  continuous: false, prescriptionFileIds: [], doses: [], ...m,
});

describe('Medicamentos', () => {
  it('Exemplo 1: uso diário, 30 dias → 30 administrações às 19:00', () => {
    const m = med({ durationDays: 30 });
    expect(plannedTotal(m)).toBe(30);
    const s = computeSchedule(m);
    expect(s).toHaveLength(30);
    expect(s[0].scheduledAt).toBe('2026-11-25T19:00');
    expect(s[1].scheduledAt).toBe('2026-11-26T19:00');
    expect(s[29].scheduledAt).toBe('2026-12-24T19:00');
  });

  it('cadastrado com o tratamento já em andamento: doses anteriores não ficam atrasadas', () => {
    // começou em 25/11, cadastrado em 01/12 às 10:00
    const m = med({ durationDays: 30, trackedFrom: '2026-12-01T10:00' });
    const s = summarize(m, '2026-12-01T10:05');
    expect(s.needsReview).toHaveLength(0);
    expect(s.before).toBe(6); // 25/11 a 30/11
    expect(s.slots.slice(0, 6).every((x) => x.status === 'anterior')).toBe(true);
    expect(s.remaining).toBe(24);
    expect(s.next?.scheduledAt).toBe('2026-12-01T19:00');
    // depois do cadastro, dose esquecida volta a pedir revisão
    const later = summarize(m, '2026-12-02T09:00');
    expect(later.needsReview.map((x) => x.scheduledAt)).toEqual(['2026-12-01T19:00']);
  });

  it('dose que ainda estava na janela no momento do cadastro continua pedindo confirmação', () => {
    const m = med({ durationDays: 30, trackedFrom: '2026-12-01T20:00' });
    const s = summarize(m, '2026-12-01T20:05');
    expect(s.before).toBe(6);
    expect(s.next?.scheduledAt).toBe('2026-12-01T19:00');
    expect(s.next?.status).toBe('agora');
  });

  it('Exemplo 2: intervalo de 48 horas, 4 aplicações', () => {
    const s = computeSchedule(med({ schedule: { type: 'intervalo', hours: 48 }, totalDoses: 4 }));
    expect(s.map((x) => x.scheduledAt)).toEqual(['2026-11-25T19:00', '2026-11-27T19:00', '2026-11-29T19:00', '2026-12-01T19:00']);
  });

  it('Exemplo 3: segunda, quarta e sexta, 5 aplicações', () => {
    // 25/11/2026 é quarta-feira
    const s = computeSchedule(med({ schedule: { type: 'dias_semana', weekdays: [1, 3, 5] }, firstTime: '08:30', totalDoses: 5 }));
    expect(s.map((x) => x.scheduledAt)).toEqual(['2026-11-25T08:30', '2026-11-27T08:30', '2026-11-30T08:30', '2026-12-02T08:30', '2026-12-04T08:30']);
  });

  it('a cada 8 horas atravessa a meia-noite corretamente', () => {
    const s = computeSchedule(med({ schedule: { type: 'intervalo', hours: 8 }, firstTime: '22:00', totalDoses: 4 }));
    expect(s.map((x) => x.scheduledAt)).toEqual(['2026-11-25T22:00', '2026-11-26T06:00', '2026-11-26T14:00', '2026-11-26T22:00']);
  });

  it('tratamento contínuo gera doses sem fim até o horizonte', () => {
    const m = med({ continuous: true });
    expect(plannedTotal(m)).toBeUndefined();
    expect(computeSchedule(m, '2026-12-04T23:59')).toHaveLength(10);
  });

  it('dose esquecida fica em revisão e não desloca a programação', () => {
    const m = med({
      schedule: { type: 'intervalo', hours: 48 }, totalDoses: 4,
      doses: [{ id: 'd0', index: 0, scheduledAt: '2026-11-25T19:00', status: 'administrada', givenAt: '2026-11-25T19:10', recordedAt: '' }],
    });
    // agora: 28/11 às 10:00 → dose de 27/11 19:00 foi esquecida
    const sum = summarize(m, '2026-11-28T10:00');
    expect(sum.given).toBe(1);
    expect(sum.remaining).toBe(3);
    expect(sum.needsReview.map((s) => s.scheduledAt)).toEqual(['2026-11-27T19:00']);
    expect(sum.next?.scheduledAt).toBe('2026-11-29T19:00'); // não foi deslocada
    expect(sum.progress).toBeCloseTo(0.25);
  });

  it('registro atrasado conta como administrado e marca não administrada separadamente', () => {
    const m = med({
      schedule: { type: 'intervalo', hours: 48 }, totalDoses: 4,
      doses: [
        { id: 'a', index: 0, scheduledAt: '2026-11-25T19:00', status: 'administrada', givenAt: '2026-11-25T19:00', recordedAt: '' },
        { id: 'b', index: 1, scheduledAt: '2026-11-27T19:00', status: 'administrada', givenAt: '2026-11-27T23:40', recordedAt: '' },
        { id: 'c', index: 2, scheduledAt: '2026-11-29T19:00', status: 'nao_administrada', recordedAt: '' },
      ],
    });
    const sum = summarize(m, '2026-11-30T09:00');
    expect(sum.given).toBe(2);
    expect(sum.skipped).toBe(1);
    expect(sum.remaining).toBe(1);
    expect(sum.needsReview).toHaveLength(0);
    expect(sum.finished).toBe(false);
  });

  it('agora: dose do horário atual aparece como "agora"', () => {
    const sum = summarize(med({ durationDays: 30 }), '2026-11-25T19:30');
    expect(sum.next?.status).toBe('agora');
    expect(sum.next?.index).toBe(0);
  });
});

const card: CreditCard = { id: 'c', name: 'Roxinho', limit: 500000, closingDay: 3, dueDay: 10, color: '#000' };

describe('Cartões e faturas', () => {
  it('compra antes do fechamento entra na fatura do mês; no dia do fechamento vai para a próxima', () => {
    expect(invoiceKeyForPurchase(card, '2026-12-02')).toBe('2026-12');
    expect(invoiceKeyForPurchase(card, '2026-12-03')).toBe('2027-01');
    expect(invoiceKeyForPurchase(card, '2026-12-20')).toBe('2027-01');
  });

  it('vencimento no mesmo mês ou no seguinte conforme os dias', () => {
    expect(closingDate(card, '2026-12')).toBe('2026-12-03');
    expect(dueDate(card, '2026-12')).toBe('2026-12-10');
    const c2: CreditCard = { ...card, closingDay: 28, dueDay: 5 };
    expect(dueDate(c2, '2026-12')).toBe('2027-01-05');
    // fevereiro: fechamento dia 30 vira 28
    expect(closingDate({ ...card, closingDay: 30 }, '2027-02')).toBe('2027-02-28');
  });

  it('parcelamento distribui nas faturas certas com centavos corretos', () => {
    expect(splitInstallments(10000, 3)).toEqual([3334, 3333, 3333]);
    const purchases: CardPurchase[] = [
      { id: 'p1', cardId: 'c', description: 'Fone', amount: 30000, date: '2026-11-15', category: 'Compras', installments: 3 },
      { id: 'p2', cardId: 'c', description: 'Mercado', amount: 12050, date: '2026-12-01', category: 'Alimentação', installments: 1 },
    ];
    const dec = buildInvoice(card, '2026-12', purchases, [], '2026-12-01');
    expect(dec.total).toBe(10000 + 12050);
    expect(dec.items.find((i) => i.purchase.id === 'p1')).toMatchObject({ installment: 1, of: 3 });
    const feb = buildInvoice(card, '2027-02', purchases, [], '2026-12-01');
    expect(feb.total).toBe(10000);
    expect(feb.items[0]).toMatchObject({ installment: 3, of: 3 });
    expect(buildInvoice(card, '2027-03', purchases, [], '2026-12-01').total).toBe(0);
  });

  it('pagamento parcial e integral e limite disponível', () => {
    const purchases: CardPurchase[] = [{ id: 'p1', cardId: 'c', description: 'X', amount: 60000, date: '2026-11-10', category: 'x', installments: 2 }];
    // ref 07/12: fatura atual = jan (fechamento 03/12 já passou); fechada = dez
    const ov0 = cardOverview(card, purchases, [], '2026-12-07');
    expect(ov0.current.key).toBe('2027-01');
    expect(ov0.closed?.key).toBe('2026-12');
    expect(ov0.closed?.status).toBe('fechada');
    expect(ov0.usedLimit).toBe(60000);
    const partial = cardOverview(card, purchases, [{ id: 'x', cardId: 'c', invoiceKey: '2026-12', amount: 10000, date: '2026-12-07' }], '2026-12-07');
    expect(partial.closed?.status).toBe('parcial');
    expect(partial.closed?.remaining).toBe(20000);
    expect(partial.availableLimit).toBe(500000 - 50000);
    const full = cardOverview(card, purchases, [{ id: 'x', cardId: 'c', invoiceKey: '2026-12', amount: 30000, date: '2026-12-07' }], '2026-12-07');
    expect(full.closed?.status).toBe('paga');
  });
});

describe('Acertos', () => {
  it('exemplo do enunciado: pai deve 230, eu devo 50 → 180 a receber', () => {
    const calc = calcSettlement([{ amount: 15000 }, { amount: 8000 }], [{ amount: 5000 }]);
    expect(calc).toEqual({ theyOwe: 23000, iOwe: 5000, net: 18000, direction: 'receber' });
    expect(settlementSentence('Pai', calc)).toContain('Pai precisa pagar');
    expect(settlementSentence('Pai', calc)).toContain('180,00');
  });
  it('saldo negativo: eu pago', () => {
    const calc = calcSettlement([{ amount: 1000 }], [{ amount: 4000 }]);
    expect(calc.direction).toBe('pagar');
    expect(settlementSentence('Mãe', calc)).toMatch(/^Você precisa pagar R\$\s30,00 para Mãe/);
  });
  it('valores iguais se compensam', () => {
    expect(calcSettlement([{ amount: 1000 }], [{ amount: 1000 }]).direction).toBe('quite');
  });
  it('conversão de valores em reais', () => {
    expect(parseMoney('1.234,56')).toBe(123456);
    expect(parseMoney('80')).toBe(8000);
    expect(parseMoney('12.5')).toBe(1250);
    expect(fmtMoney(18000)).toMatch(/R\$\s180,00/);
  });
});

describe('Recorrência', () => {
  it('dias específicos da semana', () => {
    expect(occurrenceDates('2026-12-07', { freq: 'dias_semana', weekdays: [1, 3] }, '2026-12-07', '2026-12-16')).toEqual(['2026-12-07', '2026-12-09', '2026-12-14', '2026-12-16']);
  });
  it('mensal no dia 31 respeita meses curtos', () => {
    expect(occurrenceDates('2027-01-31', { freq: 'mensal' }, '2027-01-01', '2027-04-30')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  });
  it('término por quantidade e por data', () => {
    expect(occurrenceDates('2026-12-01', { freq: 'diaria', end: { type: 'vezes', count: 3 } }, '2026-12-01', '2026-12-31')).toHaveLength(3);
    expect(occurrenceDates('2026-12-01', { freq: 'intervalo', interval: 3, end: { type: 'data', date: '2026-12-10' } }, '2026-12-01', '2026-12-31')).toEqual(['2026-12-01', '2026-12-04', '2026-12-07', '2026-12-10']);
  });
  it('concluir uma ocorrência não conclui a rotina e mover mantém histórico', () => {
    const t: Task = {
      id: 't', title: 'Regar plantas', kind: 'tarefa', date: '2026-12-01', category: 'pessoal', subtasks: [], attachmentIds: [], status: 'pendente', createdAt: '', updatedAt: '',
      recurrence: { freq: 'diaria' },
      occurrences: { '2026-12-01': { status: 'concluida' }, '2026-12-02': { status: 'movida', movedTo: '2026-12-05' } },
    };
    const inst = expandTasks([t], '2026-12-01', '2026-12-05');
    expect(inst.find((i) => i.occurrence === '2026-12-01')?.done).toBe(true);
    expect(inst.find((i) => i.occurrence === '2026-12-03')?.done).toBe(false);
    expect(inst.filter((i) => i.date === '2026-12-05')).toHaveLength(2);
    expect(inst.find((i) => i.date === '2026-12-02')).toBeUndefined();
  });
});

describe('Shows & Viagens: orçamento sem duplicação', () => {
  it('separa planejado, gasto, pago e a pagar', () => {
    const ev = {
      expenses: [
        { id: 'e1', category: 'ingresso', description: 'Ingresso', estimated: 40000, status: 'a_pagar', financeMode: 'cartao', linkedPurchaseId: 'p1' },
        { id: 'e2', category: 'passagens', description: 'Ônibus', estimated: 20000, status: 'a_pagar', financeMode: 'conta', linkedBillId: 'b1' },
        { id: 'e3', category: 'alimentacao', description: 'Comida', estimated: 15000, status: 'planejado', financeMode: 'planejamento' },
        { id: 'e4', category: 'hospedagem', description: 'Casa da tia', estimated: 0, status: 'pago', financeMode: 'planejamento' },
      ],
    } as unknown as ShowEvent;
    const data = {
      bills: [{ id: 'b1', description: 'Ônibus', amount: 18000, dueDate: '2026-12-20', category: 'x', status: 'pendente' as const }],
      purchases: [{ id: 'p1', cardId: 'c', description: 'Ingresso', amount: 42000, date: '2026-11-10', category: 'x', installments: 2 }],
      cards: [card],
      cardPayments: [{ id: 'pay', cardId: 'c', invoiceKey: '2026-12', amount: 21000, date: '2026-12-05' }],
    };
    const b = eventBudget(ev, data, '2026-12-07');
    expect(b.planned).toBe(75000);
    expect(b.spent).toBe(42000 + 18000);
    expect(b.paid).toBe(21000);
    expect(b.toPay).toBe(21000 + 18000);
    expect(b.difference).toBe(75000 - 60000);
  });
});

describe('Notificações', () => {
  it('horário de silêncio atravessando a meia-noite', () => {
    expect(inQuietHours('23:30', '22:00', '07:00')).toBe(true);
    expect(inQuietHours('06:59', '22:00', '07:00')).toBe(true);
    expect(inQuietHours('12:00', '22:00', '07:00')).toBe(false);
  });
  it('repete aviso não confirmado depois do intervalo, no máximo 3 vezes', () => {
    const n = { key: 'k', at: '2026-12-07T19:00', done: false, repeatMinutes: 15 } as NotificationItem;
    expect(dueForDisplay([n], {}, '2026-12-07T19:01')).toHaveLength(1);
    expect(dueForDisplay([n], { k: { shownAt: '2026-12-07T19:01', shownCount: 1 } }, '2026-12-07T19:10')).toHaveLength(0);
    expect(dueForDisplay([n], { k: { shownAt: '2026-12-07T19:01', shownCount: 1 } }, '2026-12-07T19:16')).toHaveLength(1);
    expect(dueForDisplay([n], { k: { shownAt: '2026-12-07T19:31', shownCount: 3 } }, '2026-12-07T20:00')).toHaveLength(0);
  });
});
