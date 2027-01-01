import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from '../../functions/api/porta';
import { onRequestGet as agenda } from '../../functions/api/agenda/[chave]';
import { newEvent, newHabit, newTask } from './actions';
import * as P from './porta';
import { DEFAULT_SETTINGS, KPOP, type Db, type Rec } from './model';
import { setAccount } from './money';

let n = 0;
const SP = 'America/Sao_Paulo';
/** 2 de janeiro, 22h30 em São Paulo: já é dia 3 no servidor. */
const at = new Date('2027-01-03T01:30:00Z');
const c = P.ctxAt(at, SP, () => `id${++n}`);
const db = (...recs: Rec[]): Db => new Map(recs.map((r) => [r.id, r]));

describe('fuso', () => {
  it('o dia é o de quem usa, e a gravação leva a hora certa', () => {
    expect(c).toMatchObject({ today: '2027-01-02', time: '22:30', now: at.toISOString() });
    expect(P.ctxAt(at, 'Asia/Tokyo').today).toBe('2027-01-03');
    expect(P.instantIn(SP, '2027-01-05', '10:00').toISOString()).toBe('2027-01-05T13:00:00.000Z');
    expect(P.instantIn('Europe/Lisbon', '2027-07-05', '10:00').toISOString()).toBe('2027-07-05T09:00:00.000Z');
  });
});
describe('acrescentar', () => {
  it('o mesmo aviso repetido na hora tem o mesmo id', () => {
    const a = P.addNotice(c, 'Compra no débito aprovada', 'Compra de R$ 17,00 em LOJA'), b = P.addNotice(c, 'Compra no débito aprovada', 'Compra de R$ 17,00 em LOJA');
    expect(a.recs[0].id).toBe(b.recs[0].id);
    expect(a.say).toContain('para conferir');
    expect(P.stamp('x', at)).not.toBe(P.stamp('x', new Date(at.getTime() + 600_000)));
  });
  it('gasto falado e aviso sem artista', () => {
    expect(P.addSpend(c, 'mercado 45,90').recs[0]).toMatchObject({ kind: 'money', cents: 4590, paid: true });
    expect(P.addSpend(c, 'mercado').recs).toEqual([]);
    expect(P.addToSee(c, 'Weverse', 'ATEEZ está ao vivo').recs[0]).toMatchObject({ kind: 'media', shelf: 'kpop' });
    expect(P.addToSee(c, 'Loja', 'Frete grátis').recs).toEqual([]);
  });
});
describe('perguntas e botões', () => {
  const water = newHabit(new Map(), c, 'Beber água morna', { id: 'h1', target: 3, unit: 'copos' }), teeth = newHabit(new Map(), c, 'Dentes', { id: 'h2' });
  const task = newTask(c, 'Mandar carta', { id: 't1', date: '2027-01-02', firstStep: 'achar o envelope' });
  const base = db(water, teeth, task);
  it('cuidado pelo nome, sem acento, somando um por toque', () => {
    const r = P.markCare(base, c, 'agua');
    expect(r.recs[0]).toMatchObject({ kind: 'habitLog', habitId: 'h1', date: '2027-01-02', amount: 1, level: 'minimum' });
    expect(P.markCare(base, c, 'dentes').say).toBe('Dentes, feito.');
    expect(P.markCare(base, c, 'violão').recs).toEqual([]);
  });
  it('feito conclui só a tarefa tocada', () => {
    const r = P.markDone(base, c, 't1');
    expect(r.recs.filter((x) => x.kind !== 'ledger')).toMatchObject([{ id: 't1', status: 'done', doneOn: '2027-01-02' }]);
    expect(P.markDone(db(...r.recs), c, 't1').recs).toEqual([]);
  });
  it('frases', () => {
    expect(P.sayNow(base, P.ctxAt(new Date('2027-01-02T15:00:00Z'), SP))).toContain('Mandar carta. Primeiro passo: achar o envelope.');
    expect(P.sayNow(new Map(), c)).toContain('descansar');
    expect(P.sayMoney(new Map(), c)).toContain('Ainda não sei o seu saldo');
    expect(P.sayMoney(db(...setAccount(new Map(), c, 10000)), c)).toContain('Devem sobrar R$ 100,00');
    expect(P.sayDay(new Map(), c, '2027-01-03')).toBe('Nada marcado para amanhã.');
    expect(P.sayNight(base, c)).toContain('Antes de dormir: Beber água morna.');
  });
  it('os cartões não mostram atrasadas', () => {
    const late = newTask(c, 'Antiga', { id: 'old', date: '2026-12-20' });
    const b = P.board(db(water, late, { ...DEFAULT_SETTINGS, name: 'X' }), c, SP, false, null);
    expect(b.tasks).toEqual([]);
    expect(b.care[0]).toMatchObject({ name: 'Beber água morna', amount: 0, target: 3 });
    expect(b.week).toHaveLength(7);
    expect(b.kpop.length).toBeGreaterThan(0);
    const day = P.board(db(newTask(c, 'Lavar a louça', { id: 'n', date: c.today, time: '18:00', area: 'Casa' })), c, SP, false, null);
    expect(day.tasks[0]).toMatchObject({ time: '18h', tone: 2 });
    expect(day.week[0].items[0]).toMatchObject({ time: '18h', tone: 2, event: false });
  });
});
describe('calendário', () => {
  const text = P.calendar(db(newEvent(c, 'Dentista, dra; X', '2027-01-05', { id: 'e1', time: '10:00', endTime: '11:30' }), newEvent(c, 'Viagem', '2027-01-08', { id: 'e2', endDate: '2027-01-10' }), newEvent(c, 'Show', '2027-01-09', { id: 'e3', area: KPOP }), newEvent(c, 'Aula', '2027-01-04', { id: 'e4', time: '19:00', rule: { freq: 'week', every: 1, until: '2027-01-18' } })), c, SP);
  it('horário certo, vários dias e repetição, sem K-pop', () => {
    expect(text).toContain('DTSTART:20270105T130000Z\r\nDTEND:20270105T143000Z');
    expect(text).toContain('SUMMARY:Dentista\\, dra\\; X');
    expect(text).toContain('DTSTART;VALUE=DATE:20270108\r\nDTEND;VALUE=DATE:20270111');
    expect(text.match(/SUMMARY:Aula/g)).toHaveLength(3);
    expect(text).not.toContain('Show');
    expect(text.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
});
describe('a porta', () => {
  afterEach(() => vi.unstubAllGlobals());
  const KEY = `juki_${'a'.repeat(48)}`;
  const calls: { name: string; body: Record<string, unknown> }[] = [];
  const bank = (reply: (name: string) => unknown = () => null, status = 200) => { calls.length = 0; vi.stubGlobal('fetch', async (u: string, o: RequestInit) => { const name = u.split('/').pop()!; calls.push({ name, body: JSON.parse(String(o.body)) }); return new Response(JSON.stringify(reply(name)), { status }); }); };
  const ask = (body: unknown, o: RequestInit = {}) => onRequest({ request: new Request('https://x.pages.dev/api/porta', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body), ...o }) });
  it('sem chave não faz nada', async () => { bank(); expect((await ask({ o: 'nota', texto: 'oi' }, { headers: {} })).status).toBe(401); expect(calls).toEqual([]); });
  it('anota, e aguenta aspas soltas no aviso', async () => {
    bank();
    expect(await (await ask({ o: 'nota', texto: 'oi' })).text()).toBe('Guardado em Anotações.');
    expect(calls[0]).toMatchObject({ name: 'key_add', body: { items: [{ kind: 'note', text: 'oi' }] } });
    await ask('{"o":"aviso","titulo":"Compra no débito aprovada","texto":"Compra de R$ 5,00 em BAR "DO ZE""}');
    expect((calls[1].body.items as Rec[])[0]).toMatchObject({ kind: 'bank', cents: 500 });
  });
  it('formulário com foto', async () => {
    bank();
    const f = new FormData(); f.set('o', 'foto'); f.set('arquivo', new File([new Uint8Array([0xff, 0xd8, 1, 2])], 'a.jpg'));
    const r = await onRequest({ request: new Request('https://x.pages.dev/api/porta', { method: 'POST', headers: { Authorization: `Bearer ${KEY}` }, body: f }) });
    expect(r.status).toBe(200);
    expect((calls[0].body.items as { image: string }[])[0].image).toMatch(/^data:image\/jpeg;base64,/);
  });
  it('abrir um link não muda nada', async () => { bank(); expect((await onRequest({ request: new Request('https://x.pages.dev/api/porta?o=us', { headers: { Authorization: `Bearer ${KEY}` } }) })).status).toBe(405); expect(calls).toEqual([]); });
  it('chave recusada explica o que fazer', async () => { bank(() => ({ code: '28000' }), 400); const r = await ask({ o: 'nota', texto: 'a' }); expect(r.status).toBe(401); expect(await r.text()).toContain('Ajustes'); });
  it('o toque devolve a tela já mudada', async () => {
    const h = newHabit(new Map(), c, 'Dentes', { id: 'h2' });
    bank((name) => (name === 'key_read' ? { tz: SP, scope: 'use', goth: true, us: null, records: [{ ...h, start: '2020-01-01' }] } : null));
    const r = await (await ask({ o: 'cuidado', id: 'h2', tela: '1' })).json() as P.Board;
    expect(r.care[0].done).toBe(true);
    expect(calls[1].name).toBe('key_mark');
  });
  it('agenda com chave errada', async () => { bank(() => ({ code: '28000' }), 400); expect((await agenda({ params: { chave: 'x.ics' } })).status).toBe(401); });
});

describe('casa, semana e turnê nos cartões', () => {
  it('a casa mostra o cômodo, e a rotina de todo dia só aparece em hoje', () => {
    const daily = newTask(c, 'Lavar a louça', { id: 'd', date: '2027-01-01', time: '20:00', area: 'Casa', rule: { freq: 'day', every: 1 } }), once = newTask(c, 'Consertar o portão', { id: 'o', date: '2027-01-04', area: 'Casa' });
    const b = P.board(db(daily, once), c, SP, false, null);
    expect(b.house.items[0]).toMatchObject({ key: 'd@2027-01-02', room: 'Cozinha', now: true, time: '20h' });
    expect(b.house).toMatchObject({ left: 1 });
    expect(b.house.items.find((x) => x.key === 'o')).toMatchObject({ now: false, room: 'Entrada' });
    expect(b.week.map((d) => d.items.map((x) => x.id))).toEqual([['d@2027-01-02'], [], ['o'], [], [], [], []]);
  });
  it('uma turnê ocupa uma linha', () => {
    const k = P.board(new Map(), c, SP, false, null).kpop.map((x) => `${x.who}|${x.name.split(',')[0]}`);
    expect(new Set(k).size).toBe(k.length);
  });
});
