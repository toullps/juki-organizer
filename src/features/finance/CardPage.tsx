import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, CreditCard, Pencil, Plus, Trash2, Ticket, Check, X } from 'lucide-react';
import type { CardPurchase } from '@/types';
import { useApp } from '@/state/store';
import { deletePurchase } from '@/state/actions';
import { Button, Card, CardHeader, Empty, Field, IconButton, Input, Modal, MoneyInput, PageHeader, ProgressBar, Tag, confirmAction, StatCard } from '@/components/ui';
import { buildInvoice, cardOverview, centsToInput, currentInvoiceKey, fmtMoney, parseMoney, type InvoiceStatus } from '@/domain/finance';
import { addMonthKey, fmtDate, fmtMonthYear, today } from '@/domain/dates';
import { CardForm, PurchaseForm } from './forms';
import { uid } from '@/lib/id';

const STATUS: Record<InvoiceStatus, { label: string; tone: 'accent' | 'warn' | 'ok' | 'neutral' | 'info' }> = {
  aberta: { label: 'Fatura atual (aberta)', tone: 'accent' }, fechada: { label: 'Fechada', tone: 'warn' }, parcial: { label: 'Paga em parte', tone: 'warn' }, paga: { label: 'Paga', tone: 'ok' }, futura: { label: 'Próxima fatura', tone: 'info' },
};

