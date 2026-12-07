import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowDownLeft, ArrowLeft, Pencil, Plus, Receipt, Trash2, User } from 'lucide-react';
import { useApp } from '@/state/store';
import { Button, Card, CardHeader, Empty, Field, Input, Modal, PageHeader, Select, Textarea, confirmAction } from '@/components/ui';
import { BillsList, ReceivablesList } from './FinancePage';
import { BillForm } from './forms';
import { SettlementBuilder, SettlementHistory } from './Settlements';
import type { Contact } from '@/types';

export default function ContactPage() {
  const { id } = useParams();
  const { data, update } = useApp();
  const navigate = useNavigate();
  const contact = data.contacts.find((c) => c.id === id);
  const [form, setForm] = useState<'pagar' | 'receber' | null>(null);
  const [edit, setEdit] = useState<Contact | null>(null);
  if (!contact) return <Empty title="Contato não encontrado" action={<Link to="/financeiro/pessoas" className="text-accent-ink underline">Voltar</Link>} />;
  const bills = data.bills.filter((b) => b.contactId === contact.id).sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  const recs = data.receivables.filter((r) => r.contactId === contact.id).sort((a, b) => (b.expectedDate ?? '').localeCompare(a.expectedDate ?? ''));
  const hasOpen = bills.some((b) => b.status === 'pendente') || recs.some((r) => r.status === 'pendente');
  return (
    <div className="anim-in">
      <Link to="/financeiro/pessoas" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" />Pessoas</Link>
      <PageHeader title={contact.name} icon={User} subtitle={contact.note ?? (contact.kind === 'pessoa' ? 'Pessoa' : 'Instituição')} actions={<>
        <Button icon={Pencil} onClick={() => setEdit({ ...contact })}>Editar</Button>
        <Button icon={ArrowDownLeft} onClick={() => setForm('receber')}>A receber</Button>
        <Button variant="primary" icon={Plus} onClick={() => setForm('pagar')}>A pagar</Button>
      </>} />
      <div className="flex flex-col gap-5">
        {hasOpen && <SettlementBuilder contactId={contact.id} />}
        <SettlementHistory contactId={contact.id} />
        <div className="grid gap-5 lg:grid-cols-2">
          <Card><CardHeader title="Valores a receber" icon={ArrowDownLeft} /><ReceivablesList items={recs} empty="Nenhum lançamento." /></Card>
          <Card><CardHeader title="Valores a pagar" icon={Receipt} /><BillsList bills={bills} empty="Nenhum lançamento." /></Card>
        </div>
        <div className="flex justify-end">
          <Button size="sm" variant="ghost" icon={Trash2} className="text-danger" onClick={async () => {
            if (!(await confirmAction({ title: `Excluir ${contact.name}?`, text: 'Os lançamentos continuam existindo, sem contato vinculado.', confirmLabel: 'Excluir', danger: true }))) return;
            navigate('/financeiro/pessoas');
            update((d) => { d.contacts = d.contacts.filter((c) => c.id !== contact.id); for (const b of d.bills) if (b.contactId === contact.id) b.contactId = undefined; for (const r of d.receivables) if (r.contactId === contact.id) r.contactId = undefined; }, { undo: 'Contato excluído' });
          }}>Excluir contato</Button>
        </div>
      </div>
      {form && <BillForm kind={form} contactId={contact.id} onClose={() => setForm(null)} />}
      {edit && (
        <Modal open onClose={() => setEdit(null)} title="Editar contato" footer={<Button variant="primary" disabled={!edit.name.trim()} onClick={() => { update((d) => { const i = d.contacts.findIndex((c) => c.id === edit.id); if (i >= 0) d.contacts[i] = edit; }, { toast: 'Contato atualizado' }); setEdit(null); }}>Salvar</Button>}>
          <div className="flex flex-col gap-4">
            <Field label="Nome"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Tipo"><Select value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as Contact['kind'] })}><option value="pessoa">Pessoa</option><option value="instituicao">Instituição</option></Select></Field>
            <Field label="Observação" optional><Textarea value={edit.note ?? ''} onChange={(e) => setEdit({ ...edit, note: e.target.value || undefined })} /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
