import { describe, expect, it } from 'vitest';
import * as A from './actions';
import * as M from './money';
import * as S from './statement';
import { all, type Db, type Rec } from './model';
import { undoChange } from './undo';

// Todos os nomes e valores aqui são inventados.
let n = 0;
const at = (day: string) => A.makeCtx(new Date(`${day}T15:00:00`), () => `s${++n}`);
const put = (db: Db, recs: Rec[]): Db => { const m = new Map(db); for (const r of recs) m.set(r.id, r); return m; };
const empty: Db = new Map();
const c = at('2027-03-20');
const csv = (...l: string[]) => ['date,title,amount', ...l].join('\n');
const abr = S.readStatement('Nubank_2027-04-16.csv', csv(
  '2027-03-18,Pagamento recebido,"- 50,00"',
  '2027-03-16,Pagamento recebido,"- 900,00"',
  '2027-03-15,Loja Azul - Parcela 1/3,"33,34"',
  '2027-03-12,Pix no Crédito - UBER DO BRASIL TECNOLOGIA LTDA. - 1/2,"10,00"',
  '2027-03-12,Pix no Crédito - UBER DO BRASIL TECNOLOGIA LTDA. - 1/2,"10,00"',
  '2027-03-11,"Casa, Mesa e Cia","1.200,00"',
  '2027-03-11,Estorno de compra,"- 20,00"',
  '2027-03-09,Curso Verde - Parcela 3/4,"25,00"'));
const mai = S.readStatement('Nubank_2027-05-16.csv', csv(
  '2027-04-16,Loja Azul - Parcela 2/3,"33,33"',
  '2027-04-16,Pix no Crédito - UBER DO BRASIL TECNOLOGIA LTDA. - 2/2,"10,00"',
  '2027-04-16,Pix no Crédito - UBER DO BRASIL TECNOLOGIA LTDA. - 2/2,"10,00"',
  '2027-04-16,Curso Verde - Parcela 4/4,"25,00"'));
const card = S.newCard(c, '2027-04-16');
const totals = (db: Db) => Object.fromEntries(M.billsOf(db, card, c.today).map((b) => [b.month, b.total]));

describe('ler a fatura', () => {
  it('separa pagamentos, estornos, parcelas e vírgulas no nome', () => {
    expect(abr.payments).toHaveLength(2);
    expect(abr.rows).toHaveLength(6);
    expect(abr.rows.find((r) => r.title === 'Casa, Mesa e Cia')?.cents).toBe(120000);
    expect(abr.rows.find((r) => r.cents < 0)?.cents).toBe(-2000);
  });
  it('recusa arquivo estranho sem trazer pela metade', () => {
    expect(() => S.readStatement('fatura.csv', csv())).toThrow(/vencimento/);
    expect(() => S.readStatement('Nubank_2027-04-16.csv', 'a;b')).toThrow(/não parece/);
    expect(() => S.readStatement('Nubank_2027-04-16.csv', csv('2027-04-01,Loja,abc'))).toThrow(/Não entendi/);
  });
  it('arruma nomes e sugere categorias', () => {
    expect(S.niceTitle('Pix no Crédito - LOJA DE FLORES LTDA')).toBe('Loja de Flores');
    expect(S.niceTitle('Pix no Crédito - ZAZA S.A.')).toBe('Zaza');
    expect([S.kindOf('Pix no Crédito - 99 FOOD LTDA'), S.kindOf('Pix no Crédito - 99 TECNOLOGIA LTDA'), S.kindOf('Pix no Crédito - PESSOA QUALQUER')]).toEqual(['Comida fora', 'Transporte', undefined]);
  });
});
describe('trazer faturas', () => {
  const db = put(empty, S.bringStatements(empty, c, card, [mai, abr]));
  it('cada fatura fica com o mesmo total do arquivo, e as parcelas que faltam são previstas', () => {
    expect(totals(db)).toEqual({ '2027-04': 3334 + 2000 + 120000 - 2000 + 2500, '2027-05': 3333 + 2000 + 2500, '2027-06': 3333 });
  });
  it('junta parcelas da mesma compra sem inventar faturas antigas', () => {
    expect(all(db, 'money')).toHaveLength(6);
    expect(all(db, 'money').find((m) => m.title === 'Curso Verde')).toMatchObject({ times: 4, skip: 2, date: '2027-01-09' });
  });
  it('só o pagamento feito depois do vencimento anterior conta como adiantado', () => {
    expect(M.billsOf(db, card, c.today).find((b) => b.month === '2027-04')?.paid).toBe(5000);
    const no = put(empty, S.bringStatements(empty, c, card, [abr], () => false));
    expect(all(no, 'invoice')).toHaveLength(0);
  });
  it('trazer de novo, junto ou separado, não repete nada', () => {
    expect(S.bringStatements(db, c, card, [abr, mai])).toEqual([]);
    const one = put(empty, S.bringStatements(empty, c, card, [mai]));
    const two = put(one, S.bringStatements(one, c, card, [abr]));
    expect(totals(two)).toEqual(totals(db));
  });
  it('não mexe no saldo que já tinha sido informado', () => {
    const told = put(empty, M.setAccount(empty, c, 30000));
    expect(M.account(put(told, S.bringStatements(told, c, card, [abr])))).toBe(30000);
  });
  it('fatura vencida entra como paga', () => {
    const late = at('2027-04-20');
    const old = put(empty, S.bringStatements(empty, late, card, [abr]));
    expect(M.billsOf(old, card, late.today).find((b) => b.month === '2027-04')?.left).toBe(0);
  });
  it('desfazer tira tudo, e dá para trazer outra vez', () => {
    const change = S.bringStatements(empty, c, card, [abr, mai]);
    const gone = put(put(empty, change), undoChange(empty, put(empty, change), c, change));
    expect(all(gone, 'money')).toHaveLength(0);
    expect(S.planStatements(gone, c, card, [abr]).fresh).toBe(6);
  });
});