export default function CardPage() {
  const { id } = useParams();
  const { data, update } = useApp();
  const navigate = useNavigate();
  const ref = today();
  const card = data.cards.find((c) => c.id === id);
  const [key, setKey] = useState(() => (card ? currentInvoiceKey(card, ref) : ''));
  const [purchase, setPurchase] = useState<CardPurchase | 'nova' | null>(null);
  const [edit, setEdit] = useState(false);
  const [pay, setPay] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(ref);
  const inv = useMemo(() => (card ? buildInvoice(card, key, data.purchases, data.cardPayments, ref) : undefined), [card, key, data.purchases, data.cardPayments, ref]);
  if (!card || !inv) return <Empty title="Cartão não encontrado" action={<Link to="/financeiro/cartoes" className="text-accent-ink underline">Voltar</Link>} />;
  const ov = cardOverview(card, data.purchases, data.cardPayments, ref);
  const cur = currentInvoiceKey(card, ref);
  const quick = [
    { k: addMonthKey(cur, -1), label: 'Fechada' },
    { k: cur, label: 'Atual' },
    { k: addMonthKey(cur, 1), label: 'Próxima' },
  ];

  return (
    <div className="anim-in">
      <Link to="/financeiro/cartoes" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" />Cartões</Link>
      <PageHeader title={card.name} icon={CreditCard} subtitle={`${card.institution ? card.institution + ' · ' : ''}fecha dia ${card.closingDay} · vence dia ${card.dueDay}`} actions={<>
        <Button icon={Pencil} onClick={() => setEdit(true)}>Editar</Button>
        <Button variant="primary" icon={Plus} onClick={() => setPurchase('nova')}>Nova compra</Button>
      </>} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Limite total" value={fmtMoney(card.limit)} />
        <StatCard label="Limite usado" value={fmtMoney(ov.usedLimit)} hint="Inclui parcelas futuras" tone="warn" />
        <StatCard label="Disponível" value={fmtMoney(ov.availableLimit)} tone="ok" />
        <StatCard label="Fatura atual" value={fmtMoney(ov.current.total)} hint={`Vence ${fmtDate(ov.current.due)}`} />
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} label="Fatura anterior" onClick={() => setKey((k) => addMonthKey(k, -1))} />
          <h2 className="min-w-44 text-center text-base font-semibold text-ink first-letter:uppercase">{fmtMonthYear(key)}</h2>
          <IconButton icon={ChevronRight} label="Próxima fatura" onClick={() => setKey((k) => addMonthKey(k, 1))} />
        </div>
        <div className="flex gap-1.5">
          {quick.map((q) => <Button key={q.k} size="sm" variant={key === q.k ? 'soft' : 'ghost'} onClick={() => setKey(q.k)}>{q.label}</Button>)}
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title={`Lançamentos (${inv.items.length})`} action={<Tag tone={STATUS[inv.status].tone}>{STATUS[inv.status].label}</Tag>} />
          <ul className="divide-y divide-line">
            {inv.items.length === 0 && <li className="px-5 py-6 text-sm text-muted">Nenhuma compra nesta fatura.</li>}
            {inv.items.map((it) => {
              const ev = it.purchase.origin && data.events.find((e) => e.id === it.purchase.origin!.eventId);
              return (
                <li key={it.purchase.id + it.installment} className="flex items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium text-ink">{it.purchase.description}</span>{it.of > 1 && <Tag tone="accent">Parcela {it.installment}/{it.of}</Tag>}{ev && <Tag tone="info" icon={Ticket}>{ev.name}</Tag>}</div>
                    <div className="text-xs text-muted">Compra em {fmtDate(it.purchase.date)} · {it.purchase.category}{it.of > 1 ? ` · total ${fmtMoney(it.purchase.amount)}` : ''}</div>
                  </div>
                  <span className="text-sm font-semibold text-ink tabular-nums">{fmtMoney(it.amount)}</span>
                  <IconButton size="sm" icon={Pencil} label="Editar compra" onClick={() => setPurchase(it.purchase)} />
                  <IconButton size="sm" icon={Trash2} label="Excluir compra" onClick={async () => { if (await confirmAction({ title: 'Excluir esta compra?', text: it.of > 1 ? 'Todas as parcelas serão removidas das faturas.' : undefined, confirmLabel: 'Excluir', danger: true })) update((d) => deletePurchase(d, it.purchase.id), { undo: 'Compra excluída' }); }} />
                </li>
              );
            })}
          </ul>
        </Card>
        <div className="flex flex-col gap-5">
          <Card className="p-5">
            <div className="text-sm text-muted">Valor total</div>
            <div className="text-3xl font-semibold tracking-tight text-ink">{fmtMoney(inv.total)}</div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-muted">Fechamento</dt><dd className="text-ink">{fmtDate(inv.closing)}</dd></div>
              <div><dt className="text-xs text-muted">Vencimento</dt><dd className="text-ink">{fmtDate(inv.due)}</dd></div>
              <div><dt className="text-xs text-muted">Pago</dt><dd className="text-ok">{fmtMoney(inv.paid)}</dd></div>
              <div><dt className="text-xs text-muted">Restante</dt><dd className="font-semibold text-ink">{fmtMoney(inv.remaining)}</dd></div>
            </dl>
            {inv.total > 0 && <ProgressBar value={inv.paid / inv.total} className="mt-4" color="var(--ok)" label="Quanto já foi pago" />}
            {inv.remaining > 0 && <Button variant="primary" block icon={Check} className="mt-4" onClick={() => { setPayAmount(centsToInput(inv.remaining)); setPay(true); }}>Registrar pagamento</Button>}
          </Card>
          <Card>
            <CardHeader title="Pagamentos realizados" />
            <ul className="px-5 pb-4">
              {inv.payments.length === 0 && <li className="text-sm text-muted">Nenhum pagamento registrado.</li>}
              {inv.payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
                  <span className="text-ink">{fmtDate(p.date)}</span>
                  <span className="flex items-center gap-1"><span className="text-ok tabular-nums">{fmtMoney(p.amount)}</span><IconButton size="sm" icon={X} label="Remover pagamento" onClick={() => update((d) => { d.cardPayments = d.cardPayments.filter((x) => x.id !== p.id); }, { undo: 'Pagamento removido' })} /></span>
                </li>
              ))}
            </ul>
          </Card>
          <p className="text-xs text-muted">Compras feitas antes do dia {card.closingDay} entram na fatura que fecha naquele mês. A partir do dia {card.closingDay}, vão para a fatura seguinte. Parcelas são distribuídas mês a mês.</p>
          <Button size="sm" variant="ghost" icon={Trash2} className="self-end text-danger" onClick={async () => {
            if (!(await confirmAction({ title: `Excluir o cartão ${card.name}?`, text: 'Compras e pagamentos deste cartão também serão excluídos.', confirmLabel: 'Excluir cartão', danger: true }))) return;
            navigate('/financeiro/cartoes');
            update((d) => { d.cards = d.cards.filter((c) => c.id !== card.id); for (const p of d.purchases.filter((x) => x.cardId === card.id)) deletePurchase(d, p.id); d.cardPayments = d.cardPayments.filter((x) => x.cardId !== card.id); }, { undo: 'Cartão excluído' });
          }}>Excluir cartão</Button>
        </div>
      </div>
      {purchase && <PurchaseForm initial={purchase === 'nova' ? undefined : purchase} cardId={card.id} onClose={() => setPurchase(null)} />}
      {edit && <CardForm initial={card} onClose={() => setEdit(false)} />}
      {pay && (
        <Modal open onClose={() => setPay(false)} size="sm" title="Pagamento da fatura" description={`${card.name} · ${fmtMonthYear(key)} · restante ${fmtMoney(inv.remaining)}`}
          footer={<Button variant="primary" disabled={parseMoney(payAmount) <= 0} onClick={() => { const amount = parseMoney(payAmount); update((d) => { d.cardPayments.push({ id: uid(), cardId: card.id, invoiceKey: key, amount, date: payDate }); const acc = d.accounts[0]; if (acc) { acc.balance -= amount; acc.updatedAt = new Date().toISOString(); } }, { undo: amount >= inv.remaining ? 'Fatura paga' : 'Pagamento parcial registrado' }); setPay(false); }}>{parseMoney(payAmount) >= inv.remaining ? 'Pagar integral' : 'Pagar parcial'}</Button>}>
          <div className="flex flex-col gap-4">
            <Field label="Valor" hint="Pode ser parcial. O valor é descontado do saldo em conta."><MoneyInput value={payAmount} onChange={setPayAmount} /></Field>
            <Field label="Data"><Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
