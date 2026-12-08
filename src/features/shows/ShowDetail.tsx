import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, BedDouble, Bell, CalendarPlus, CheckSquare, ClipboardList, ExternalLink, Gift, Heart, ImagePlus, LayoutDashboard, ListChecks, MapPin, Pencil, Plane, Plus, Route, Ticket, Trash2, Wallet, X, CalendarCheck } from 'lucide-react';
import type { ChecklistItem, EventExpense, ExpenseCategory, ExpenseFinanceMode, ExpenseStatus, ItineraryItem, Lodging, ShowEvent, Ticket as TicketT, TripLeg, TransportMode } from '@/types';
import { useApp } from '@/state/store';
import { useUI } from '@/state/ui';
import { addTask, deleteEvent, removeExpense, syncExpenseFinance } from '@/state/actions';
import { Button, Card, CardHeader, CheckCircle, Empty, Field, IconButton, Input, Modal, MoneyInput, ProgressBar, Select, StatCard, Switch, Tabs, Tag, Textarea, confirmAction, Notice } from '@/components/ui';
import { Attachments, FileRow, UploadButton } from '@/components/files/Attachments';
import { EXPENSE_CATEGORY_LABEL, EXPENSE_STATUS_LABEL, LODGING_FREE, LODGING_STATUS_LABEL, TICKET_STATUS_LABEL, TRANSPORT_LABEL, checklistProgress, eventBudget, eventUpcomingPayments, planningStatus } from '@/domain/events';
import { addDays, countdownLabel, diffDays, fmtDate, fmtDateTime, fmtLongDate, relativeDayLabel, today } from '@/domain/dates';
import { centsToInput, fmtMoney, parseMoney } from '@/domain/finance';
import { usePoster } from './ShowsPage';
import { uid } from '@/lib/id';
import { cn } from '@/lib/cn';
import { ContactPicker } from '@/features/finance/forms';
import { ensureContact } from '@/state/actions';

type Tab = 'resumo' | 'ingresso' | 'viagem' | 'hospedagem' | 'gastos' | 'checklist' | 'itinerario' | 'historico';
const EVENT_COLORS = ['#D98EAE', '#B96F91', '#E9B8CC', '#8FA8D9', '#9CC5A1', '#E3B36F', '#B49BD9'];

function useEventUpdate(id: string) {
  const { update } = useApp();
  return (fn: (ev: ShowEvent, d: Parameters<Parameters<typeof update>[0]>[0]) => void, opts?: Parameters<typeof update>[1]) =>
    update((d) => { const ev = d.events.find((e) => e.id === id); if (ev) fn(ev, d); }, opts);
}

// ---------------- Informações do evento ----------------
function InfoForm({ ev, onClose }: { ev: ShowEvent; onClose: () => void }) {
  const upd = useEventUpdate(ev.id);
  const [x, setX] = useState<ShowEvent>(ev);
  const set = (p: Partial<ShowEvent>) => setX((y) => ({ ...y, ...p }));
  return (
    <Modal open onClose={onClose} size="lg" title="Informações do evento" footer={<Button variant="primary" disabled={!x.name.trim() || !x.date} onClick={() => { upd((e) => Object.assign(e, { name: x.name.trim(), date: x.date, artist: x.artist, city: x.city, venue: x.venue, address: x.address, gatesTime: x.gatesTime, showTime: x.showTime, link: x.link, notes: x.notes, color: x.color, hasTrip: x.hasTrip }), { toast: 'Evento atualizado' }); onClose(); }}>Salvar</Button>}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Nome do evento" className="md:col-span-2"><Input value={x.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Data do evento"><Input type="date" value={x.date} onChange={(e) => set({ date: e.target.value })} /></Field>
        <Field label="Artista ou atração" optional><Input value={x.artist ?? ''} onChange={(e) => set({ artist: e.target.value || undefined })} /></Field>
        <Field label="Cidade" optional><Input value={x.city ?? ''} onChange={(e) => set({ city: e.target.value || undefined })} /></Field>
        <Field label="Local" optional><Input value={x.venue ?? ''} onChange={(e) => set({ venue: e.target.value || undefined })} /></Field>
        <Field label="Endereço" optional className="md:col-span-2"><Input value={x.address ?? ''} onChange={(e) => set({ address: e.target.value || undefined })} /></Field>
        <Field label="Abertura dos portões" optional><Input type="time" value={x.gatesTime ?? ''} onChange={(e) => set({ gatesTime: e.target.value || undefined })} /></Field>
        <Field label="Horário do show" optional><Input type="time" value={x.showTime ?? ''} onChange={(e) => set({ showTime: e.target.value || undefined })} /></Field>
        <Field label="Link oficial" optional className="md:col-span-2"><Input value={x.link ?? ''} onChange={(e) => set({ link: e.target.value || undefined })} placeholder="https://" /></Field>
        <Field label="Observações" optional className="md:col-span-2"><Textarea value={x.notes ?? ''} onChange={(e) => set({ notes: e.target.value || undefined })} /></Field>
        <Field label="Cor do cartão" className="md:col-span-2"><div className="flex gap-2">{EVENT_COLORS.map((c) => <button key={c} type="button" aria-label={`Cor ${c}`} aria-pressed={x.color === c} onClick={() => set({ color: c })} className={cn('size-9 rounded-full border-4', x.color === c ? 'border-ink/30' : 'border-transparent')} style={{ background: c }} />)}</div></Field>
        <div className="md:col-span-2"><Switch checked={x.hasTrip} onChange={(v) => set({ hasTrip: v })} label="Este evento tem viagem" /></div>
      </div>
    </Modal>
  );
}

