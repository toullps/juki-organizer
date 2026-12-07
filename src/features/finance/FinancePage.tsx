import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertCircle, ArrowDownLeft, ArrowUpRight, Banknote, CreditCard as CardIcon, Eye, EyeOff, Handshake, LayoutDashboard, Pencil, Plus, Receipt, Ticket, Trash2, Users, Wallet, Check } from 'lucide-react';
import type { Bill, Receivable } from '@/types';
import { useApp } from '@/state/store';
import { deleteBill } from '@/state/actions';
import { Button, Card, CardHeader, Empty, IconButton, Input, Modal, MoneyInput, PageHeader, ProgressBar, Segmented, Tabs, Tag, confirmAction, Field } from '@/components/ui';
import { cardOverview, centsToInput, financeSummary, fmtMoney, monthlyHistory, openInvoices, parseMoney, openWithContact, calcSettlement } from '@/domain/finance';
import { fmtDate, fmtMonthShort, fmtMonthYear, relativeDayLabel, today } from '@/domain/dates';
import { BillForm, CardForm, PayDialog, PurchaseForm, ReceiveDialog } from './forms';
import { SettlementBuilder, SettlementHistory } from './Settlements';
import { cn } from '@/lib/cn';
import { uid } from '@/lib/id';

type Tab = 'geral' | 'contas' | 'receber' | 'pessoas' | 'acertos' | 'cartoes' | 'shows';

const BILL_STATUS: Record<Bill['status'], { label: string; tone: 'ok' | 'warn' | 'neutral' | 'info' | 'accent' }> = { pendente: { label: 'Pendente', tone: 'accent' }, paga: { label: 'Paga', tone: 'ok' }, cancelada: { label: 'Cancelada', tone: 'neutral' }, compensada: { label: 'Compensada em acerto', tone: 'info' } };
const REC_STATUS: Record<Receivable['status'], { label: string; tone: 'ok' | 'warn' | 'neutral' | 'info' | 'accent' }> = { pendente: { label: 'A receber', tone: 'accent' }, recebido: { label: 'Recebido', tone: 'ok' }, cancelado: { label: 'Cancelado', tone: 'neutral' }, compensado: { label: 'Compensado em acerto', tone: 'info' } };

