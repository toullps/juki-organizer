import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import * as A from '../core/actions';
import { dayMoney, subscriptions } from '../core/extras';
import * as M from '../core/money';
import * as S from '../core/statement';
import { MONTHS, relativeDay, shortDay, type Day } from '../core/dates';
import { all, type CreditCard, type Debt, type Jar } from '../core/model';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card, Check, Empty, Pick, Toggle } from '../ui/kit';
import { Bar, Cash, MoneyInput } from './moneyparts';
import { Conferir } from './Conferir';
import { GroupSheet } from './MoneySheet';
import { PageTitle } from './parts';

type Tab = 'now' | 'cards' | 'debts' | 'jars' | 'list';
const TABS: [Tab, string][] = [['now', 'Resumo'], ['cards', 'Cartões'], ['debts', 'Dívidas'], ['jars', 'Reservas'], ['list', 'Histórico']];
type Flow = 'spent' | 'toPay' | 'got' | 'toGet';
const FLOWS: [Flow, string][] = [['spent', 'Gastei'], ['toPay', 'Vou pagar'], ['got', 'Recebi'], ['toGet', 'Vou receber']];
const monthName = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} de ${m.slice(0, 4)}`;

export function Dinheiro() {
  const db = useDb();
  const [tab, setTab] = useState<Tab>('now');
  const [open, setOpen] = useState<{ kind: 'card' | 'debt' | 'jar'; id: string }>();
  return (
    <>
      <PageTitle icon="moeda" title="Dinheiro" />
      <Conferir />
      <QuickMoney />
      <Pick className="one-row" label="Ver" value={tab} options={TABS} onPick={(t) => setTab(t ?? 'now')} />
      {tab === 'now' && <Summary onCards={() => setTab('cards')} />}
      {tab === 'cards' && <Cards onEdit={(id) => setOpen({ kind: 'card', id })} />}
      {tab === 'debts' && <Debts onEdit={(id) => setOpen({ kind: 'debt', id })} />}
      {tab === 'jars' && <Jars onEdit={(id) => setOpen({ kind: 'jar', id })} />}
      {tab === 'list' && <History />}
      {open && db.has(open.id) && <GroupSheet key={open.id} {...open} onClose={() => setOpen(undefined)} />}
    </>
  );
}
/** Uma linha só: nome e valor. O resto é opcional. */
function QuickMoney() {
  const db = useDb();
  const store = useStore();
  const { today } = useNow();
  const [text, set] = useState('');
  const [flow, setFlow] = useState<Flow>('spent');
  const [cardId, setCard] = useState('');
  const cards = all(db, 'card');
  const p = M.parseMoney(text, today);
  const out = flow === 'spent' || flow === 'toPay';
  const card = flow === 'spent' ? cards.find((k) => k.id === cardId) : undefined;
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!p.cents) { store.say('Escreva também o valor, como "mercado 45,90".'); return; }
    const title = p.title || (out ? 'Gasto' : 'Entrada');
    const [m] = store.run((d, c) => [M.newMoney(c, { title, cents: p.cents!, flow: out ? 'out' : 'in', date: p.date, cardId: card?.id, times: card ? p.times : undefined, category: out ? M.guessCategory(d, title) : undefined, paid: flow === 'toPay' || flow === 'toGet' ? false : undefined })],
      `${title}: ${M.brl(p.cents!)}${card ? ` no ${card.name}` : ''}`);
    if (m) set('');
  };
  return (
    <Card>
      <form className="stack tight" onSubmit={save}>
        <Pick className="one-row" label="Tipo" value={flow} options={FLOWS} onPick={(f) => setFlow(f ?? 'spent')} />
        <div className="quick solo"><span aria-hidden="true">+</span><input aria-label="Nome e valor" placeholder={flow === 'spent' ? 'mercado 45,90' : flow === 'toPay' ? 'luz 120 dia 10/01' : 'salário 2.000'} enterKeyHint="done" autoComplete="off" value={text} onChange={(e) => set(e.target.value)} /><Button kind="main" type="submit" disabled={!text.trim()}>Pôr</Button></div>
        {flow === 'spent' && cards.length > 0 && (text.trim() || card) && <Pick label="Como pagou" value={cardId} options={[['', 'Na conta'], ...cards.map((k) => [k.id, k.name] as [string, string])]} onPick={(v) => setCard(v ?? '')} />}
        {text.trim() && p.cents !== undefined && <p className="fine">{p.title || (out ? 'Gasto' : 'Entrada')}, {M.brl(p.cents)}{p.date ? `, ${relativeDay(p.date, today)}` : ''}{p.times ? (card ? `, em ${p.times} vezes` : '. Para parcelar, escolha um cartão') : ''}</p>}
      </form>
    </Card>
  );
}
function Due({ children, title, note, cents, paid, label, onToggle, onOpen, extra }: { children?: ReactNode; title: string; note: string; cents: number; paid: boolean; label: string; onToggle: () => void; onOpen: () => void; extra?: ReactNode }) {
  return <li className={`row ${paid ? 'done' : ''}`}><Check on={paid} label={label} onClick={onToggle} /><button type="button" className="row-main" onClick={onOpen}><b>{title}</b><small>{note}</small></button>{extra}<Cash cents={cents} />{children}</li>;
}
function Summary({ onCards }: { onCards: () => void }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const { budgets } = useSettings();
  const { today } = useNow();
  const o = M.overview(db, today);
  // Sem nunca ter dito o saldo, um gasto deixaria o disponível negativo sem sentido.
  const unknown = !all(db, 'money').some((m) => m.adjust) && o.free <= 0;
  const day = dayMoney(db, today);
  const [fix, setFix] = useState(false);
  const [month, setMonth] = useState(today.slice(0, 7));
  const spent = M.spentIn(db, month, today);
  const total = spent.reduce((n, s) => n + s.cents, 0);
  const cats = M.byCategory(spent);
  const when = (d: Day) => (d < today ? `venceu ${relativeDay(d, today)}` : `vence ${relativeDay(d, today)}`);
  const pay = o.lines.filter((l) => l.money.flow === 'out');
  const get = o.lines.filter((l) => l.money.flow === 'in');
  const line = (l: M.Line) => <Due key={l.key} title={l.money.title} note={l.money.flow === 'in' ? `previsto para ${relativeDay(l.date, today)}` : when(l.date)} cents={l.cents} paid={false} label={`${l.money.flow === 'in' ? 'Recebi' : 'Paguei'} ${l.money.title}`} onToggle={() => store.run((d, c) => M.payLine(d, c, l), l.money.flow === 'in' ? 'Recebido' : 'Pago')} onOpen={() => ui.money(l.money.id)}
    extra={l.occ && l.date < today ? <Button kind="text" className="mini" aria-label={`Pular ${l.money.title} deste mês`} onClick={() => store.run((_, c) => M.skipLine(c, l), 'Pulado desta vez')}>pular</Button> : undefined} />;
  return (
    <div className="columns">
      <Card title="Disponível" icon="moeda" action={!unknown && <Button kind="text" onClick={() => setFix(!fix)}>acertar saldo</Button>}>
        {unknown || fix ? <div className="stack tight"><p>Quanto você tem na conta agora?</p><MoneyInput label="Saldo na conta agora" value={fix ? o.account : undefined} onSave={(v) => { if (v !== undefined) { store.run((d, c) => M.setAccount(d, c, v), 'Saldo acertado'); setFix(false); } }} />{fix && <p className="fine">Contando o que está nas reservas.</p>}</div>
          : <p className="number">{M.brl(o.free)}</p>}
        {!unknown && !fix && <p className="today-money">{day.cents > 0 ? <>Hoje dá para gastar <b>{M.brl(day.cents)}</b></> : day.spent > 0 ? 'O de hoje já foi usado. Amanhã a conta recomeça.' : 'O que tem até o fim do mês já está comprometido.'}{day.cents > 0 && <small>{day.days > 1 ? `o que deve sobrar, dividido por ${day.days} dias` : 'hoje é o último dia do mês'}{day.spent > 0 ? `, já sem os ${M.brl(day.spent)} de hoje` : ''}</small>}</p>}
        <dl className="facts"><div><dt>Guardado</dt><dd>{M.brl(o.reserved)}</dd></div><div><dt>A pagar até o fim do mês</dt><dd>{M.brl(o.toPay)}</dd></div><div><dt>A receber</dt><dd>{M.brl(o.toGet)}</dd></div><div className="sum"><dt>Deve sobrar</dt><dd>{M.brl(o.after)}</dd></div></dl>
      </Card>
      <Card title="Contas do mês" icon="agenda">
        {pay.length + o.bills.length + get.length > 0 ? <ul className="rows">
          {o.bills.map((b) => <Due key={b.key} title={`Fatura ${b.card.name}`} note={`${when(b.due)}${b.closed ? '' : ', ainda aberta'}`} cents={b.left} paid={false} label={`Paguei a fatura ${b.card.name}`} onToggle={() => store.run((d, c) => M.payBill(d, c, b), 'Fatura paga')} onOpen={onCards} />)}
          {pay.map(line)}{get.map(line)}
        </ul> : <p className="fine blank">Nada pendente até o fim do mês.</p>}
      </Card>
      <Card className="wide" title="Para onde foi" icon="busca" action={<MonthNav month={month} onPick={setMonth} max={today.slice(0, 7)} />}>
        {cats.length ? <ul className="rows">{cats.map(([name, cents]) => { const cap = budgets[name]; return (
          <li key={name} className="row"><div className="row-main"><b>{name}</b><Bar value={cents} total={cap || total} label={`${name}: ${M.brl(cents)}`} />{cap ? <small>{cents <= cap ? `restam ${M.brl(cap - cents)} de ${M.brl(cap)}` : `passou ${M.brl(cents - cap)} de ${M.brl(cap)}`}</small> : null}</div><Cash cents={cents} /></li>); })}
          <li className="row"><b className="grow">Total</b><Cash cents={total} /></li></ul> : <p className="fine blank">Nenhum gasto anotado em {monthName(month)}.</p>}
        <Budgets />
        <Subs />
      </Card>
    </div>
  );
}
const MonthNav = ({ month, onPick, max }: { month: string; onPick: (m: string) => void; max: string }) => <div className="month-nav"><Button kind="text" className="mini" aria-label="Mês anterior" onClick={() => onPick(M.shiftMonth(month, -1))}>‹</Button><span>{monthName(month)}</span><Button kind="text" className="mini" aria-label="Próximo mês" disabled={month >= max} onClick={() => onPick(M.shiftMonth(month, 1))}>›</Button></div>;
function Budgets() {
  const store = useStore();
  const s = useSettings();
  return <details className="plain-details"><summary>Limite por categoria</summary><p className="fine">Opcional. Deixe vazio o que não quiser limitar.</p><div className="rewards">{[...s.spend, 'Outros'].map((k) => <label key={k} className="field"><b>{k}</b><MoneyInput optional label={`Limite de ${k}`} value={s.budgets[k]} onSave={(v) => store.run((d, c) => { const next = { ...s.budgets }; if (v) next[k] = v; else delete next[k]; return A.saveSettings(d, c, { budgets: next }); })} /></label>)}</div></details>;
}
const OFTEN = { day: ['dia', 'dias'], week: ['semana', 'semanas'], month: ['mês', 'meses'], year: ['ano', 'anos'] } as const;
/** Tudo o que cobra sozinho, e quanto isso dá em um ano. */
function Subs() {
  const db = useDb();
  const ui = useUi();
  const { today } = useNow();
  const list = subscriptions(db, today);
  if (!list.length) return null;
  const year = list.reduce((n, s) => n + s.year, 0);
  const often = (s: (typeof list)[number]) => { const r = s.money.rule; if (!r) return 'parece cobrar todo mês'; const [one, many] = OFTEN[r.freq as keyof typeof OFTEN] ?? ['vez', 'vezes']; return r.every > 1 ? `a cada ${r.every} ${many}` : `${one === 'semana' ? 'toda' : 'todo'} ${one}`; };
  return <details className="plain-details"><summary>Assinaturas e contas fixas ({list.length})</summary><ul className="rows">{list.map((s) => <li key={s.money.id} className="row"><button type="button" className="row-main" onClick={() => ui.money(s.money.id)}><b>{s.money.title}</b><small>{often(s)} · {M.brl(s.year)} por ano</small></button><Cash cents={s.cents} /></li>)}
    <li className="row"><b className="grow">Em um ano</b><Cash cents={year} /></li></ul></details>;
}
/** Nome e valor em um formulário curto, usado por cartão, dívida e reserva. */
function Maker({ label, placeholder, cents, need, button, onMake, children }: { label: string; placeholder: string; cents?: string; need?: boolean; button: string; onMake: (name: string, cents?: number) => boolean | void; children?: ReactNode }) {
  const store = useStore();
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  return (
    <form className="maker" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; const v = value.trim() ? M.parseCents(value) : undefined; if ((value.trim() && v === undefined) || (need && !v)) { store.say('Escreva o valor, como 1.200 ou 45,90.'); return; } if (onMake(name.trim(), v) !== false) { setName(''); setValue(''); } }}>
      <input aria-label={label} placeholder={placeholder} value={name} onChange={(e) => setName(e.target.value)} />
      {cents && <input aria-label={cents} placeholder={cents} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />}
      {children}
      <Button kind="main" type="submit" disabled={!name.trim()}>{button}</Button>
    </form>
  );
}
function Cards({ onEdit }: { onEdit: (id: string) => void }) {
  const db = useDb();
  const store = useStore();
  const [close, setClose] = useState('');
  const [due, setDue] = useState('');
  const day = (t: string) => { const n = Math.round(Number(t)); return t && n >= 1 && n <= 31 ? n : undefined; };
  return (
    <>
      {all(db, 'card').map((k) => <OneCard key={k.id} card={k} onEdit={() => onEdit(k.id)} />)}
      <Bring />
      <Card title="Novo cartão">
        <Maker label="Nome do cartão" placeholder="Nome do cartão" button="Criar" onMake={(name) => {
          const a = day(close), b = day(due);
          if (!a || !b) { store.say('Diga o dia em que fecha e o dia em que vence.'); return false; }
          store.run((_, c) => [{ ...c.base(), kind: 'card', name, closeDay: a, dueDay: b } as CreditCard], 'Cartão criado'); setClose(''); setDue(''); return true;
        }}>
          <input aria-label="Dia em que fecha" placeholder="Fecha dia" type="number" min={1} max={31} value={close} onChange={(e) => setClose(e.target.value)} />
          <input aria-label="Dia em que vence" placeholder="Vence dia" type="number" min={1} max={31} value={due} onChange={(e) => setDue(e.target.value)} />
        </Maker>
        <p className="fine">Só o nome e os dias. Nunca anote aqui o número do cartão nem a senha.</p>
      </Card>
    </>
  );
}
/** Mostra o que entendeu das faturas antes de guardar qualquer coisa. */
function Bring() {
  const db = useDb();
  const store = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<S.Statement[]>([]);
  const [cardId, setCard] = useState('');
  const [skip, setSkip] = useState<string[]>([]);
  const cards = all(db, 'card');
  const target = (c: A.Ctx) => cards.find((k) => k.id === cardId) ?? S.newCard(c, files[0].due);
  const open = async (list: FileList | null) => {
    if (!list?.length) return;
    try {
      const read = await Promise.all([...list].map(async (f) => S.readStatement(f.name, await f.text())));
      const due = Number(read[0].due.slice(8));
      setFiles(read); setSkip([]); setCard((cards.find((k) => /nubank|roxo/i.test(k.name)) ?? cards.find((k) => k.dueDay === due))?.id ?? '');
    } catch (e) { store.say(e instanceof Error ? e.message : 'Não consegui abrir esse arquivo.'); }
    if (input.current) input.current.value = '';
  };
  const plan = files.length ? (() => { const c = A.makeCtx(); return S.planStatements(db, c, target(c), files); })() : undefined;
  const save = () => {
    const n = plan!.fresh;
    const change = store.run((d, c) => S.bringStatements(d, c, target(c), files, (b) => !skip.includes(b.month)), n ? `${n} ${n === 1 ? 'compra trazida' : 'compras trazidas'}` : 'Fatura atualizada');
    if (!change.length) store.say('Essas compras já estavam aqui.');
    setFiles([]);
  };
  return (
    <Card title="Trazer faturas do Nubank" icon="cartao">
      <input ref={input} type="file" accept=".csv,text/csv" multiple hidden onChange={(e) => open(e.target.files)} />
      {!plan ? <><p className="fine">Escolha um ou mais arquivos CSV. Parcelas da mesma compra viram uma só, e trazer de novo não repete nada.</p><Button onClick={() => input.current?.click()}>Escolher arquivos</Button></> : <div className="stack tight">
        {cards.length > 0 && <Pick label="Cartão" value={cardId} options={[...cards.map((k) => [k.id, k.name] as [string, string]), ['', 'Criar Nubank']]} onPick={(v) => setCard(v ?? '')} />}
        <ul className="rows">{plan.bills.map((b) => <li key={b.month} className="row"><div className="row-main"><b>Vence em {shortDay(b.due)}</b><small>{b.count} {b.count === 1 ? 'lançamento' : 'lançamentos'}</small></div><Cash cents={b.total} /></li>)}</ul>
        {plan.bills.filter((b) => S.settled(b) > 0).map((b) => <Toggle key={b.month} label={b.past ? `A fatura de ${shortDay(b.due)} já foi paga` : `Descontar ${M.brl(b.early)} já pagos da fatura de ${shortDay(b.due)}`} on={!skip.includes(b.month)} onChange={(on) => setSkip((s) => (on ? s.filter((m) => m !== b.month) : [...s, b.month]))} />)}
        <div className="actions"><Button kind="main" onClick={save}>{plan.fresh ? `Trazer ${plan.fresh} ${plan.fresh === 1 ? 'compra' : 'compras'}` : 'Atualizar'}</Button><Button kind="text" onClick={() => setFiles([])}>cancelar</Button></div>
      </div>}
    </Card>
  );
}
function OneCard({ card, onEdit }: { card: CreditCard; onEdit: () => void }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const { today } = useNow();
  const bills = M.billsOf(db, card, today);
  const now = M.invoiceMonth(card, today);
  const [month, setMonth] = useState<string>();
  const shown = month ?? bills.find((b) => b.closed && b.left > 0)?.month ?? now;
  const bill = bills.find((b) => b.month === shown);
  const used = M.cardUsed(db, card, today);
  return (
    <Card title={card.name} icon="cartao" action={<Button kind="text" onClick={onEdit}>editar</Button>}>
      <div className="bill-top"><MonthNav month={shown} onPick={setMonth} max={bills.at(-1)?.month ?? now} />{bill && <p className="number">{M.brl(bill.total)}</p>}
        {bill && <p className="fine">{bill.closed ? 'Fechada' : `Fecha em ${shortDay(M.closesOn(card, bill.month))}`}, vence em {shortDay(bill.due)}.{bill.paid > 0 && ` Pago: ${M.brl(bill.paid)}.`}</p>}</div>
      {bill && bill.charges.length > 0 ? <ul className="rows">{bill.charges.map((x) => <li key={`${x.money.id}${x.date}`} className="row"><button type="button" className="row-main" onClick={() => ui.money(x.money.id)}><b>{x.money.title}</b><small>{[relativeDay(x.date, today), x.of > 1 && `parcela ${x.n} de ${x.of}`, x.money.rule && 'todo mês'].filter(Boolean).join(' · ')}</small></button><Cash cents={x.cents} /></li>)}</ul> : <p className="fine blank">Nenhuma compra nessa fatura.</p>}
      {bill && bill.left > 0 && <Button kind="main" onClick={() => store.run((d, c) => M.payBill(d, c, bill), 'Fatura paga')}>Paguei {M.brl(bill.left)}</Button>}
      {bill && bill.total > 0 && bill.left === 0 && <p className="note">Fatura paga.</p>}
      {used > 0 && <p className="fine">Somando as próximas parcelas: {M.brl(used)}{card.limit ? ` de ${M.brl(card.limit)} de limite` : ''}.</p>}
    </Card>
  );
}
function Debts({ onEdit }: { onEdit: (id: string) => void }) {
  const db = useDb();
  const store = useStore();
  const list = all(db, 'debt');
  return (
    <>
      {!list.length && <Empty icon="moeda">Anote uma dívida para ver quanto falta. Um pagamento por vez já conta.</Empty>}
      <div className="columns">{list.map((d) => <OneDebt key={d.id} debt={d} onEdit={() => onEdit(d.id)} />)}</div>
      <Card title="Nova dívida"><Maker label="Nome da dívida" placeholder="Nome" cents="Quanto falta pagar" need button="Criar" onMake={(name, total) => { store.run((_, c) => [{ ...c.base(), kind: 'debt', name, total: total! } as Debt], 'Dívida anotada'); }} /></Card>
    </>
  );
}
function OneDebt({ debt, onEdit }: { debt: Debt; onEdit: () => void }) {
  const db = useDb();
  const store = useStore();
  const { today } = useNow();
  const [mode, setMode] = useState<'pay' | 'plan'>();
  const left = M.debtLeft(db, debt), paid = M.debtPaid(db, debt);
  const plan = all(db, 'money').find((m) => m.debtId === debt.id && m.rule && (!m.rule.until || m.rule.until >= today));
  return (
    <Card title={debt.name} action={<Button kind="text" onClick={onEdit}>editar</Button>}>
      <p className="number">{left ? M.brl(left) : 'Quitada'}</p><p className="fine">{left ? 'ainda faltam' : 'Você terminou de pagar.'}{paid > 0 && left > 0 ? `. Já pagou ${M.brl(paid)}` : ''}</p>
      <Bar value={paid} total={debt.total} label={`Pago ${M.brl(paid)} de ${M.brl(debt.total)}`} />
      {plan && left > 0 && <p className="fine">{M.brl(plan.cents)} por mês, no dia {Number(plan.date.slice(8))}.</p>}
      {left > 0 && <div className="actions top">
        <Button kind="main" onClick={() => setMode(mode === 'pay' ? undefined : 'pay')}>Paguei uma parte</Button>
        {!plan && <Button kind="text" onClick={() => setMode(mode === 'plan' ? undefined : 'plan')}>combinar por mês</Button>}
      </div>}
      {mode && <Amount key={mode} label={mode === 'pay' ? 'Quanto pagou' : 'Quanto por mês, a partir de hoje'} onDone={(v) => {
        store.run((d, c) => mode === 'pay' ? [M.newMoney(c, { title: debt.name, cents: Math.min(v, left), flow: 'out', debtId: debt.id, category: 'Dívidas' })] : M.planDebt(d, c, debt, v, today), mode === 'pay' ? 'Pagamento anotado' : 'Combinado. Aparece nas contas do mês'); setMode(undefined);
      }} />}
    </Card>
  );
}
function Amount({ label, onDone }: { label: string; onDone: (cents: number) => void }) {
  const [text, set] = useState('');
  const v = M.parseCents(text);
  return <form className="inline" onSubmit={(e) => { e.preventDefault(); if (v) onDone(v); }}><input autoFocus aria-label={label} placeholder={label} inputMode="decimal" value={text} onChange={(e) => set(e.target.value)} /><Button kind="main" type="submit" disabled={!v}>Pronto</Button></form>;
}
function Jars({ onEdit }: { onEdit: (id: string) => void }) {
  const db = useDb();
  const store = useStore();
  const list = all(db, 'jar');
  return (
    <>
      {!list.length && <Empty icon="moeda">Uma reserva separa o dinheiro do que está disponível, sem sair da sua conta.</Empty>}
      <div className="columns">{list.map((j) => <OneJar key={j.id} jar={j} onEdit={() => onEdit(j.id)} />)}</div>
      <Card title="Nova reserva"><Maker label="Nome da reserva" placeholder="Para quê?" cents="Quero juntar (opcional)" button="Criar" onMake={(name, goal) => { store.run((_, c) => [{ ...c.base(), kind: 'jar', name, goal } as Jar], 'Reserva criada'); }} />
        <p className="fine">Para juntar para um desejo, abra ele na wishlist. <Link className="btn text" to="/wishlist">abrir</Link></p></Card>
    </>
  );
}
export function JarBox({ jar }: { jar: Jar }) {
  const db = useDb();
  const store = useStore();
  const [mode, setMode] = useState<1 | -1>();
  const has = M.jarBalance(db, jar.id), goal = M.jarGoal(db, jar);
  return (
    <>
      <p className="number">{M.brl(has)}</p>
      {goal ? <><Bar value={has} total={goal} label={`Guardado ${M.brl(has)} de ${M.brl(goal)}`} /><p className="fine">{has >= goal ? 'Já dá!' : `Faltam ${M.brl(goal - has)} de ${M.brl(goal)}`}</p></> : <p className="fine">guardados</p>}
      <div className="actions top"><Button kind="main" onClick={() => setMode(mode === 1 ? undefined : 1)}>Guardar</Button>{has > 0 && <Button kind="text" onClick={() => setMode(mode === -1 ? undefined : -1)}>tirar</Button>}</div>
      {mode && <Amount key={mode} label={mode === 1 ? 'Quanto guardar' : 'Quanto tirar'} onDone={(v) => { store.run((d, c) => M.moveJar(d, c, jar.id, mode * v), mode === 1 ? 'Guardado' : 'Voltou para o disponível'); setMode(undefined); }} />}
    </>
  );
}
const OneJar = ({ jar, onEdit }: { jar: Jar; onEdit: () => void }) => <Card title={M.jarName(useDb(), jar)} action={<Button kind="text" onClick={onEdit}>editar</Button>}><JarBox jar={jar} /></Card>;

function History() {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const { today } = useNow();
  const [month, setMonth] = useState(today.slice(0, 7));
  const from = `${month}-01`;
  const lines = M.linesOf(db, from, M.monthEnd(from)).map((l) => ({ id: l.key, date: l.date, title: l.money.title, note: l.paid ? (l.money.flow === 'in' ? 'recebido' : 'pago') : 'pendente', cents: (l.money.flow === 'in' ? 1 : -1) * l.cents, open: () => ui.money(l.money.id), undo: l.paid && l.occ ? () => store.run((d, c) => M.unpayLine(d, c, l), 'Voltou a ficar pendente') : undefined }));
  const cards = all(db, 'card').flatMap((k) => M.chargesOf(db, k, M.monthEnd(from)).filter((x) => x.date.startsWith(month)).map((x) => ({ id: `${x.money.id}${x.date}`, date: x.date, title: x.money.title, note: `${k.name}${x.of > 1 ? `, ${x.n} de ${x.of}` : ''}`, cents: -x.cents, open: () => ui.money(x.money.id), undo: undefined })));
  const bills = all(db, 'invoice').filter((i) => i.paidOn.startsWith(month)).map((i) => ({ id: i.id, date: i.paidOn, title: `Fatura ${all(db, 'card').find((k) => k.id === i.cardId)?.name ?? ''}`, note: 'fatura paga', cents: -i.cents, open: undefined, undo: () => store.run((_, c) => A.remove(c, i), 'Pagamento da fatura desfeito') }));
  const list = [...lines, ...cards, ...bills].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <Card title="Histórico" icon="nota" action={<MonthNav month={month} onPick={setMonth} max="2099-12" />}>
      {list.length ? <ul className="rows">{list.map((l) => <li key={l.id} className="row">{l.open ? <button type="button" className="row-main" onClick={l.open}><b>{l.title}</b><small>{shortDay(l.date)} · {l.note}</small></button> : <div className="row-main"><b>{l.title}</b><small>{shortDay(l.date)} · {l.note}</small></div>}{l.undo && <Button kind="text" className="mini" onClick={l.undo}>desfazer</Button>}<Cash cents={l.cents} /></li>)}</ul> : <p className="fine blank">Nada anotado em {monthName(month)}.</p>}
      {bills.length > 0 && <p className="fine">Compras no cartão saem da conta só quando a fatura é paga.</p>}
    </Card>
  );
}