// ---------------- Despesas ----------------
function ExpenseForm({ ev, initial, preset, onClose }: { ev: ShowEvent; initial?: EventExpense; preset?: Partial<EventExpense>; onClose: () => void }) {
  const { data, update } = useApp();
  const [e, setE] = useState<EventExpense>(initial ?? { id: uid(), category: 'outros', description: '', estimated: 0, status: 'planejado', financeMode: 'planejamento', ...preset });
  const [est, setEst] = useState(centsToInput(initial?.estimated ?? preset?.estimated));
  const [act, setAct] = useState(centsToInput(initial?.actual));
  const [due, setDue] = useState(initial?.plannedPayDate ?? '');
  const [buyDate, setBuyDate] = useState(today());
  const [contact, setContact] = useState<{ id?: string; newName?: string }>({});
  const linked = !!(initial?.linkedBillId || initial?.linkedPurchaseId);
  const set = (p: Partial<EventExpense>) => setE((x) => ({ ...x, ...p }));
  const valid = e.description.trim() && (e.financeMode !== 'cartao' || data.cards.length) && (e.financeMode !== 'conta' || due || e.plannedPayDate);
  const save = () => {
    update((d) => {
      const evd = d.events.find((x) => x.id === ev.id);
      if (!evd) return;
      const exp: EventExpense = { ...e, description: e.description.trim(), estimated: parseMoney(est), actual: act ? parseMoney(act) : undefined, plannedPayDate: due || undefined };
      const i = evd.expenses.findIndex((x) => x.id === exp.id);
      if (i >= 0) evd.expenses[i] = exp; else evd.expenses.push(exp);
      const cid = ensureContact(d, contact.newName, contact.id);
      syncExpenseFinance(d, evd, i >= 0 ? evd.expenses[i] : evd.expenses[evd.expenses.length - 1], { dueDate: due || undefined, purchaseDate: buyDate, cardId: exp.cardId, installments: exp.installments, contactId: cid });
    }, { toast: e.financeMode === 'planejamento' ? 'Despesa planejada salva' : e.financeMode === 'conta' ? 'Despesa salva e conta a pagar criada no Financeiro' : e.financeMode === 'cartao' ? 'Despesa salva e compra lançada no cartão' : 'Despesa paga registrada' });
    onClose();
  };
  const MODES: { v: ExpenseFinanceMode; label: string; hint: string }[] = [
    { v: 'planejamento', label: 'Só planejamento', hint: 'Não cria lançamento no Financeiro.' },
    { v: 'conta', label: 'Conta a pagar', hint: 'Cria uma conta com vencimento no Financeiro.' },
    { v: 'cartao', label: 'Compra no cartão', hint: 'Entra nas faturas do cartão (pode parcelar).' },
    { v: 'pago', label: 'Já paga', hint: 'Registra como gasto realizado.' },
  ];
  return (
    <Modal open onClose={onClose} size="lg" title={initial ? 'Editar despesa' : 'Nova despesa'} footer={<Button variant="primary" disabled={!valid} onClick={save}>Salvar</Button>}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Descrição"><Input value={e.description} onChange={(x) => set({ description: x.target.value })} /></Field>
          <Field label="Categoria"><Select value={e.category} onChange={(x) => set({ category: x.target.value as ExpenseCategory })}>{Object.entries(EXPENSE_CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Valor estimado"><MoneyInput value={est} onChange={setEst} /></Field>
          <Field label="Valor real" optional hint="Se diferente do estimado."><MoneyInput value={act} onChange={setAct} /></Field>
        </div>
        <Field group label="Como entra no Financeiro?">
          <div className="grid gap-2 sm:grid-cols-2">
            {MODES.map((m) => (
              <button key={m.v} type="button" aria-pressed={e.financeMode === m.v} onClick={() => set({ financeMode: m.v })} className={cn('rounded-2xl border px-4 py-3 text-left', e.financeMode === m.v ? 'border-accent-400 bg-accent-50' : 'border-line hover:bg-sunken')}>
                <div className="text-sm font-medium text-ink">{m.label}</div>
                <div className="text-xs text-muted">{m.hint}</div>
              </button>
            ))}
          </div>
        </Field>
        {linked && <Notice tone="info">Esta despesa já está vinculada a um lançamento do Financeiro. Ao salvar, o mesmo lançamento é atualizado (sem duplicar valores).</Notice>}
        {e.financeMode === 'planejamento' && (
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Status"><Select value={e.status} onChange={(x) => set({ status: x.target.value as ExpenseStatus })}>{Object.entries(EXPENSE_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label="Data prevista de pagamento" optional><Input type="date" value={due} onChange={(x) => setDue(x.target.value)} /></Field>
          </div>
        )}
        {e.financeMode === 'conta' && (
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Vencimento"><Input type="date" value={due} onChange={(x) => setDue(x.target.value)} /></Field>
            {!initial?.linkedBillId && <Field label="Pagar para" optional><ContactPicker value={contact} onChange={setContact} /></Field>}
          </div>
        )}
        {e.financeMode === 'cartao' && (data.cards.length === 0 ? <Notice tone="warn">Cadastre um cartão no Financeiro primeiro.</Notice> : (
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Cartão"><Select value={e.cardId ?? data.cards[0].id} onChange={(x) => set({ cardId: x.target.value })}>{data.cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
            <Field label="Parcelas"><Input type="number" min={1} max={24} value={e.installments ?? 1} onChange={(x) => set({ installments: Math.max(1, Number(x.target.value) || 1) })} /></Field>
            {!initial?.linkedPurchaseId && <Field label="Data da compra"><Input type="date" value={buyDate} onChange={(x) => setBuyDate(x.target.value)} /></Field>}
          </div>
        ))}
        {e.financeMode === 'pago' && (
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Data do pagamento"><Input type="date" value={e.paidDate ?? today()} onChange={(x) => set({ paidDate: x.target.value })} /></Field>
            <Field label="Forma de pagamento" optional><Input value={e.paymentMethod ?? ''} onChange={(x) => set({ paymentMethod: x.target.value || undefined })} placeholder="Pix, dinheiro…" /></Field>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ---------------- Trechos ----------------
function LegForm({ ev, initial, onClose }: { ev: ShowEvent; initial?: TripLeg; onClose: () => void }) {
  const upd = useEventUpdate(ev.id);
  const [l, setL] = useState<TripLeg>(initial ?? { id: uid(), mode: 'onibus', from: ev.trip.origin ?? '', to: ev.trip.destination ?? ev.city ?? '', fileIds: [] });
  const set = (p: Partial<TripLeg>) => setL((x) => ({ ...x, ...p }));
  return (
    <Modal open onClose={onClose} size="lg" title={initial ? 'Editar trecho' : 'Novo trecho'} footer={<Button variant="primary" disabled={!l.from || !l.to} onClick={() => { upd((e) => { const i = e.trip.legs.findIndex((x) => x.id === l.id); if (i >= 0) e.trip.legs[i] = l; else e.trip.legs.push(l); }, { toast: 'Trecho salvo' }); onClose(); }}>Salvar</Button>}>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Meio de transporte"><Select value={l.mode} onChange={(e) => set({ mode: e.target.value as TransportMode })}>{Object.entries(TRANSPORT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Companhia ou empresa" optional><Input value={l.company ?? ''} onChange={(e) => set({ company: e.target.value || undefined })} /></Field>
        <Field label="De"><Input value={l.from} onChange={(e) => set({ from: e.target.value })} /></Field>
        <Field label="Para"><Input value={l.to} onChange={(e) => set({ to: e.target.value })} /></Field>
        <Field label="Saída" optional><Input type="datetime-local" value={l.departAt ?? ''} onChange={(e) => set({ departAt: e.target.value || undefined })} /></Field>
        <Field label="Chegada" optional><Input type="datetime-local" value={l.arriveAt ?? ''} onChange={(e) => set({ arriveAt: e.target.value || undefined })} /></Field>
        <Field label="Local de embarque" optional><Input value={l.boarding ?? ''} onChange={(e) => set({ boarding: e.target.value || undefined })} /></Field>
        <Field label="Local de desembarque" optional><Input value={l.landing ?? ''} onChange={(e) => set({ landing: e.target.value || undefined })} /></Field>
        <Field label="Código da reserva" optional><Input value={l.bookingCode ?? ''} onChange={(e) => set({ bookingCode: e.target.value || undefined })} /></Field>
        <Field label="Link da compra" optional><Input value={l.link ?? ''} onChange={(e) => set({ link: e.target.value || undefined })} /></Field>
        <div className="md:col-span-2"><Attachments title="Passagens" ids={l.fileIds} owner={{ kind: 'trip', id: ev.id }} onChange={(ids) => set({ fileIds: ids })} /></div>
      </div>
    </Modal>
  );
}

function ItineraryForm({ ev, initial, onClose }: { ev: ShowEvent; initial?: ItineraryItem; onClose: () => void }) {
  const upd = useEventUpdate(ev.id);
  const [it, setIt] = useState<ItineraryItem>(initial ?? { id: uid(), date: ev.date, title: '' });
  const set = (p: Partial<ItineraryItem>) => setIt((x) => ({ ...x, ...p }));
  return (
    <Modal open onClose={onClose} title={initial ? 'Editar item do roteiro' : 'Novo item do roteiro'} footer={<Button variant="primary" disabled={!it.title.trim() || !it.date} onClick={() => { upd((e) => { const i = e.itinerary.findIndex((x) => x.id === it.id); if (i >= 0) e.itinerary[i] = it; else e.itinerary.push(it); }, { toast: 'Roteiro atualizado' }); onClose(); }}>Salvar</Button>}>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="O quê" className="md:col-span-2"><Input value={it.title} onChange={(e) => set({ title: e.target.value })} placeholder="Ex.: Check-in, Almoço, Passeio" /></Field>
        <Field label="Data"><Input type="date" value={it.date} onChange={(e) => set({ date: e.target.value })} /></Field>
        <Field label="Horário" optional><Input type="time" value={it.time ?? ''} onChange={(e) => set({ time: e.target.value || undefined })} /></Field>
        <Field label="Endereço" optional className="md:col-span-2"><Input value={it.address ?? ''} onChange={(e) => set({ address: e.target.value || undefined })} /></Field>
        <Field label="Link" optional className="md:col-span-2"><Input value={it.link ?? ''} onChange={(e) => set({ link: e.target.value || undefined })} /></Field>
        <Field label="Observações" optional className="md:col-span-2"><Textarea value={it.notes ?? ''} onChange={(e) => set({ notes: e.target.value || undefined })} className="min-h-16" /></Field>
        <div className="md:col-span-2"><Switch checked={!!it.inCalendar} onChange={(v) => set({ inCalendar: v })} label="Mostrar no calendário geral" /></div>
      </div>
    </Modal>
  );
}

const TABS: { value: Tab; label: string; icon: typeof Ticket; trip?: boolean }[] = [
  { value: 'resumo', label: 'Resumo', icon: LayoutDashboard },
  { value: 'ingresso', label: 'Ingresso', icon: Ticket },
  { value: 'viagem', label: 'Viagem', icon: Plane, trip: true },
  { value: 'hospedagem', label: 'Hospedagem', icon: BedDouble, trip: true },
  { value: 'gastos', label: 'Gastos', icon: Wallet },
  { value: 'checklist', label: 'Checklist', icon: ListChecks },
  { value: 'itinerario', label: 'Itinerário', icon: Route },
  { value: 'historico', label: 'Lembranças', icon: Heart },
];

export default function ShowDetail() {
  const { id } = useParams();
  const { data } = useApp();
  const ev = data.events.find((e) => e.id === id);
  if (!ev) return <Empty title="Evento não encontrado" action={<Link to="/shows" className="text-accent-ink underline">Voltar</Link>} />;
  return <ShowDetailInner ev={ev} />;
}

function ShowDetailInner({ ev }: { ev: ShowEvent }) {
  const { data, update } = useApp();
  const { openTask } = useUI();
  const navigate = useNavigate();
  const upd = useEventUpdate(ev.id);
  const [tab, setTab] = useState<Tab>('resumo');
  const [info, setInfo] = useState(false);
  const [expense, setExpense] = useState<{ e?: EventExpense; preset?: Partial<EventExpense> } | null>(null);
  const [leg, setLeg] = useState<TripLeg | 'novo' | null>(null);
  const [itin, setItin] = useState<ItineraryItem | 'novo' | null>(null);
  const [newItem, setNewItem] = useState('');
  const [newGroup, setNewGroup] = useState('');
  const poster = usePoster(ev.posterFileId);
  const ref = today();
  const budget = eventBudget(ev, data, ref);
  const payments = eventUpcomingPayments(ev, data, ref);
  const prog = checklistProgress(ev.checklist);
  const ps = planningStatus(ev);
  const days = diffDays(ev.date, ref);
  const groups = [...new Set(ev.checklist.map((c) => c.group))];
  const setTicket = (p: Partial<TicketT>) => upd((e) => Object.assign(e.ticket, p));
  const setLodging = (p: Partial<Lodging>) => upd((e) => Object.assign(e.lodging, p));
  const itinDays = [...new Set(ev.itinerary.map((i) => i.date))].sort();
  const legs = [...ev.trip.legs].sort((a, b) => (a.departAt ?? '').localeCompare(b.departAt ?? ''));
  const ticketFiles = ev.ticket.fileIds.map((fid) => data.files.find((f) => f.id === fid)).filter(Boolean);
  const lodgingExpense = ev.expenses.find((x) => x.category === 'hospedagem' && x.status !== 'cancelado');

  const moveItem = (item: ChecklistItem, dir: -1 | 1) => upd((e) => {
    const same = e.checklist.filter((c) => c.group === item.group);
    const idx = same.findIndex((c) => c.id === item.id);
    const swap = same[idx + dir];
    if (!swap) return;
    const a = e.checklist.findIndex((c) => c.id === item.id), b = e.checklist.findIndex((c) => c.id === swap.id);
    [e.checklist[a], e.checklist[b]] = [e.checklist[b], e.checklist[a]];
  });

  return (
    <div className="anim-in">
      <Link to="/shows" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" />Shows & Viagens</Link>
      <div className="relative mb-5 overflow-hidden rounded-card" style={{ background: `linear-gradient(135deg, ${ev.color ?? '#D98EAE'}, color-mix(in oklab, ${ev.color ?? '#D98EAE'} 50%, #28232b))` }}>
        {poster && <img src={poster} alt="" className="absolute inset-0 size-full object-cover" />}
        <div className="relative flex flex-wrap items-end justify-between gap-4 bg-gradient-to-t from-black/55 via-black/20 to-transparent p-5 pt-16 text-white md:p-7 md:pt-20">
          <div className="min-w-0">
            <div className="text-sm opacity-90">{fmtLongDate(ev.date)}{ev.showTime ? ` · show às ${ev.showTime}` : ''}</div>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{ev.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sm opacity-90">{ev.artist && <span>{ev.artist}</span>}{(ev.venue || ev.city) && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{[ev.venue, ev.city].filter(Boolean).join(', ')}</span>}</div>
          </div>
          <div className="flex flex-col items-end gap-2">
            {ev.status === 'ativo' && <span className="rounded-full bg-white/90 px-3 py-1.5 text-sm font-semibold text-[#8f4a6b]">{countdownLabel(ev.date, ref)}</span>}
            <div className="flex gap-1.5">
              <UploadButton owner={{ kind: 'event', id: ev.id }} accept="image/*" multiple={false} label="Pôster" onAdded={([f]) => update((d) => { d.files.push(f); const e = d.events.find((x) => x.id === ev.id); if (e) e.posterFileId = f.id; }, { toast: 'Imagem adicionada' })} />
              <Button size="sm" icon={Pencil} onClick={() => setInfo(true)}>Editar</Button>
            </div>
          </div>
        </div>
      </div>
      {ev.demo && <div className="-mt-2 mb-3"><Tag tone="info">exemplo fictício</Tag></div>}

      <Tabs value={tab} onChange={setTab} options={TABS.filter((t) => !t.trip || ev.hasTrip)} />
      <div className="mt-5">
        {tab === 'resumo' && (
          <div className="flex flex-col gap-5">
            {days >= 0 && days <= 1 && ticketFiles.length > 0 && (
              <Notice tone="accent" icon={Ticket}><div className="font-medium">{days === 0 ? 'É hoje!' : 'É amanhã!'} Seu ingresso está aqui:</div><div className="mt-2 flex flex-col gap-2">{ticketFiles.map((f) => <FileRow key={f!.id} meta={f!} />)}</div></Notice>
            )}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label="Contagem regressiva" value={ev.status === 'ativo' ? countdownLabel(ev.date, ref) : ev.status === 'concluido' ? 'Concluído' : 'Cancelado'} icon={CalendarCheck} />
              <StatCard label="Ingresso" value={TICKET_STATUS_LABEL[ev.ticket.status]} icon={Ticket} tone={ev.ticket.status === 'comprado' ? 'ok' : 'warn'} onClick={() => setTab('ingresso')} />
              <StatCard label="Preparação" value={`${prog.done}/${prog.total}`} hint={ps.label} icon={ClipboardList} onClick={() => setTab('checklist')} />
              <StatCard label="Orçamento" value={fmtMoney(budget.planned)} hint={`Gasto real ${fmtMoney(budget.spent)}`} icon={Wallet} tone="info" onClick={() => setTab('gastos')} />
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
              <Card>
                <CardHeader title="Próximos pagamentos vinculados" icon={Wallet} />
                <ul className="px-5 pb-4">
                  {payments.filter((p) => p.date >= addDays(ref, -30)).length === 0 && <li className="text-sm text-muted">Nenhum pagamento pendente.</li>}
                  {payments.slice(0, 6).map((p, i) => <li key={i} className="flex items-center justify-between gap-2 border-b border-line py-2.5 text-sm last:border-0"><span className="min-w-0"><span className="block truncate text-ink">{p.description}</span><span className="text-xs text-muted">{p.source === 'cartao' ? 'Fatura do cartão' : p.source === 'conta' ? 'Conta a pagar' : 'Planejado'} · vence {fmtDate(p.date)}</span></span><span className="shrink-0 font-medium text-ink tabular-nums">{fmtMoney(p.amount)}</span></li>)}
                </ul>
              </Card>
              <Card>
                <CardHeader title="Próximas tarefas de preparação" icon={CheckSquare} action={<Button size="sm" variant="ghost" onClick={() => setTab('checklist')}>Checklist</Button>} />
                <div className="px-5 pb-2"><ProgressBar value={prog.ratio} label="Progresso do checklist" /></div>
                <ul className="px-3 pb-3">
                  {ev.checklist.filter((c) => !c.done).slice(0, 5).map((c) => (
                    <li key={c.id} className="flex items-center gap-3 rounded-xl px-2 py-2"><CheckCircle size="sm" checked={false} onChange={() => upd((e) => { const x = e.checklist.find((y) => y.id === c.id); if (x) x.done = true; })} label={`Concluir ${c.text}`} /><span className="flex-1 text-sm text-ink">{c.text}</span>{c.date && <span className="text-xs text-muted">{relativeDayLabel(c.date)}</span>}</li>
                  ))}
                  {prog.total > 0 && prog.done === prog.total && <li className="px-2 py-2 text-sm text-ok">Tudo pronto!</li>}
                </ul>
              </Card>
            </div>
            <Card>
              <CardHeader title="Lembretes de preparação" icon={Bell} subtitle="Avisos progressivos para não deixar tudo para a última hora. Todos opcionais." />
              <ul className="px-5 pb-4">
                {ev.prepReminders.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 border-b border-line py-2 last:border-0">
                    <Input type="number" min={0} value={r.daysBefore} onChange={(e) => upd((x) => { const y = x.prepReminders.find((z) => z.id === r.id); if (y) y.daysBefore = Math.max(0, Number(e.target.value) || 0); })} className="h-9 w-20" aria-label="Dias antes" />
                    <span className="text-sm text-muted">dias antes:</span>
                    <Input value={r.text} onChange={(e) => upd((x) => { const y = x.prepReminders.find((z) => z.id === r.id); if (y) y.text = e.target.value; })} className="h-9 min-w-40 flex-1" aria-label="Lembrete" />
                    <span className="text-xs text-muted">{fmtDate(addDays(ev.date, -r.daysBefore))}</span>
                    <Switch checked={r.enabled} onChange={(v) => upd((x) => { const y = x.prepReminders.find((z) => z.id === r.id); if (y) y.enabled = v; })} label="" />
                    <IconButton size="sm" icon={X} label="Remover lembrete" onClick={() => upd((x) => { x.prepReminders = x.prepReminders.filter((z) => z.id !== r.id); })} />
                  </li>
                ))}
              </ul>
              <div className="px-5 pb-5"><Button size="sm" variant="soft" icon={Plus} onClick={() => upd((x) => { x.prepReminders.push({ id: uid(), daysBefore: 3, text: 'Novo lembrete', enabled: true }); })}>Adicionar lembrete</Button></div>
            </Card>
            {(ev.address || ev.gatesTime || ev.link || ev.notes) && (
              <Card className="p-5">
                <dl className="grid gap-3 text-sm md:grid-cols-2">
                  {ev.address && <div><dt className="text-xs text-muted">Endereço</dt><dd className="text-ink">{ev.address}</dd></div>}
                  {ev.gatesTime && <div><dt className="text-xs text-muted">Abertura dos portões</dt><dd className="text-ink">{ev.gatesTime}</dd></div>}
                  {ev.link && <div><dt className="text-xs text-muted">Link oficial</dt><dd><a className="inline-flex items-center gap-1 text-accent-ink underline" href={ev.link} target="_blank" rel="noopener noreferrer">Abrir <ExternalLink className="size-3.5" /></a></dd></div>}
                  {ev.notes && <div className="md:col-span-2"><dt className="text-xs text-muted">Observações</dt><dd className="text-ink">{ev.notes}</dd></div>}
                </dl>
              </Card>
            )}
          </div>
        )}

        {tab === 'ingresso' && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <Card className="p-5">
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Status do ingresso" className="md:col-span-2"><Select value={ev.ticket.status} onChange={(e) => setTicket({ status: e.target.value as TicketT['status'] })}>{Object.entries(TICKET_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
                <Field label="Tipo" optional><Input defaultValue={ev.ticket.type} onBlur={(e) => setTicket({ type: e.target.value || undefined })} placeholder="Inteira, meia…" /></Field>
                <Field label="Setor" optional><Input defaultValue={ev.ticket.sector} onBlur={(e) => setTicket({ sector: e.target.value || undefined })} /></Field>
                <Field label="Lote" optional><Input defaultValue={ev.ticket.batch} onBlur={(e) => setTicket({ batch: e.target.value || undefined })} /></Field>
                <Field label="Data da compra" optional><Input type="date" defaultValue={ev.ticket.purchaseDate} onBlur={(e) => setTicket({ purchaseDate: e.target.value || undefined })} /></Field>
                <Field label="Valor pago" optional><MoneyInput value={centsToInput(ev.ticket.price)} onChange={(v) => setTicket({ price: v ? parseMoney(v) : undefined })} /></Field>
                <Field label="Taxas" optional><MoneyInput value={centsToInput(ev.ticket.fees)} onChange={(v) => setTicket({ fees: v ? parseMoney(v) : undefined })} /></Field>
                <Field label="Plataforma de compra" optional><Input defaultValue={ev.ticket.platform} onBlur={(e) => setTicket({ platform: e.target.value || undefined })} /></Field>
                <Field label="Código do pedido" optional><Input defaultValue={ev.ticket.orderCode} onBlur={(e) => setTicket({ orderCode: e.target.value || undefined })} /></Field>
                <Field label="Link da compra" optional className="md:col-span-2"><Input defaultValue={ev.ticket.link} onBlur={(e) => setTicket({ link: e.target.value || undefined })} /></Field>
                <Field label="Código do QR Code" optional className="md:col-span-2" hint="Se o ingresso tiver um código em texto."><Input defaultValue={ev.ticket.qrText} onBlur={(e) => setTicket({ qrText: e.target.value || undefined })} /></Field>
              </div>
              {(ev.ticket.price || ev.ticket.fees) ? <p className="mt-3 text-sm text-muted">Total do ingresso: <span className="font-medium text-ink">{fmtMoney((ev.ticket.price ?? 0) + (ev.ticket.fees ?? 0))}</span>. Para o valor entrar no orçamento e no Financeiro, registre-o em Gastos.</p> : null}
            </Card>
            <div className="flex flex-col gap-5">
              <Card className="p-5"><Attachments title="Ingresso (PDF ou imagem)" ids={ev.ticket.fileIds} owner={{ kind: 'ticket', id: ev.id }} onChange={(ids) => setTicket({ fileIds: ids })} emptyText="Guarde aqui o ingresso para acessar rápido no dia." /></Card>
              <Notice tone="neutral">Os dados do ingresso ficam apenas neste dispositivo e não são compartilhados.</Notice>
              {!ev.expenses.some((x) => x.category === 'ingresso') && <Button variant="soft" icon={Wallet} onClick={() => setExpense({ preset: { category: 'ingresso', description: 'Ingresso', estimated: (ev.ticket.price ?? 0) + (ev.ticket.fees ?? 0) } })}>Lançar ingresso nos gastos</Button>}
            </div>
          </div>
        )}

        {tab === 'viagem' && (
          <div className="flex flex-col gap-5">
            <Card className="p-5">
              <div className="grid gap-3 md:grid-cols-4">
                <Field label="Cidade de origem"><Input defaultValue={ev.trip.origin} onBlur={(e) => upd((x) => { x.trip.origin = e.target.value || undefined; })} /></Field>
                <Field label="Cidade de destino"><Input defaultValue={ev.trip.destination ?? ev.city} onBlur={(e) => upd((x) => { x.trip.destination = e.target.value || undefined; })} /></Field>
                <Field label="Data de ida"><Input type="date" defaultValue={ev.trip.departDate} onBlur={(e) => upd((x) => { x.trip.departDate = e.target.value || undefined; })} /></Field>
                <Field label="Data de volta"><Input type="date" defaultValue={ev.trip.returnDate} onBlur={(e) => upd((x) => { x.trip.returnDate = e.target.value || undefined; })} /></Field>
              </div>
            </Card>
            <Card>
              <CardHeader title="Linha do tempo da viagem" icon={Route} action={<Button size="sm" variant="primary" icon={Plus} onClick={() => setLeg('novo')}>Trecho</Button>} />
              <ol className="relative mx-5 mb-5 border-l-2 border-accent-100 pl-5">
                {legs.length === 0 && <li className="py-2 text-sm text-muted">Adicione os trechos (ida, conexões, volta).</li>}
                {legs.map((l) => (
                  <li key={l.id} className="relative py-3">
                    <span className="absolute top-5 -left-[1.69rem] size-3 rounded-full border-2 border-surface bg-accent-400" aria-hidden />
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-ink">{l.from} → {l.to}</div>
                        <div className="text-sm text-muted">{TRANSPORT_LABEL[l.mode]}{l.company ? ` · ${l.company}` : ''}{l.bookingCode ? ` · reserva ${l.bookingCode}` : ''}</div>
                        <div className="text-sm text-ink">{l.departAt ? `Saída ${fmtDateTime(l.departAt)}` : 'Horário a definir'}{l.arriveAt ? ` · chegada ${fmtDateTime(l.arriveAt)}` : ''}</div>
                        {(l.boarding || l.landing) && <div className="text-xs text-muted">{l.boarding && `Embarque: ${l.boarding}`}{l.boarding && l.landing ? ' · ' : ''}{l.landing && `Desembarque: ${l.landing}`}</div>}
                        {l.fileIds.length > 0 && <div className="mt-2 flex flex-col gap-2">{l.fileIds.map((fid) => { const m = data.files.find((f) => f.id === fid); return m ? <FileRow key={fid} meta={m} /> : null; })}</div>}
                      </div>
                      <div className="flex">{l.link && <a href={l.link} target="_blank" rel="noopener noreferrer" className="grid size-9 place-items-center rounded-xl text-muted hover:bg-sunken" aria-label="Abrir link"><ExternalLink className="size-4" /></a>}<IconButton size="sm" icon={Pencil} label="Editar trecho" onClick={() => setLeg(l)} /><IconButton size="sm" icon={Trash2} label="Excluir trecho" onClick={() => upd((x) => { x.trip.legs = x.trip.legs.filter((y) => y.id !== l.id); }, { undo: 'Trecho excluído' })} /></div>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
            {!ev.expenses.some((x) => x.category === 'passagens' || x.category === 'transporte') && <Button className="self-start" variant="soft" icon={Wallet} onClick={() => setExpense({ preset: { category: 'passagens', description: 'Passagens' } })}>Lançar passagens nos gastos</Button>}
          </div>
        )}

        {tab === 'hospedagem' && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <Card className="p-5">
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Situação da hospedagem" className="md:col-span-2"><Select value={ev.lodging.status} onChange={(e) => setLodging({ status: e.target.value as Lodging['status'] })}>{Object.entries(LODGING_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
                <Field label="Hotel, pousada ou local" optional className="md:col-span-2"><Input defaultValue={ev.lodging.name} onBlur={(e) => setLodging({ name: e.target.value || undefined })} /></Field>
                <Field label="Endereço" optional className="md:col-span-2"><Input defaultValue={ev.lodging.address} onBlur={(e) => setLodging({ address: e.target.value || undefined })} /></Field>
                <Field label="Entrada" optional><Input type="date" defaultValue={ev.lodging.checkIn} onBlur={(e) => setLodging({ checkIn: e.target.value || undefined })} /></Field>
                <Field label="Saída" optional><Input type="date" defaultValue={ev.lodging.checkOut} onBlur={(e) => setLodging({ checkOut: e.target.value || undefined })} /></Field>
                <Field label="Horário de check-in" optional><Input type="time" defaultValue={ev.lodging.checkInTime} onBlur={(e) => setLodging({ checkInTime: e.target.value || undefined })} /></Field>
                <Field label="Horário de check-out" optional><Input type="time" defaultValue={ev.lodging.checkOutTime} onBlur={(e) => setLodging({ checkOutTime: e.target.value || undefined })} /></Field>
                <Field label="Telefone ou contato" optional><Input defaultValue={ev.lodging.contact} onBlur={(e) => setLodging({ contact: e.target.value || undefined })} /></Field>
                <Field label="Código da reserva" optional><Input defaultValue={ev.lodging.bookingCode} onBlur={(e) => setLodging({ bookingCode: e.target.value || undefined })} /></Field>
                <Field label="Link da hospedagem" optional className="md:col-span-2"><Input defaultValue={ev.lodging.link} onBlur={(e) => setLodging({ link: e.target.value || undefined })} /></Field>
                <Field label="Observações" optional className="md:col-span-2"><Textarea defaultValue={ev.lodging.notes} onBlur={(e) => setLodging({ notes: e.target.value || undefined })} className="min-h-16" /></Field>
              </div>
            </Card>
            <div className="flex flex-col gap-5">
              <Card className="p-5">
                {LODGING_FREE.has(ev.lodging.status) ? (
                  <div className="flex items-start gap-3"><Gift className="mt-0.5 size-5 text-ok" /><div><div className="font-medium text-ok">Não precisa de pagamento</div><p className="text-sm text-muted">Hospedagem sem custo: nada é lançado no Financeiro.</p></div></div>
                ) : lodgingExpense ? (
                  <div><div className="text-sm text-muted">Custo da hospedagem</div><div className="text-xl font-semibold text-ink">{fmtMoney(lodgingExpense.actual ?? lodgingExpense.estimated)}</div><div className="text-sm text-muted">{EXPENSE_STATUS_LABEL[budget.views.find((v) => v.expense.id === lodgingExpense.id)?.status ?? 'planejado']}</div><Button size="sm" variant="ghost" className="mt-2" onClick={() => setExpense({ e: lodgingExpense })}>Editar custo</Button></div>
                ) : (
                  <div><p className="text-sm text-muted">A hospedagem não é considerada paga automaticamente. Se houver custo, registre aqui para entrar no orçamento e, se quiser, no Financeiro.</p><Button size="sm" variant="soft" icon={Wallet} className="mt-3" onClick={() => setExpense({ preset: { category: 'hospedagem', description: `Hospedagem${ev.lodging.name ? ' · ' + ev.lodging.name : ''}` } })}>Registrar custo</Button></div>
                )}
              </Card>
              <Card className="p-5"><Attachments title="Confirmações da reserva" ids={ev.lodging.fileIds} owner={{ kind: 'lodging', id: ev.id }} onChange={(ids) => setLodging({ fileIds: ids })} /></Card>
            </div>
          </div>
        )}

        {tab === 'gastos' && (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <StatCard label="Orçamento previsto" value={fmtMoney(budget.planned)} />
              <StatCard label="Total já gasto" value={fmtMoney(budget.spent)} hint="Compromissos reais" tone="info" />
              <StatCard label="Efetivamente pago" value={fmtMoney(budget.paid)} tone="ok" />
              <StatCard label="Ainda a pagar" value={fmtMoney(budget.toPay)} tone="warn" />
              <StatCard label="Orçamento − gasto real" value={fmtMoney(budget.difference)} hint={budget.difference >= 0 ? 'Dentro do previsto' : 'Acima do previsto'} tone={budget.difference >= 0 ? 'ok' : 'danger'} />
            </div>
            <Card>
              <CardHeader title="Despesas" action={<Button size="sm" variant="primary" icon={Plus} onClick={() => setExpense({})}>Despesa</Button>} />
              <ul className="divide-y divide-line">
                {budget.views.length === 0 && <li className="px-5 py-4 text-sm text-muted">Nenhuma despesa. Planeje ingresso, transporte, hospedagem, alimentação…</li>}
                {budget.views.map((v) => (
                  <li key={v.expense.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><span className="font-medium text-ink">{v.expense.description}</span><Tag>{EXPENSE_CATEGORY_LABEL[v.expense.category]}</Tag></div>
                      <div className="mt-0.5 text-xs text-muted">
                        {v.expense.financeMode === 'planejamento' ? 'Só planejamento (sem lançamento)' : v.expense.financeMode === 'conta' ? `Conta a pagar${v.bill ? ` · vence ${fmtDate(v.bill.dueDate)}` : ''}` : v.expense.financeMode === 'cartao' ? `Cartão ${data.cards.find((c) => c.id === v.expense.cardId)?.name ?? ''}${v.expense.installments && v.expense.installments > 1 ? ` · ${v.expense.installments}x` : ''}` : `Paga${v.expense.paidDate ? ` em ${fmtDate(v.expense.paidDate)}` : ''}`}
                      </div>
                    </div>
                    <div className="text-right text-sm"><div className="text-muted">Previsto {fmtMoney(v.expense.estimated)}</div>{v.real !== undefined && <div className="font-semibold text-ink">Real {fmtMoney(v.real)}</div>}</div>
                    <Tag tone={v.status === 'pago' ? 'ok' : v.status === 'cancelado' ? 'neutral' : v.status === 'planejado' ? 'info' : 'warn'}>{EXPENSE_STATUS_LABEL[v.status]}</Tag>
                    <div className="flex"><IconButton size="sm" icon={Pencil} label="Editar despesa" onClick={() => setExpense({ e: v.expense })} /><IconButton size="sm" icon={Trash2} label="Excluir despesa" onClick={async () => { if (await confirmAction({ title: 'Excluir despesa?', text: v.expense.linkedBillId || v.expense.linkedPurchaseId ? 'O lançamento vinculado no Financeiro também será removido.' : undefined, confirmLabel: 'Excluir', danger: true })) update((d) => removeExpense(d, ev.id, v.expense.id), { undo: 'Despesa excluída' }); }} /></div>
                  </li>
                ))}
              </ul>
            </Card>
            <p className="text-xs text-muted">Valores planejados não contam como dinheiro gasto. Despesas vinculadas usam o mesmo lançamento do Financeiro (conta ou compra no cartão), sem duplicar.</p>
          </div>
        )}

        {tab === 'checklist' && (
          <div className="flex flex-col gap-5">
            <Card className="p-5"><div className="mb-2 flex justify-between text-sm"><span className="text-muted">{prog.done} de {prog.total} itens</span><span className="font-medium text-ink">{Math.round(prog.ratio * 100)}%</span></div><ProgressBar value={prog.ratio} label="Progresso do checklist" /></Card>
            {groups.map((g) => (
              <Card key={g}>
                <CardHeader title={g} />
                <ul className="px-3 pb-3">
                  {ev.checklist.filter((c) => c.group === g).map((c, idx, arr) => (
                    <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-sunken/60">
                      <CheckCircle size="sm" checked={c.done} onChange={() => upd((e) => { const x = e.checklist.find((y) => y.id === c.id); if (x) x.done = !x.done; })} label={`Concluir ${c.text}`} />
                      <Input defaultValue={c.text} onBlur={(e) => e.target.value.trim() && upd((x) => { const y = x.checklist.find((z) => z.id === c.id); if (y) y.text = e.target.value.trim(); })} className={cn('h-9 min-w-32 flex-1 border-transparent bg-transparent px-1', c.done && 'text-muted line-through')} aria-label="Item" />
                      <Input type="date" value={c.date ?? ''} onChange={(e) => upd((x) => { const y = x.checklist.find((z) => z.id === c.id); if (y) y.date = e.target.value || undefined; })} className="h-9 w-40 text-sm" aria-label="Data" />
                      <IconButton size="sm" icon={Bell} label={c.reminder ? 'Lembrete ativo' : 'Criar lembrete'} active={c.reminder} onClick={() => upd((x) => { const y = x.checklist.find((z) => z.id === c.id); if (y) { y.reminder = !y.reminder; if (y.reminder && !y.date) y.date = addDays(ev.date, -1); } }, { toast: c.reminder ? 'Lembrete removido' : 'Lembrete criado' })} />
                      <IconButton size="sm" icon={CalendarPlus} label={c.taskId ? 'Já é uma tarefa' : 'Converter em tarefa'} active={!!c.taskId} onClick={() => {
                        if (c.taskId) return openTask(c.taskId);
                        update((d) => { const t = addTask(d, { title: c.text, date: c.date, category: 'pessoal', eventId: ev.id }); const e = d.events.find((x) => x.id === ev.id); const y = e?.checklist.find((z) => z.id === c.id); if (y) y.taskId = t.id; }, { toast: 'Item adicionado às suas tarefas' });
                      }} />
                      <IconButton size="sm" icon={ArrowUp} label="Mover para cima" disabled={idx === 0} onClick={() => moveItem(c, -1)} />
                      <IconButton size="sm" icon={ArrowDown} label="Mover para baixo" disabled={idx === arr.length - 1} onClick={() => moveItem(c, 1)} />
                      <IconButton size="sm" icon={X} label="Remover item" onClick={() => upd((x) => { x.checklist = x.checklist.filter((z) => z.id !== c.id); }, { undo: 'Item removido' })} />
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
            <Card className="p-4">
              <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (!newItem.trim()) return; upd((x) => { x.checklist.push({ id: uid(), text: newItem.trim(), group: newGroup.trim() || groups[0] || 'Preparação', done: false }); }); setNewItem(''); }}>
                <Input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Novo item do checklist" aria-label="Novo item" />
                <Input value={newGroup} onChange={(e) => setNewGroup(e.target.value)} placeholder={groups[0] ?? 'Grupo'} list="grupos-checklist" className="sm:w-56" aria-label="Grupo" />
                <datalist id="grupos-checklist">{groups.map((g) => <option key={g} value={g} />)}</datalist>
                <Button type="submit" icon={Plus} disabled={!newItem.trim()}>Adicionar</Button>
              </form>
            </Card>
          </div>
        )}

        {tab === 'itinerario' && (
          <div className="flex flex-col gap-4">
            <div className="flex justify-end"><Button variant="primary" icon={Plus} onClick={() => setItin('novo')}>Item do roteiro</Button></div>
            {itinDays.length === 0 && <Card><Empty icon={Route} title="Roteiro vazio" text="Monte a sequência: saída, embarque, check-in, show, passeios e retorno." /></Card>}
            {itinDays.map((day) => (
              <Card key={day}>
                <CardHeader title={fmtLongDate(day).replace(/^\w/, (c) => c.toUpperCase())} />
                <ol className="px-5 pb-4">
                  {ev.itinerary.filter((i) => i.date === day).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99')).map((i) => (
                    <li key={i.id} className="flex items-start gap-3 border-b border-line py-2.5 last:border-0">
                      <span className="w-12 shrink-0 pt-0.5 text-sm font-semibold text-accent-ink tabular-nums">{i.time ?? '—'}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-ink">{i.title}</div>
                        {i.address && <div className="text-xs text-muted">{i.address}</div>}
                        {i.notes && <div className="text-xs text-muted">{i.notes}</div>}
                        {i.link && <a href={i.link} target="_blank" rel="noopener noreferrer" className="text-xs text-accent-ink underline">link</a>}
                      </div>
                      <IconButton size="sm" icon={CalendarPlus} label={i.inCalendar ? 'Remover do calendário' : 'Adicionar ao calendário'} active={i.inCalendar} onClick={() => upd((x) => { const y = x.itinerary.find((z) => z.id === i.id); if (y) y.inCalendar = !y.inCalendar; }, { toast: i.inCalendar ? 'Removido do calendário' : 'Adicionado ao calendário geral' })} />
                      <IconButton size="sm" icon={Pencil} label="Editar" onClick={() => setItin(i)} />
                      <IconButton size="sm" icon={Trash2} label="Excluir" onClick={() => upd((x) => { x.itinerary = x.itinerary.filter((z) => z.id !== i.id); }, { undo: 'Item removido' })} />
                    </li>
                  ))}
                </ol>
              </Card>
            ))}
          </div>
        )}

        {tab === 'historico' && (
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold text-ink">Situação do evento</h2></div>
              <Select value={ev.status} onChange={(e) => upd((x) => { x.status = e.target.value as ShowEvent['status']; }, { toast: 'Situação atualizada' })}>
                <option value="ativo">Planejado / ativo</option><option value="concluido">Concluído</option><option value="cancelado">Cancelado</option>
              </Select>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><div className="text-xs text-muted">Orçamento previsto</div><div className="font-semibold text-ink">{fmtMoney(budget.planned)}</div></div>
                <div><div className="text-xs text-muted">Gasto final</div><div className="font-semibold text-ink">{fmtMoney(budget.spent)}</div></div>
              </div>
              <Field label="Anotações e lembranças" className="mt-4"><Textarea defaultValue={ev.memories} onBlur={(e) => upd((x) => { x.memories = e.target.value || undefined; })} placeholder="Como foi? O que quer lembrar?" className="min-h-32" /></Field>
            </Card>
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold text-ink">Fotografias</h2><UploadButton owner={{ kind: 'event', id: ev.id }} accept="image/*" label="Adicionar fotos" onAdded={(fs) => update((d) => { d.files.push(...fs); const x = d.events.find((y) => y.id === ev.id); if (x) x.photoFileIds.push(...fs.map((f) => f.id)); }, { toast: 'Fotos guardadas neste dispositivo' })} /></div>
              {ev.photoFileIds.length === 0 ? <Empty icon={ImagePlus} title="Nenhuma foto ainda" /> : <div className="flex flex-col gap-2">{ev.photoFileIds.map((fid) => { const m = data.files.find((f) => f.id === fid); return m ? <FileRow key={fid} meta={m} onDelete={() => update((d) => { const x = d.events.find((y) => y.id === ev.id); if (x) x.photoFileIds = x.photoFileIds.filter((z) => z !== fid); d.files = d.files.filter((f) => f.id !== fid); }, { undo: 'Foto removida' })} /> : null; })}</div>}
            </Card>
          </div>
        )}
      </div>

      <div className="mt-10 flex justify-end">
        <Button size="sm" variant="ghost" icon={Trash2} className="text-danger" onClick={async () => {
          if (!(await confirmAction({ title: `Excluir “${ev.name}”?`, text: 'Despesas vinculadas no Financeiro também serão removidas. Para guardar o histórico, prefira marcar como concluído ou cancelado.', confirmLabel: 'Excluir evento', danger: true }))) return;
          navigate('/shows');
          update((d) => deleteEvent(d, ev.id), { undo: 'Evento excluído' });
        }}>Excluir evento</Button>
      </div>

      {info && <InfoForm ev={ev} onClose={() => setInfo(false)} />}
      {expense && <ExpenseForm ev={ev} initial={expense.e} preset={expense.preset} onClose={() => setExpense(null)} />}
      {leg && <LegForm ev={ev} initial={leg === 'novo' ? undefined : leg} onClose={() => setLeg(null)} />}
      {itin && <ItineraryForm ev={ev} initial={itin === 'novo' ? undefined : itin} onClose={() => setItin(null)} />}
    </div>
  );
}
