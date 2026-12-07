import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, FileDown, ImageDown, Handshake, RotateCcw, CheckCheck } from 'lucide-react';
import type { Settlement } from '@/types';
import { useApp } from '@/state/store';
import { registerSettlement, undoSettlement } from '@/state/actions';
import { calcSettlement, fmtMoney, openWithContact, settlementSentence } from '@/domain/finance';
import { fmtDate, today } from '@/domain/dates';
import { Button, Card, CardHeader, CheckCircle, Empty, Select, Tag, confirmAction } from '@/components/ui';
import { settlementFilename, settlementImage, settlementPDF, shareOrDownload, type SettlementDoc } from '@/services/settlementExport';
import { cn } from '@/lib/cn';

export function useExport() {
  const { notify } = useApp();
  return async (doc: SettlementDoc, kind: 'pdf' | 'png') => {
    try {
      const blob = kind === 'pdf' ? await settlementPDF(doc) : await settlementImage(doc);
      const r = await shareOrDownload(blob, settlementFilename(doc.person, kind), `Acerto com ${doc.person}`);
      notify(r === 'compartilhado' ? 'Arquivo pronto para compartilhar' : 'Arquivo baixado', 'ok');
    } catch {
      notify('Não foi possível gerar o arquivo.', 'erro');
    }
  };
}

export function settlementDocFor(s: Settlement, data: ReturnType<typeof useApp>['data']): SettlementDoc {
  const person = data.contacts.find((c) => c.id === s.contactId)?.name ?? 'Contato';
  const rs = data.receivables.filter((r) => s.receivableIds.includes(r.id));
  const bs = data.bills.filter((b) => s.billIds.includes(b.id));
  return {
    person,
    generatedAt: today(),
    theyOweItems: rs.map((r) => ({ description: r.description, amount: r.amount, date: r.expectedDate })),
    iOweItems: bs.map((b) => ({ description: b.description, amount: b.amount, date: b.dueDate })),
    calc: calcSettlement(rs, bs),
  };
}

