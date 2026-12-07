import { useState } from 'react';
import type { Bill, CardPurchase, CreditCard, Receivable } from '@/types';
import { useApp } from '@/state/store';
import { ensureContact, payBill, receive } from '@/state/actions';
import { Button, Field, Input, Modal, MoneyInput, Select, Textarea, Switch } from '@/components/ui';
import { BILL_CATEGORIES, centsToInput, fmtMoney, parseMoney, invoiceKeyForPurchase, dueDate, splitInstallments } from '@/domain/finance';
import { fmtDate, fmtMonthYear, today } from '@/domain/dates';
import { uid } from '@/lib/id';

export function ContactPicker({ value, onChange }: { value: { id?: string; newName?: string }; onChange: (v: { id?: string; newName?: string }) => void }) {
  const { data } = useApp();
  const [creating, setCreating] = useState(!!value.newName);
  return creating ? (
    <div className="flex gap-2">
      <Input autoFocus value={value.newName ?? ''} onChange={(e) => onChange({ newName: e.target.value })} placeholder="Nome da pessoa ou instituição" />
      <Button onClick={() => { setCreating(false); onChange({}); }}>Cancelar</Button>
    </div>
  ) : (
    <Select value={value.id ?? ''} onChange={(e) => (e.target.value === '__novo' ? (setCreating(true), onChange({ newName: '' })) : onChange({ id: e.target.value || undefined }))}>
      <option value="">Ninguém específico</option>
      {data.contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      <option value="__novo">+ Cadastrar novo contato</option>
    </Select>
  );
}

export function BillForm({ initial, kind, contactId, onClose }: { initial?: Bill | Receivable; kind: 'pagar' | 'receber'; contactId?: string; onClose: () => void }) {
  const { update } = useApp();
  const isBill = kind === 'pagar';
  const [desc, setDesc] = useState(initial?.description ?? '');
  const [amount, setAmount] = useState(centsToInput(initial?.amount));
  const [contact, setContact] = useState<{ id?: string; newName?: string }>({ id: initial?.contactId ?? contactId });
  const [date, setDate] = useState(isBill ? (initial as Bill)?.dueDate ?? today() : (initial as Receivable)?.expectedDate ?? '');
  const [category, setCategory] = useState((initial as Bill)?.category ?? 'Outros');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const valid = desc.trim() && parseMoney(amount) > 0 && (!isBill || date);
  const save = () => {
    update((d) => {
      const cid = ensureContact(d, contact.newName, contact.id);
      const base = { description: desc.trim(), amount: parseMoney(amount), contactId: cid, notes: notes || undefined };
      if (isBill) {
        const ex = d.bills.find((b) => b.id === initial?.id);
        if (ex) Object.assign(ex, base, { dueDate: date, category });
        else d.bills.push({ id: uid(), status: 'pendente', ...base, dueDate: date, category });
      } else {
        const ex = d.receivables.find((b) => b.id === initial?.id);
        if (ex) Object.assign(ex, base, { expectedDate: date || undefined });
        else d.receivables.push({ id: uid(), status: 'pendente', ...base, expectedDate: date || undefined });
      }
    }, { toast: initial ? 'Lançamento atualizado' : isBill ? 'Conta cadastrada' : 'Valor a receber cadastrado' });
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={initial ? 'Editar lançamento' : isBill ? 'Nova conta a pagar' : 'Novo valor a receber'} footer={<Button variant="primary" disabled={!valid} onClick={save}>Salvar</Button>}>
      <div className="flex flex-col gap-4">
        <Field label="Descrição"><Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={isBill ? 'Ex.: Conta de luz' : 'Ex.: Pai: compra de material'} /></Field>
        <Field label="Valor"><MoneyInput value={amount} onChange={setAmount} /></Field>
        <Field label={isBill ? 'Pessoa ou instituição' : 'Quem deve pagar'} optional><ContactPicker value={contact} onChange={setContact} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={isBill ? 'Vencimento' : 'Data prevista'} optional={!isBill}><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          {isBill && <Field label="Categoria"><Select value={category} onChange={(e) => setCategory(e.target.value)}>{BILL_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>}
        </div>
        <Field label="Observações" optional><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-16" /></Field>
      </div>
    </Modal>
  );
}

export function PayDialog({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const { data, update } = useApp();
  const remaining = bill.amount - (bill.paidAmount ?? 0);
  const [amount, setAmount] = useState(centsToInput(remaining));
  const [date, setDate] = useState(today());
  const [acc, setAcc] = useState(true);
  const value = Math.min(parseMoney(amount), remaining);
  return (
    <Modal open onClose={onClose} size="sm" title="Registrar pagamento" description={`${bill.description} · restante ${fmtMoney(remaining)}`}
      footer={<Button variant="primary" disabled={value <= 0} onClick={() => { update((d) => payBill(d, bill.id, value, date, acc ? d.accounts[0]?.id : undefined), { undo: value >= remaining ? 'Conta marcada como paga' : 'Pagamento parcial registrado' }); onClose(); }}>{value >= remaining ? 'Pagar integral' : 'Registrar pagamento parcial'}</Button>}>
      <div className="flex flex-col gap-4">
        <Field label="Valor pago" hint="Pode ser parcial."><MoneyInput value={amount} onChange={setAmount} /></Field>
        <Field label="Data do pagamento"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        {data.accounts[0] && <Switch checked={acc} onChange={setAcc} label={`Descontar do saldo de “${data.accounts[0].name}”`} />}
      </div>
    </Modal>
  );
}

export function ReceiveDialog({ rec, onClose }: { rec: Receivable; onClose: () => void }) {
  const { data, update } = useApp();
  const [date, setDate] = useState(today());
  const [acc, setAcc] = useState(true);
  return (
    <Modal open onClose={onClose} size="sm" title="Confirmar recebimento" description={`${rec.description} · ${fmtMoney(rec.amount)}`}
      footer={<Button variant="primary" onClick={() => { update((d) => receive(d, rec.id, date, acc ? d.accounts[0]?.id : undefined), { undo: 'Recebimento registrado' }); onClose(); }}>Confirmar</Button>}>
      <div className="flex flex-col gap-4">
        <Field label="Data do recebimento"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        {data.accounts[0] && <Switch checked={acc} onChange={setAcc} label={`Somar ao saldo de “${data.accounts[0].name}”`} description="Só entra no saldo real depois de recebido." />}
      </div>
    </Modal>
  );
}

const CARD_COLORS = ['#D98EAE', '#B96F91', '#4A4250', '#8FA8D9', '#7FB394', '#E3B36F'];

export function CardForm({ initial, onClose }: { initial?: CreditCard; onClose: () => void }) {
  const { update } = useApp();
  const [c, setC] = useState<CreditCard>(initial ?? { id: uid(), name: '', limit: 0, closingDay: 1, dueDay: 10, color: CARD_COLORS[0] });
  const [limit, setLimit] = useState(centsToInput(initial?.limit));
  const valid = c.name.trim() && c.closingDay >= 1 && c.closingDay <= 31 && c.dueDay >= 1 && c.dueDay <= 31;
  return (
    <Modal open onClose={onClose} title={initial ? 'Editar cartão' : 'Novo cartão'} footer={<Button variant="primary" disabled={!valid} onClick={() => { const card = { ...c, name: c.name.trim(), limit: parseMoney(limit) }; update((d) => { const i = d.cards.findIndex((x) => x.id === c.id); if (i >= 0) d.cards[i] = card; else d.cards.push(card); }, { toast: 'Cartão salvo' }); onClose(); }}>Salvar</Button>}>
      <div className="flex flex-col gap-4">
        <Field label="Nome do cartão"><Input value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} placeholder="Ex.: Cartão do banco" /></Field>
        <Field label="Instituição" optional><Input value={c.institution ?? ''} onChange={(e) => setC({ ...c, institution: e.target.value || undefined })} /></Field>
        <Field label="Limite total"><MoneyInput value={limit} onChange={setLimit} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Dia de fechamento" hint="Compras a partir deste dia vão para a fatura seguinte."><Input type="number" min={1} max={31} value={c.closingDay} onChange={(e) => setC({ ...c, closingDay: Number(e.target.value) })} /></Field>
          <Field label="Dia de vencimento"><Input type="number" min={1} max={31} value={c.dueDay} onChange={(e) => setC({ ...c, dueDay: Number(e.target.value) })} /></Field>
        </div>
        <Field label="Cor">
          <div className="flex gap-2">{CARD_COLORS.map((col) => <button key={col} type="button" aria-label={`Cor ${col}`} aria-pressed={c.color === col} onClick={() => setC({ ...c, color: col })} className={`size-9 rounded-full border-4 ${c.color === col ? 'border-ink/30' : 'border-transparent'}`} style={{ background: col }} />)}</div>
        </Field>
      </div>
    </Modal>
  );
}

export function PurchaseForm({ initial, cardId, onClose }: { initial?: CardPurchase; cardId?: string; onClose: () => void }) {
  const { data, update } = useApp();
  const [p, setP] = useState<CardPurchase>(initial ?? { id: uid(), cardId: cardId ?? data.cards[0]?.id ?? '', description: '', amount: 0, date: today(), category: 'Outros', installments: 1 });
  const [amount, setAmount] = useState(centsToInput(initial?.amount));
  const card = data.cards.find((c) => c.id === p.cardId);
  const cents = parseMoney(amount);
  const firstKey = card ? invoiceKeyForPurchase(card, p.date) : undefined;
  const parts = splitInstallments(cents, p.installments || 1);
  const valid = p.description.trim() && cents > 0 && card;
  return (
    <Modal open onClose={onClose} title={initial ? 'Editar compra' : 'Nova compra no cartão'} footer={<Button variant="primary" disabled={!valid} onClick={() => { const x = { ...p, description: p.description.trim(), amount: cents }; update((d) => { const i = d.purchases.findIndex((y) => y.id === x.id); if (i >= 0) d.purchases[i] = x; else d.purchases.push(x); }, { toast: 'Compra registrada' }); onClose(); }}>Salvar</Button>}>
      <div className="flex flex-col gap-4">
        <Field label="Descrição"><Input value={p.description} onChange={(e) => setP({ ...p, description: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor total"><MoneyInput value={amount} onChange={setAmount} /></Field>
          <Field label="Parcelas" optional><Input type="number" min={1} max={48} value={p.installments} onChange={(e) => setP({ ...p, installments: Math.max(1, Number(e.target.value) || 1) })} /></Field>
          <Field label="Cartão"><Select value={p.cardId} onChange={(e) => setP({ ...p, cardId: e.target.value })}>{data.cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Data da compra"><Input type="date" value={p.date} onChange={(e) => setP({ ...p, date: e.target.value })} /></Field>
        </div>
        <Field label="Categoria"><Select value={p.category} onChange={(e) => setP({ ...p, category: e.target.value })}>{BILL_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
        {card && firstKey && cents > 0 && (
          <div className="rounded-2xl bg-accent-50 px-4 py-3 text-sm text-accent-ink">
            Entra na fatura de <strong>{fmtMonthYear(firstKey)}</strong> (vence {fmtDate(dueDate(card, firstKey))}).
            {parts.length > 1 && <> {parts.length}x de {fmtMoney(parts[parts.length - 1])}{parts[0] !== parts[parts.length - 1] ? ` (1ª parcela ${fmtMoney(parts[0])})` : ''}.</>}
          </div>
        )}
      </div>
    </Modal>
  );
}