export function BillsList({ bills, empty = 'Nenhuma conta.' }: { bills: Bill[]; empty?: string }) {
  const { data, update } = useApp();
  const [pay, setPay] = useState<Bill | null>(null);
  const [edit, setEdit] = useState<Bill | null>(null);
  const ref = today();
  if (!bills.length) return <p className="px-5 py-4 text-sm text-muted">{empty}</p>;
  return (
    <>
      <ul className="divide-y divide-line">
        {bills.map((b) => {
          const contact = data.contacts.find((c) => c.id === b.contactId);
          const ev = b.origin && data.events.find((e) => e.id === b.origin!.eventId);
          const overdue = b.status === 'pendente' && b.dueDate < ref;
          return (
            <li key={b.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{b.description}</span>
                  {ev && <Link to={`/shows/${ev.id}`}><Tag tone="info" icon={Ticket}>{ev.name}</Tag></Link>}
                  {b.demo && <Tag tone="info">exemplo</Tag>}
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  {b.status === 'pendente' ? <span className={cn(overdue && 'text-warn')}>{overdue ? 'Venceu' : 'Vence'} {relativeDayLabel(b.dueDate)}</span> : b.paidAt ? `Paga em ${fmtDate(b.paidAt)}` : `Vencimento ${fmtDate(b.dueDate)}`}
                  {contact && ` · ${contact.name}`} · {b.category}
                  {b.paidAmount && b.status === 'pendente' ? ` · já pago ${fmtMoney(b.paidAmount)}` : ''}
                </div>
              </div>
              <div className="text-right">
                <div className="font-semibold text-ink tabular-nums">{fmtMoney(b.amount)}</div>
                <Tag tone={overdue ? 'warn' : BILL_STATUS[b.status].tone}>{overdue ? 'Passou do vencimento' : BILL_STATUS[b.status].label}</Tag>
              </div>
              <div className="flex">
                {b.status === 'pendente' && <Button size="sm" variant="soft" icon={Check} onClick={() => setPay(b)}>Pagar</Button>}
                <IconButton size="sm" icon={Pencil} label="Editar" onClick={() => setEdit(b)} />
                <IconButton size="sm" icon={Trash2} label="Excluir" onClick={async () => { if (await confirmAction({ title: 'Excluir esta conta?', text: b.origin ? 'Ela está vinculada a um show: a despesa volta a ser apenas planejamento.' : undefined, confirmLabel: 'Excluir', danger: true })) update((d) => deleteBill(d, b.id), { undo: 'Conta excluída' }); }} />
              </div>
            </li>
          );
        })}
      </ul>
      {pay && <PayDialog bill={pay} onClose={() => setPay(null)} />}
      {edit && <BillForm kind="pagar" initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

export function ReceivablesList({ items, empty = 'Nenhum valor a receber.' }: { items: Receivable[]; empty?: string }) {
  const { data, update } = useApp();
  const [rec, setRec] = useState<Receivable | null>(null);
  const [edit, setEdit] = useState<Receivable | null>(null);
  if (!items.length) return <p className="px-5 py-4 text-sm text-muted">{empty}</p>;
  return (
    <>
      <ul className="divide-y divide-line">
        {items.map((r) => {
          const contact = data.contacts.find((c) => c.id === r.contactId);
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2"><span className="font-medium text-ink">{r.description}</span>{r.demo && <Tag tone="info">exemplo</Tag>}</div>
                <div className="mt-0.5 text-xs text-muted">{contact ? `${contact.name} · ` : ''}{r.status === 'recebido' && r.receivedAt ? `Recebido em ${fmtDate(r.receivedAt)}` : r.expectedDate ? `Previsto para ${fmtDate(r.expectedDate)}` : 'Sem data prevista'}{r.notes ? ` · ${r.notes}` : ''}</div>
              </div>
              <div className="text-right">
                <div className="font-semibold text-ok tabular-nums">{fmtMoney(r.amount)}</div>
                <Tag tone={REC_STATUS[r.status].tone}>{REC_STATUS[r.status].label}</Tag>
              </div>
              <div className="flex">
                {r.status === 'pendente' && <Button size="sm" variant="soft" icon={Check} onClick={() => setRec(r)}>Recebi</Button>}
                <IconButton size="sm" icon={Pencil} label="Editar" onClick={() => setEdit(r)} />
                <IconButton size="sm" icon={Trash2} label="Excluir" onClick={async () => { if (await confirmAction({ title: 'Excluir este valor?', confirmLabel: 'Excluir', danger: true })) update((d) => { d.receivables = d.receivables.filter((x) => x.id !== r.id); }, { undo: 'Lançamento excluído' }); }} />
              </div>
            </li>
          );
        })}
      </ul>
      {rec && <ReceiveDialog rec={rec} onClose={() => setRec(null)} />}
      {edit && <BillForm kind="receber" initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function BalanceDialog({ onClose }: { onClose: () => void }) {
  const { data, update } = useApp();
  const acc = data.accounts[0];
  const [name, setName] = useState(acc?.name ?? 'Conta principal');
  const [v, setV] = useState(centsToInput(acc?.balance ?? 0));
  return (
    <Modal open onClose={onClose} size="sm" title="Saldo em conta" description="Informe quanto dinheiro está disponível agora." footer={<Button variant="primary" onClick={() => { update((d) => { if (d.accounts[0]) Object.assign(d.accounts[0], { name, balance: parseMoney(v), updatedAt: new Date().toISOString() }); else d.accounts.push({ id: uid(), name, balance: parseMoney(v), updatedAt: new Date().toISOString() }); }, { toast: 'Saldo atualizado' }); onClose(); }}>Salvar</Button>}>
      <div className="flex flex-col gap-4">
        <Field label="Nome da conta"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Saldo atual"><MoneyInput value={v} onChange={setV} /></Field>
      </div>
    </Modal>
  );
}

export default function FinancePage() {
  const { tab: tabParam } = useParams();
  const tab = (tabParam as Tab) || 'geral';
  const navigate = useNavigate();
  const { data, update } = useApp();
  const ref = today();
  const [hide, setHide] = useState(false);
  const [form, setForm] = useState<'pagar' | 'receber' | null>(null);
  const [cardForm, setCardForm] = useState(false);
  const [purchase, setPurchase] = useState(false);
  const [balance, setBalance] = useState(false);
  const [billFilter, setBillFilter] = useState<'pendentes' | 'pagas' | 'todas'>('pendentes');
  const [recFilter, setRecFilter] = useState<'pendentes' | 'recebidos' | 'todos'>('pendentes');
  const [newContact, setNewContact] = useState('');
  const sum = useMemo(() => financeSummary(data, ref), [data, ref]);
  const history = useMemo(() => monthlyHistory(data, 6, ref).map((h) => ({ mes: fmtMonthShort(h.key), 'Contas pagas': h.pago / 100, 'Cartão': h.cartao / 100, 'Recebido': h.recebido / 100 })), [data, ref]);
  const invoices = useMemo(() => openInvoices(data, ref), [data, ref]);
  const money = (c: number) => (hide ? 'R$ •••••' : fmtMoney(c));
  const setTab = (t: Tab) => navigate(t === 'geral' ? '/financeiro' : `/financeiro/${t}`);

  const bills = data.bills.filter((b) => billFilter === 'todas' || (billFilter === 'pendentes' ? b.status === 'pendente' : b.status !== 'pendente')).sort((a, b) => (billFilter === 'pendentes' ? a.dueDate.localeCompare(b.dueDate) : b.dueDate.localeCompare(a.dueDate)));
  const recs = data.receivables.filter((r) => recFilter === 'todos' || (recFilter === 'pendentes' ? r.status === 'pendente' : r.status !== 'pendente')).sort((a, b) => (a.expectedDate ?? '9').localeCompare(b.expectedDate ?? '9'));
  const showsBills = data.bills.filter((b) => b.origin);
  const showsPurchases = data.purchases.filter((p) => p.origin);

  return (
    <div className="anim-in">
      <PageHeader title="Financeiro" icon={Wallet} subtitle="Dinheiro disponível separado de valores futuros."
        actions={<>
          <IconButton icon={hide ? Eye : EyeOff} label={hide ? 'Mostrar valores' : 'Ocultar valores'} onClick={() => setHide((h) => !h)} />
          <Button icon={ArrowDownLeft} onClick={() => setForm('receber')}>A receber</Button>
          <Button variant="primary" icon={Plus} onClick={() => setForm('pagar')}>Conta a pagar</Button>
        </>} />
      <Tabs value={tab} onChange={setTab} options={[
        { value: 'geral', label: 'Visão geral', icon: LayoutDashboard }, { value: 'contas', label: 'Contas a pagar', icon: Receipt }, { value: 'receber', label: 'A receber', icon: ArrowDownLeft },
        { value: 'pessoas', label: 'Pessoas', icon: Users }, { value: 'acertos', label: 'Acertos', icon: Handshake }, { value: 'cartoes', label: 'Cartões', icon: CardIcon }, { value: 'shows', label: 'Shows e viagens', icon: Ticket },
      ]} />
      <div className="mt-5">
        {tab === 'geral' && (
          <div className="flex flex-col gap-5">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <Card className="overflow-hidden">
                <div className="p-5 md:p-6">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-medium text-muted"><Banknote className="size-4 text-accent-600" />Saldo previsto</span>
                    <Tag tone="neutral">após contas e faturas em aberto</Tag>
                  </div>
                  <div className={cn('mt-2 text-4xl font-semibold tracking-tight md:text-5xl', sum.forecast < 0 ? 'text-danger' : 'text-ink')}>{money(sum.forecast)}</div>
                  <p className="mt-2 text-sm text-muted">Disponível + a receber − contas a pagar − faturas abertas.</p>
                </div>
                <div className="grid grid-cols-2 border-t border-line md:grid-cols-4">
                  {[
                    { label: 'Disponível em conta', v: sum.available, tone: 'text-ink', action: () => setBalance(true) },
                    { label: 'A receber (previsto)', v: sum.toReceive, tone: 'text-ok', action: () => setTab('receber') },
                    { label: 'Contas a pagar', v: sum.toPay, tone: 'text-danger', action: () => setTab('contas') },
                    { label: 'Faturas em aberto', v: sum.invoicesOpen, tone: 'text-warn', action: () => setTab('cartoes') },
                  ].map((x, i) => (
                    <button key={x.label} type="button" onClick={x.action} className={cn('p-4 text-left hover:bg-sunken', i % 2 === 1 && 'border-l border-line', i >= 2 && 'border-t border-line md:border-t-0', i === 2 && 'md:border-l')}>
                      <div className="text-xs text-muted">{x.label}</div>
                      <div className={cn('mt-1 text-lg font-semibold tabular-nums', x.tone)}>{money(x.v)}</div>
                    </button>
                  ))}
                </div>
                <p className="border-t border-line bg-surface-2 px-5 py-2.5 text-xs text-muted">Valores a receber não entram no saldo em conta até serem recebidos. Toque em “Disponível” para atualizar o saldo.</p>
              </Card>
              <Card>
                <CardHeader title="Próximas contas" action={<Button size="sm" variant="ghost" onClick={() => setTab('contas')}>Ver todas</Button>} />
                <ul className="px-5 pb-4">
                  {sum.overdueBills.slice(0, 3).map((b) => (
                    <li key={b.id} className="flex items-center justify-between gap-2 border-b border-line py-2.5 text-sm last:border-0"><span className="flex min-w-0 items-center gap-2"><AlertCircle className="size-4 shrink-0 text-warn" /><span className="truncate text-ink">{b.description}</span></span><span className="shrink-0 text-warn">{fmtDate(b.dueDate)} · {money(b.amount - (b.paidAmount ?? 0))}</span></li>
                  ))}
                  {sum.upcomingBills.slice(0, 5).map((b) => (
                    <li key={b.id} className="flex items-center justify-between gap-2 border-b border-line py-2.5 text-sm last:border-0"><span className="truncate text-ink">{b.description}</span><span className="shrink-0 text-muted">{relativeDayLabel(b.dueDate)} · <span className="text-ink">{money(b.amount - (b.paidAmount ?? 0))}</span></span></li>
                  ))}
                  {sum.upcomingBills.length + sum.overdueBills.length === 0 && <li className="py-2 text-sm text-muted">Nenhuma conta pendente.</li>}
                </ul>
              </Card>
            </div>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <Card>
                <CardHeader title="Histórico mensal" subtitle="Contas pagas, gastos no cartão (por fatura) e valores recebidos" />
                <div className="h-64 px-2 pb-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={history} barGap={4} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="var(--line)" />
                      <XAxis dataKey="mes" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} />
                      <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickFormatter={(v) => (hide ? '•••' : `R$${Math.round(v / 100) / 10}k`)} />
                      <Tooltip cursor={{ fill: 'var(--sunken)' }} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 13 }} formatter={(v) => (hide ? '•••' : fmtMoney(Math.round(Number(v) * 100)))} />
                      <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="Contas pagas" fill="#B96F91" radius={[6, 6, 0, 0]} maxBarSize={22} />
                      <Bar dataKey="Cartão" fill="#E9B8CC" radius={[6, 6, 0, 0]} maxBarSize={22} />
                      <Bar dataKey="Recebido" fill="#9CC5A1" radius={[6, 6, 0, 0]} maxBarSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
              <Card>
                <CardHeader title="Faturas próximas" action={<Button size="sm" variant="ghost" onClick={() => setTab('cartoes')}>Cartões</Button>} />
                <ul className="px-5 pb-4">
                  {invoices.length === 0 && <li className="py-2 text-sm text-muted">Nenhuma fatura em aberto.</li>}
                  {invoices.map((inv) => (
                    <li key={inv.card.id + inv.key}><Link to={`/financeiro/cartoes/${inv.card.id}`} className="flex items-center gap-3 border-b border-line py-2.5 text-sm last:border-0">
                      <span className="size-3 shrink-0 rounded-full" style={{ background: inv.card.color }} />
                      <span className="min-w-0 flex-1"><span className="block text-ink">{inv.card.name} · {fmtMonthYear(inv.key)}</span><span className="block text-xs text-muted">{inv.status === 'aberta' ? 'Aberta' : inv.status === 'parcial' ? 'Paga em parte' : 'Fechada'} · vence {fmtDate(inv.due)}</span></span>
                      <span className="font-medium text-ink tabular-nums">{money(inv.remaining)}</span>
                    </Link></li>
                  ))}
                </ul>
              </Card>
            </div>
          </div>
        )}

        {tab === 'contas' && (
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-2">
              <Segmented size="sm" value={billFilter} onChange={setBillFilter} options={[{ value: 'pendentes', label: 'Pendentes' }, { value: 'pagas', label: 'Pagas e compensadas' }, { value: 'todas', label: 'Todas' }]} />
              <Button size="sm" variant="primary" icon={Plus} onClick={() => setForm('pagar')}>Nova conta</Button>
            </div>
            <BillsList bills={bills} empty={billFilter === 'pendentes' ? 'Nenhuma conta pendente.' : 'Nada por aqui.'} />
          </Card>
        )}

        {tab === 'receber' && (
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-2">
              <Segmented size="sm" value={recFilter} onChange={setRecFilter} options={[{ value: 'pendentes', label: 'A receber' }, { value: 'recebidos', label: 'Recebidos e compensados' }, { value: 'todos', label: 'Todos' }]} />
              <Button size="sm" variant="primary" icon={Plus} onClick={() => setForm('receber')}>Novo valor</Button>
            </div>
            <ReceivablesList items={recs} />
          </Card>
        )}

        {tab === 'pessoas' && (
          <div className="flex flex-col gap-4">
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!newContact.trim()) return; update((d) => { d.contacts.push({ id: uid(), name: newContact.trim(), kind: 'pessoa' }); }, { toast: 'Contato cadastrado' }); setNewContact(''); }}>
              <Input value={newContact} onChange={(e) => setNewContact(e.target.value)} placeholder="Nova pessoa ou instituição" aria-label="Novo contato" />
              <Button type="submit" icon={Plus} disabled={!newContact.trim()}>Cadastrar</Button>
            </form>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {data.contacts.map((c) => {
                const o = openWithContact(data, c.id);
                const calc = calcSettlement(o.receivables, o.bills);
                return (
                  <Link key={c.id} to={`/financeiro/pessoas/${c.id}`} className="rounded-2xl border border-line bg-surface p-4 shadow-softsm transition-shadow hover:shadow-soft">
                    <div className="flex items-center gap-3">
                      <span className="grid size-10 place-items-center rounded-full bg-accent-50 font-semibold text-accent-ink">{c.name.slice(0, 1)}</span>
                      <div className="min-w-0 flex-1"><div className="truncate font-medium text-ink">{c.name}</div><div className="text-xs text-muted">{c.kind === 'pessoa' ? 'Pessoa' : 'Instituição'}</div></div>
                    </div>
                    <div className="mt-3 text-sm">
                      {calc.direction === 'quite' ? <span className="text-muted">{o.bills.length + o.receivables.length ? 'Valores se compensam' : 'Nada em aberto'}</span> : calc.direction === 'receber' ? <span className="text-ok">Te deve {money(calc.net)}</span> : <span className="text-danger">Você deve {money(-calc.net)}</span>}
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'acertos' && (
          <div className="flex flex-col gap-5">
            <SettlementBuilder />
            <SettlementHistory />
          </div>
        )}

        {tab === 'cartoes' && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap justify-end gap-2">
              <Button icon={Plus} onClick={() => setPurchase(true)} disabled={!data.cards.length}>Compra no cartão</Button>
              <Button variant="primary" icon={Plus} onClick={() => setCardForm(true)}>Novo cartão</Button>
            </div>
            {data.cards.length === 0 && <Card><Empty icon={CardIcon} title="Nenhum cartão cadastrado" /></Card>}
            <div className="grid gap-4 md:grid-cols-2">
              {data.cards.map((c) => {
                const ov = cardOverview(c, data.purchases, data.cardPayments, ref);
                return (
                  <Link key={c.id} to={`/financeiro/cartoes/${c.id}`} className="block overflow-hidden rounded-card border border-line bg-surface shadow-softsm transition-shadow hover:shadow-soft">
                    <div className="p-5 text-white" style={{ background: `linear-gradient(135deg, ${c.color}, color-mix(in oklab, ${c.color} 70%, #28232b))` }}>
                      <div className="flex items-center justify-between"><span className="font-semibold">{c.name}</span><CardIcon className="size-5 opacity-80" /></div>
                      <div className="mt-6 text-xs opacity-85">Fatura atual · {fmtMonthYear(ov.current.key)}</div>
                      <div className="text-2xl font-semibold">{money(ov.current.total)}</div>
                      <div className="mt-1 text-xs opacity-85">Fecha {fmtDate(ov.current.closing)} · vence {fmtDate(ov.current.due)}</div>
                    </div>
                    <div className="p-4">
                      <div className="mb-1.5 flex justify-between text-xs text-muted"><span>Limite usado {money(ov.usedLimit)}</span><span>Disponível {money(ov.availableLimit)}</span></div>
                      <ProgressBar value={c.limit ? ov.usedLimit / c.limit : 0} color={c.color} label="Limite usado" />
                      {ov.closed && ov.closed.remaining > 0 && <div className="mt-3 text-sm text-warn">Fatura fechada de {fmtMonthYear(ov.closed.key)}: {money(ov.closed.remaining)} a pagar até {fmtDate(ov.closed.due)}</div>}
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'shows' && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted">Despesas criadas em Shows & Viagens que viraram lançamentos financeiros. Os valores aparecem uma única vez: aqui e no orçamento do evento eles são o mesmo lançamento.</p>
            <Card><CardHeader title="Contas a pagar vinculadas" icon={Receipt} /><BillsList bills={showsBills} empty="Nenhuma conta vinculada a shows." /></Card>
            <Card>
              <CardHeader title="Compras no cartão vinculadas" icon={CardIcon} />
              <ul className="divide-y divide-line">
                {showsPurchases.length === 0 && <li className="px-5 py-4 text-sm text-muted">Nenhuma compra vinculada.</li>}
                {showsPurchases.map((p) => {
                  const ev = data.events.find((e) => e.id === p.origin!.eventId);
                  const card = data.cards.find((c) => c.id === p.cardId);
                  return (
                    <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                      <div className="min-w-0 flex-1"><div className="font-medium text-ink">{p.description}</div><div className="text-xs text-muted">{card?.name} · {fmtDate(p.date)} · {p.installments}x</div></div>
                      {ev && <Link to={`/shows/${ev.id}`}><Tag tone="info" icon={Ticket}>{ev.name}</Tag></Link>}
                      <span className="font-semibold text-ink tabular-nums">{money(p.amount)}</span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>
        )}
      </div>
      <p className="mt-8 flex items-center gap-1.5 text-xs text-faint"><ArrowUpRight className="size-3.5" />Os cálculos são feitos com centavos inteiros para evitar erros de arredondamento.</p>
      {form && <BillForm kind={form} onClose={() => setForm(null)} />}
      {cardForm && <CardForm onClose={() => setCardForm(false)} />}
      {purchase && <PurchaseForm onClose={() => setPurchase(false)} />}
      {balance && <BalanceDialog onClose={() => setBalance(false)} />}
    </div>
  );
}
