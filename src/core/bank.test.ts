import { describe, expect, it } from 'vitest';
import { makeCtx, type Change } from './actions';
import { acceptBank, newBank, pendingBank, readBank } from './bank';
import { all, type Bank, type CreditCard, type Db, type Rec } from './model';
import { account, spentIn } from './money';
import { bringStatements, readStatement } from './statement';

let n = 0;
const c = (day = '2027-01-10') => makeCtx(new Date(`${day}T15:00:00`), () => `id${++n}`);
const put = (db: Db, recs: Change): Db => new Map([...db, ...recs.map((r) => [r.id, r] as const)]);
const card = { ...c().base('card'), kind: 'card', name: 'Nubank', closeDay: 20, dueDay: 27 } as CreditCard;
const start = put(new Map<string, Rec>(), [card]);

describe('ler o aviso', () => {
  it.each([
    ['Compra no débito aprovada', 'Compra de R$ 17,00 em LOJA EXEMPLO', { title: 'Loja Exemplo', cents: 1700, flow: 'out', how: 'debit' }],
    ['Compra no crédito aprovada', 'Compra de R$ 1.234,56 APROVADA em UBER *TRIP para o cartão com final 1234.', { title: 'Uber', cents: 123456, how: 'credit' }],
    ['Compra aprovada', 'Compra de R$ 12,34 APROVADA em LOJA EXEMPLO para o cartão final 0000', { title: 'Loja Exemplo', cents: 1234 }],
    ['Compra aprovada', 'Sua compra de R$ 90,00 em 3x em LIVRARIA DO CENTRO foi aprovada.', { title: 'Livraria do Centro', cents: 9000, times: 3 }],
    ['Compra aprovada', 'Compra aprovada no cartão final 1234 de R$ 50,00 em MERCADO SOL às 10:22', { title: 'Mercado Sol', cents: 5000 }],
    ['Transferência recebida', 'Você recebeu uma transferência de R$ 25,50 de Ana Exemplo.', { title: 'Ana Exemplo', cents: 2550, flow: 'in' }],
    ['Pix enviado', 'Você enviou um Pix de R$ 30,00 para Bia Exemplo', { title: 'Bia Exemplo', cents: 3000, flow: 'out', how: 'pix' }],
    ['Recebemos sua transferência', 'O valor de R$ 40,00 já está na sua conta', { title: 'Entrada', flow: 'in' }],
    ['Compra no débito aprovada', 'Compra de R$ 12,00 em SEGUROS DA ANA', { title: 'Seguros da Ana', flow: 'out' }],
    ['Estorno realizado', 'Estorno de R$ 10,00 de LOJA EXEMPLO', { flow: 'in', cents: 1000 }],
  ])('%s: %s', (t, b, want) => { expect(readBank(t, b)).toMatchObject(want); });
  it.each([
    ['Compra recusada', 'Sua compra de R$ 17,00 em LOJA foi recusada'], ['Sua fatura fechou', 'O valor é R$ 500,00'], ['Pagamento recebido', 'Recebemos o pagamento da sua fatura de R$ 500,00'],
    ['Você tem uma oferta', 'Empréstimo de até R$ 5.000,00'], ['Compra não autorizada', 'A compra de R$ 10,00 em LOJA não foi autorizada'], ['Oi', 'Novidades no app'], ['Pix agendado', 'Pix de R$ 10,00 para Ana'],
  ])('não vira gasto: %s', (t, b) => { expect(readBank(t, b)).toBe('talk'); });
  it('guarda o texto quando não entende, sem número de cartão', () => {
    const b = newBank(c(), 'Novidade', 'Débito automático final 1234 em aberto R$ 9,90')!;
    expect(b.text).not.toContain('1234');
    expect(newBank(c(), 'Aviso', 'Algo de R$ 9,90')).toMatchObject({ title: '', cents: 990 });
  });
});

describe('conferir', () => {
  const credit = newBank(c(), 'Compra no crédito aprovada', 'Compra de R$ 45,90 em LOJA EXEMPLO', 'b1')!;
  it('não conta antes do ok, e conta uma vez depois', () => {
    const db = put(start, [{ ...credit, how: 'debit' }]);
    expect(account(db)).toBe(0);
    const done = put(db, acceptBank(db, c(), db.get('b1') as Bank));
    expect(account(done)).toBe(-4590);
    expect(pendingBank(done)).toHaveLength(0);
    expect(acceptBank(done, c(), db.get('b1') as Bank)).toEqual([]);
  });
  it('no crédito vai para o cartão, e a correção vale', () => {
    const db = put(start, [credit]);
    expect(acceptBank(db, c(), credit)[0]).toMatchObject({ cardId: 'card', title: 'Loja Exemplo', cents: 4590 });
    expect(acceptBank(db, c(), credit, { title: 'Pão', cardId: '', category: 'Mercado', cents: 100 })[0]).toMatchObject({ cardId: undefined, title: 'Pão', category: 'Mercado', cents: 100, paid: true });
  });
  const csv = (rows: string) => readStatement('Nubank_2027-01-27.csv', `date,title,amount\n${rows}`);
  it('a fatura reconhece a compra confirmada', () => {
    let db = put(start, [credit]);
    db = put(db, acceptBank(db, c(), credit));
    const file = csv('2027-01-11,Loja Exemplo,45.90\n2027-01-11,Outra,10.00');
    db = put(db, bringStatements(db, c(), card, [file]));
    expect(all(db, 'money').filter((m) => m.cents === 4590)).toHaveLength(1);
    expect(spentIn(db, '2027-01', '2027-01-31').reduce((a, s) => a + s.cents, 0)).toBe(5590);
    expect(bringStatements(db, c(), card, [file]).filter((r) => r.kind === 'money')).toEqual([]);
  });
  it('duas compras iguais continuam duas', () => {
    let db = put(start, [credit]);
    db = put(db, acceptBank(db, c(), credit));
    db = put(db, bringStatements(db, c(), card, [csv('2027-01-10,Loja Exemplo,45.90\n2027-01-10,Loja Exemplo,45.90')]));
    expect(all(db, 'money').filter((m) => m.cents === 4590)).toHaveLength(2);
  });
  it('fatura trazida antes do ok também não repete', () => {
    let db = put(start, [credit]);
    db = put(db, bringStatements(db, c(), card, [csv('2027-01-10,Loja Exemplo,45.90')]));
    db = put(db, acceptBank(db, c(), credit));
    expect(all(db, 'money').filter((m) => m.cents === 4590)).toHaveLength(1);
  });
  it('compra parcelada pelo aviso casa com a primeira parcela', () => {
    const b = newBank(c(), 'Compra no crédito aprovada', 'Compra de R$ 100,00 em 3x em LOJA', 'b2')!;
    let db = put(start, [b]);
    db = put(db, acceptBank(db, c(), b));
    db = put(db, bringStatements(db, c(), card, [csv('2027-01-10,Loja - Parcela 1/3,33.34')]));
    expect(all(db, 'money')).toHaveLength(1);
    expect(all(db, 'money')[0]).toMatchObject({ cents: 10000, times: 3 });
  });
});