/** Monta um acerto com um contato: escolha dos lançamentos, cálculo, registro e exportação. */
export function SettlementBuilder({ contactId: fixed }: { contactId?: string }) {
  const { data, update } = useApp();
  const exportDoc = useExport();
  const people = data.contacts.filter((c) => {
    const o = openWithContact(data, c.id);
    return o.bills.length + o.receivables.length > 0;
  });
  const [contactId, setContactId] = useState(fixed ?? people[0]?.id ?? '');
  const open = useMemo(() => openWithContact(data, contactId), [data, contactId]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  useEffect(() => setSel(new Set([...open.receivables.map((r) => r.id), ...open.bills.map((b) => b.id)])), [contactId]); // eslint-disable-line react-hooks/exhaustive-deps
  const person = data.contacts.find((c) => c.id === contactId);
  const rs = open.receivables.filter((r) => sel.has(r.id));
  const bs = open.bills.filter((b) => sel.has(b.id));
  const calc = calcSettlement(rs, bs);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const doc: SettlementDoc | undefined = person && { person: person.name, generatedAt: today(), theyOweItems: rs.map((r) => ({ description: r.description, amount: r.amount, date: r.expectedDate })), iOweItems: bs.map((b) => ({ description: b.description, amount: b.amount, date: b.dueDate })), calc };

  if (!fixed && people.length === 0) return <Card><Empty icon={Handshake} title="Nenhum valor em aberto com pessoas" text="Cadastre contas a pagar ou valores a receber vinculados a uma pessoa para fazer um acerto." /></Card>;

  const Side = ({ title, icon: Icon, items, total, tone }: { title: string; icon: typeof ArrowDownLeft; items: { id: string; description: string; amount: number; date?: string }[]; total: number; tone: string }) => (
    <Card>
      <CardHeader title={title} icon={Icon} action={<span className={cn('text-base font-semibold', tone)}>{fmtMoney(total)}</span>} />
      <ul className="px-3 pb-3">
        {items.length === 0 && <li className="px-2 py-2 text-sm text-muted">Nenhum lançamento em aberto.</li>}
        {items.map((it) => (
          <li key={it.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-sunken">
            <CheckCircle size="sm" checked={sel.has(it.id)} onChange={() => toggle(it.id)} label={`Incluir ${it.description} no acerto`} />
            <span className="min-w-0 flex-1">
              <span className={cn('block text-sm', sel.has(it.id) ? 'text-ink' : 'text-muted')}>{it.description}</span>
              {it.date && <span className="block text-xs text-muted">{fmtDate(it.date)}</span>}
            </span>
            <span className={cn('text-sm tabular-nums', sel.has(it.id) ? 'text-ink' : 'text-faint line-through')}>{fmtMoney(it.amount)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );

  return (
    <div className="flex flex-col gap-4">
      {!fixed && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">Acerto com</span>
          <Select value={contactId} onChange={(e) => setContactId(e.target.value)} className="w-auto min-w-48">
            {people.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
      )}
      {person && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <Side title={`${person.name} me deve`} icon={ArrowDownLeft} items={open.receivables.map((r) => ({ id: r.id, description: r.description, amount: r.amount, date: r.expectedDate }))} total={calc.theyOwe} tone="text-ok" />
            <Side title={`Eu devo a ${person.name}`} icon={ArrowUpRight} items={open.bills.map((b) => ({ id: b.id, description: b.description, amount: b.amount, date: b.dueDate }))} total={calc.iOwe} tone="text-danger" />
          </div>
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-accent-50 p-5">
              <div>
                <div className="text-sm text-muted">Saldo final</div>
                <div className="text-3xl font-semibold tracking-tight text-ink">{fmtMoney(Math.abs(calc.net))} {calc.direction === 'receber' ? <span className="text-base font-medium text-ok">a receber</span> : calc.direction === 'pagar' ? <span className="text-base font-medium text-danger">a pagar</span> : null}</div>
                <div className="mt-1 font-medium text-accent-ink">{settlementSentence(person.name, calc)}</div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button icon={FileDown} disabled={!sel.size} onClick={() => doc && exportDoc(doc, 'pdf')}>PDF</Button>
                <Button icon={ImageDown} disabled={!sel.size} onClick={() => doc && exportDoc(doc, 'png')}>Imagem</Button>
                <Button variant="primary" icon={Handshake} disabled={!sel.size} onClick={async () => {
                  const ok = await confirmAction({ title: 'Registrar este acerto?', text: 'Os lançamentos selecionados serão marcados como compensados. Nada é apagado: eles continuam no histórico.', confirmLabel: 'Registrar acerto' });
                  if (ok) update((d) => registerSettlement(d, person.id, rs.map((r) => r.id), bs.map((b) => b.id)), { undo: 'Acerto registrado' });
                }}>Registrar acerto</Button>
              </div>
            </div>
            <p className="px-5 py-3 text-xs text-muted">Selecione quais lançamentos entram no acerto. Os valores originais não são apagados quando compensados.</p>
          </Card>
        </>
      )}
    </div>
  );
}

export function SettlementHistory({ contactId }: { contactId?: string }) {
  const { data, update } = useApp();
  const exportDoc = useExport();
  const list = data.settlements.filter((s) => !contactId || s.contactId === contactId);
  if (!list.length) return null;
  return (
    <Card>
      <CardHeader title="Acertos registrados" />
      <ul className="px-5 pb-4">
        {list.map((s) => {
          const name = data.contacts.find((c) => c.id === s.contactId)?.name ?? 'Contato';
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-3 border-b border-line py-3 last:border-0">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-ink">{name} · {fmtMoney(Math.abs(s.net))} {s.net > 0 ? 'a receber' : s.net < 0 ? 'a pagar' : ''}</div>
                <div className="text-xs text-muted">{fmtDate(s.createdAt.slice(0, 10))} · {s.receivableIds.length + s.billIds.length} lançamentos compensados</div>
              </div>
              {s.status === 'quitado' ? <Tag tone="ok">Quitado{s.settledAt ? ` em ${fmtDate(s.settledAt)}` : ''}</Tag> : <Button size="sm" variant="soft" icon={CheckCheck} onClick={() => update((d) => { const x = d.settlements.find((y) => y.id === s.id); if (x) { x.status = 'quitado'; x.settledAt = today(); } }, { undo: 'Acerto marcado como quitado' })}>Marcar como quitado</Button>}
              <Button size="sm" variant="ghost" icon={FileDown} onClick={() => exportDoc(settlementDocFor(s, data), 'pdf')}>PDF</Button>
              <Button size="sm" variant="ghost" icon={ImageDown} onClick={() => exportDoc(settlementDocFor(s, data), 'png')}>Imagem</Button>
              <Button size="sm" variant="ghost" icon={RotateCcw} onClick={async () => { if (await confirmAction({ title: 'Desfazer este acerto?', text: 'Os lançamentos voltam a ficar em aberto.', confirmLabel: 'Desfazer acerto' })) update((d) => undoSettlement(d, s.id), { undo: 'Acerto desfeito' }); }}>Desfazer</Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
