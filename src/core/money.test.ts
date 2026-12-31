import { describe, expect, it } from 'vitest';
import * as A from './actions';
import * as M from './money';
import { grant, balance } from './ledger';
import { all, get, type CreditCard, type Db, type Debt, type Jar, type Money, type Rec, type Wish } from './model';
import { redeem, newTreat, suggestCosts } from './shop';
import { undoChange } from './undo';

let n = 0;
const at = (day: string) => A.makeCtx(new Date(`${day}T15:00:00`), () => `m${++n}`);
const put = (db: Db, recs: Rec[]): Db => { const m = new Map(db); for (const r of recs) m.set(r.id, r); return m; };
const empty: Db = new Map();
const c = at('2027-01-04');
const T = '2027-01-04';
const card = (closeDay = 10, dueDay = 17): CreditCard => ({ ...c.base('card'), kind: 'card', name: 'Roxo', closeDay, dueDay });

describe('ler valores', () => {
  it('entende números brasileiros', () => {
    expect([M.parseCents('45'), M.parseCents('45,9'), M.parseCents('1.234,56'), M.parseCents('45.90'), M.parseCents('R$ 10'), M.parseCents('abc'), M.parseCents('')]).toEqual([4500, 4590, 123456, 4590, 1000, undefined, undefined]);
    expect(M.brl(123456)).toBe('R$ 1.234,56');
  });
  it('separa nome, valor, data e parcelas', () => {
    expect(M.parseMoney('mercado 45,90', T)).toMatchObject({ title: 'mercado', cents: 4590 });
    expect(M.parseMoney('mercado 45,90 ontem', T)).toMatchObject({ title: 'mercado', cents: 4590, date: '2027-01-03' });
    expect(M.parseMoney('tênis R$ 300 em 3x', T)).toMatchObject({ title: 'tênis', cents: 30000, times: 3 });
    expect(M.parseMoney('luz 120 dia 10/01', T)).toMatchObject({ title: 'luz', cents: 12000, date: '2027-01-10' });
    expect(M.parseMoney('luz dia 10/01 120', T)).toMatchObject({ title: 'luz', cents: 12000, date: '2027-01-10' });
    expect(M.parseMoney('50 reais de uber', T)).toMatchObject({ cents: 5000 });
    expect(M.parseMoney('mercado', T).cents).toBeUndefined();
  });
});
describe('conta', () => {
  it('saldo muda com gasto e ganho, e o acerto não conta como gasto', () => {
    let db = put(empty, M.setAccount(empty, c, 100000));
    expect(M.account(db)).toBe(100000);
    db = put(db, [M.newMoney(c, { title: 'mercado', cents: 4590, flow: 'out', category: 'Mercado' })]);
    expect(M.account(db)).toBe(95410);
    expect(M.byCategory(M.spentIn(db, '2027-01', T))).toEqual([['Mercado', 4590]]);
    db = put(db, M.setAccount(db, c, 90000));
    expect(M.account(db)).toBe(90000);
    expect(M.spentIn(db, '2027-01', T)).toHaveLength(1);
  });
  it('conta futura fica pendente até pagar, e dá para desfazer', () => {
    let db = put(empty, [M.newMoney(c, { title: 'luz', cents: 12000, flow: 'out', date: '2027-01-10' })]);
    expect(M.account(db)).toBe(0);
    expect(M.overview(db, T)).toMatchObject({ toPay: 12000, toGet: 0 });
    const line = M.pendingLines(db, T, '2027-01-31')[0];
    const change = M.payLine(db, c, line);
    const paid = put(db, change);
    expect(M.account(paid)).toBe(-12000);
    expect(M.overview(paid, T).toPay).toBe(0);
    db = put(paid, undoChange(db, paid, c, change));
    expect(M.overview(db, T).toPay).toBe(12000);
  });
  it('conta que se repete tem um pagamento por mês e guarda o valor da época', () => {
    const m = M.newMoney(c, { title: 'internet', cents: 10000, flow: 'out', date: '2027-01-05', rule: { freq: 'month', every: 1 } });
    let db = put(empty, [m]);
    db = put(db, M.payLine(db, c, M.linesOf(db, '2027-01-01', '2027-01-31')[0]));
    db = put(db, [{ ...m, cents: 11000 }]);
    expect(M.account(db)).toBe(-10000);
    expect(M.pendingLines(db, '2027-02-10', '2027-02-28')).toMatchObject([{ date: '2027-02-05', cents: 11000 }]);
    expect(M.pendingLines(put(db, M.skipLine(c, M.pendingLines(db, '2027-02-10', '2027-02-28')[0])), '2027-02-10', '2027-02-28')).toHaveLength(0);
  });
  it('passar a repetir mantém o que já foi pago', () => {
    const m = M.newMoney(c, { title: 'streaming', cents: 3000, flow: 'out' });
    const db = put(put(empty, [m]), M.setMoneyRule(c, m, { freq: 'month', every: 1 }));
    expect(M.account(db)).toBe(-3000);
    expect(M.account(put(db, M.removeMoney(db, c, get(db, 'money', m.id)!)))).toBe(0);
  });
});
describe('cartão', () => {
  it('fecha e vence nos dias certos', () => {
    expect(M.invoiceMonth(card(), '2027-01-09')).toBe('2027-01');
    expect(M.invoiceMonth(card(), '2027-01-10')).toBe('2027-02');
    expect(M.dueOn(card(), '2027-01')).toBe('2027-01-17');
    expect(M.dueOn(card(28, 5), '2027-01')).toBe('2027-02-05');
    expect(M.closesOn(card(31, 5), '2027-02')).toBe('2027-02-28');
  });
  it('parcelas somam o total exato', () => { expect(M.split(10000, 3)).toEqual([3334, 3333, 3333]); });
  it('compra parcelada entra nas faturas certas sem contar duas vezes', () => {
    let db = put(empty, [card(), M.newMoney(c, { title: 'tênis', cents: 30000, flow: 'out', cardId: 'card', times: 3, category: 'Compras' })]);
    expect(M.account(db)).toBe(0);
    const bills = M.billsOf(db, card(), T);
    expect(bills.map((b) => [b.month, b.left])).toEqual([['2027-01', 10000], ['2027-02', 10000], ['2027-03', 10000]]);
    expect(M.cardUsed(db, card(), T)).toBe(30000);
    db = put(db, M.payBill(db, c, bills[0]));
    expect(M.account(db)).toBe(-10000);
    expect(M.byCategory(M.spentIn(db, '2027-01', T))).toEqual([['Compras', 10000]]);
    expect(M.cardUsed(db, card(), T)).toBe(20000);
    expect(M.overview(db, T).toPay).toBe(0);
  });
  it('compra depois de pagar a fatura deixa só a diferença', () => {
    let db = put(empty, [card(), M.newMoney(c, { title: 'a', cents: 5000, flow: 'out', cardId: 'card' })]);
    db = put(db, M.payBill(db, c, M.billsOf(db, card(), T)[0]));
    db = put(db, [M.newMoney(c, { title: 'b', cents: 700, flow: 'out', cardId: 'card' })]);
    expect(M.billsOf(db, card(), T)[0]).toMatchObject({ total: 5700, paid: 5000, left: 700 });
    db = put(db, M.payBill(db, c, M.billsOf(db, card(), T)[0]));
    expect(M.account(db)).toBe(-5700);
    expect(all(db, 'invoice')).toHaveLength(1);
  });
  it('assinatura no cartão entra em cada fatura', () => {
    const db = put(empty, [card(), M.newMoney(c, { title: 'música', cents: 2000, flow: 'out', cardId: 'card', rule: { freq: 'month', every: 1 } })]);
    expect(M.billsOf(db, card(), '2027-02-12').filter((b) => b.left).map((b) => b.month)).toEqual(['2027-01', '2027-02', '2027-03']);
  });
});
describe('dívidas e reservas', () => {
  it('pagar reduz a dívida e nunca passa do total', () => {
    const debt: Debt = { ...c.base('d'), kind: 'debt', name: 'Empréstimo', total: 25000 };
    let db = put(empty, [debt]);
    db = put(db, M.planDebt(db, c, debt, 10000, T));
    for (const day of ['2027-01-04', '2027-02-04', '2027-03-04']) { const x = at(day); db = put(db, M.payLine(db, x, M.pendingLines(db, day, day)[0])); }
    expect(M.debtLeft(db, debt)).toBe(0);
    expect(M.account(db)).toBe(-25000);
    expect(M.pendingLines(db, '2027-06-01', '2027-06-30')).toHaveLength(0);
  });
  it('reserva separa do disponível sem sumir da conta', () => {
    const jar: Jar = { ...c.base('j'), kind: 'jar', name: 'Viagem', goal: 50000 };
    let db = put(put(empty, M.setAccount(empty, c, 100000)), [jar]);
    db = put(db, M.moveJar(db, c, 'j', 30000));
    expect(M.overview(db, T)).toMatchObject({ account: 100000, reserved: 30000, free: 70000 });
    db = put(db, M.moveJar(db, c, 'j', -99999));
    expect(M.jarBalance(db, 'j')).toBe(0);
  });
  it('comprar um desejo registra uma vez e solta a reserva', () => {
    const w: Wish = A.newWish(c, 'Álbum', { cents: 15000 });
    const jar: Jar = { ...c.base('j'), kind: 'jar', name: '', wishId: w.id };
    let db = put(put(empty, M.setAccount(empty, c, 50000)), [w, jar]);
    db = put(db, M.moveJar(db, c, 'j', 15000));
    expect(M.jarGoal(db, jar)).toBe(15000);
    db = put(db, M.buyWish(db, c, w, { cents: 15000 }));
    db = put(db, M.buyWish(db, c, get(db, 'wish', w.id)!, { cents: 15000 }));
    expect(all(db, 'money').filter((m: Money) => m.wishId === w.id)).toHaveLength(1);
    expect(M.overview(db, T)).toMatchObject({ account: 35000, reserved: 0, free: 35000 });
    expect(balance(db)).toEqual({ xp: 0, points: 0 });
  });
  it('marcar como adquirido sem registrar não mexe no dinheiro', () => {
    const w = A.newWish(c, 'Livro', { cents: 5000 });
    expect(M.account(put(empty, M.buyWish(put(empty, [w]), c, w)))).toBe(0);
  });
});
describe('loja', () => {
  const rich = put(empty, grant(empty, c, 'project', 'project:x', 'Projeto', T)); // 100 pontos
  it('resgatar gasta pontos, mantém o XP e não cria despesa', () => {
    const w = A.newWish(c, 'Jogo', { points: 80, cents: 9000 });
    const db = put(rich, [w]);
    const change = redeem(db, c, w);
    const after = put(db, change);
    expect(balance(after)).toEqual({ xp: 100, points: 20 });
    expect(get(after, 'wish', w.id)!.status).toBe('redeemed');
    expect(all(after, 'money')).toHaveLength(0);
    const back = put(after, undoChange(db, after, c, change));
    expect(balance(back)).toEqual({ xp: 100, points: 100 });
    expect(all(back, 'redeem')).toHaveLength(0);
    expect(get(back, 'wish', w.id)!.status).toBe('want');
  });
  it('sem saldo não resgata; recompensa simples pode repetir', () => {
    const t = newTreat(c, 'Tarde de jogo', 40);
    let db = put(rich, [t]);
    db = put(db, redeem(db, c, t)); db = put(db, redeem(db, c, t));
    expect(redeem(db, c, t)).toEqual([]);
    expect(balance(db)).toEqual({ xp: 100, points: 20 });
    expect(all(db, 'redeem')).toHaveLength(2);
  });
  it('sugere custos crescentes', () => { const v = suggestCosts(empty, T).map((x) => x[1]); expect(v[0]).toBeLessThan(v[1]); expect(v[1]).toBeLessThan(v[2]); });
});
