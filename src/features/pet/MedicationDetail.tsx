import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, Archive, ArrowLeft, Check, CheckCircle2, Clock, Pencil, PawPrint, RotateCcw, Trash2, XCircle, ClipboardList, History } from 'lucide-react';
import type { Medication } from '@/types';
import { useApp } from '@/state/store';
import { recordDose, removeDose } from '@/state/actions';
import { summarize, describeSchedule, type DoseSlotView } from '@/domain/medication';
import { fmtDateTime, nowISO, relativeDayLabel, timeUntil } from '@/domain/dates';
import { Button, Card, CardHeader, Empty, Field, Input, Modal, Notice, PageHeader, ProgressRing, StatCard, Tag, Textarea, confirmAction } from '@/components/ui';
import { Attachments } from '@/components/files/Attachments';
import { MedicationForm } from './MedicationForm';
import { useNow } from '@/lib/hooks';
import { cn } from '@/lib/cn';

const STATUS: Record<string, { label: string; tone: 'ok' | 'warn' | 'accent' | 'neutral' | 'danger' }> = {
  administrada: { label: 'Administrada', tone: 'ok' },
  nao_administrada: { label: 'Não administrada', tone: 'neutral' },
  anterior: { label: 'Antes do cadastro', tone: 'neutral' },
  revisao: { label: 'Precisa de revisão', tone: 'warn' },
  agora: { label: 'Agora', tone: 'accent' },
  futura: { label: 'Prevista', tone: 'neutral' },
};

/** Janela de confirmação: a dose só é marcada quando a pessoa confirma aqui. */
export function DoseDialog({ med, slot, onClose }: { med: Medication; slot: DoseSlotView; onClose: () => void }) {
  const { update } = useApp();
  const now = nowISO();
  const [when, setWhen] = useState(slot.record?.givenAt ?? (slot.scheduledAt > now ? slot.scheduledAt : now));
  const [note, setNote] = useState(slot.record?.note ?? '');
  const late = slot.status === 'revisao';
  return (
    <Modal open onClose={onClose} title={slot.record ? 'Corrigir registro' : 'Marcar como administrado'} description={`${med.name} · dose ${slot.index + 1} prevista para ${fmtDateTime(slot.scheduledAt)}`} size="sm"
      footer={
        <>
          {slot.record && (
            <Button variant="ghost" icon={RotateCcw} onClick={() => { update((d) => removeDose(d, med.id, slot.index), { undo: 'Registro removido' }); onClose(); }}>Remover registro</Button>
          )}
          <Button icon={XCircle} onClick={() => { update((d) => recordDose(d, med.id, slot.index, slot.scheduledAt, 'nao_administrada', undefined, note || undefined), { undo: 'Registrada como não administrada' }); onClose(); }}>Não foi administrada</Button>
          <Button variant="primary" icon={Check} onClick={() => { update((d) => recordDose(d, med.id, slot.index, slot.scheduledAt, 'administrada', when, note || undefined), { undo: 'Administração registrada' }); onClose(); }}>Confirmar administração</Button>
        </>
      }>
      <div className="flex flex-col gap-4">
        {late && med.instructions && (
          <Notice tone="warn" icon={AlertCircle}>
            <div className="font-medium">Instruções registradas pelo veterinário</div>
            <div>{med.instructions}</div>
          </Notice>
        )}
        {late && !med.instructions && <Notice tone="warn" icon={AlertCircle}>Essa dose passou do horário. Em caso de dúvida, consulte o responsável veterinário antes de administrar.</Notice>}
        <Field label="Data e horário reais da administração" hint="Se foi em outro horário, ajuste aqui.">
          <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </Field>
        <Field label="Observação" optional><Textarea value={note} onChange={(e) => setNote(e.target.value)} className="min-h-16" /></Field>
        <p className="text-xs text-muted">A programação das próximas doses não muda. O app não ajusta doses nem dá orientação médica.</p>
      </div>
    </Modal>
  );
}

export default function MedicationDetail() {
  const { id } = useParams();
  const { data, update } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const now = useNow();
  const med = data.medications.find((m) => m.id === id);
  const sum = useMemo(() => (med ? summarize(med, now) : undefined), [med, now]);
  const [dialog, setDialog] = useState<DoseSlotView | null>(null);
  const [edit, setEdit] = useState(false);
  const [showAll, setShowAll] = useState(false);

  // abrir confirmação vinda de notificação (?dose=N) — nunca marca automaticamente
  useEffect(() => {
    const dose = params.get('dose');
    if (dose && sum) {
      const s = sum.slots.find((x) => x.index === Number(dose));
      if (s) setDialog(s);
      setParams((p) => { p.delete('dose'); return p; }, { replace: true });
    }
  }, [params, sum, setParams]);

  if (!med || !sum) return <Empty title="Medicamento não encontrado" action={<Link to="/shoyo/medicamentos" className="text-accent-ink underline">Voltar</Link>} />;

  const history = [...med.doses].sort((a, b) => b.index - a.index);
  const visibleSlots = showAll ? sum.slots : sum.slots.filter((s) => s.status !== 'futura').slice(-6).concat(sum.slots.filter((s) => s.status === 'futura').slice(0, 6));

  return (
    <div className="anim-in">
      <Link to="/shoyo/medicamentos" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" />Medicamentos do {data.pet.name}</Link>
      <PageHeader title={med.name} icon={PawPrint} subtitle={`${describeSchedule(med)}${med.dose ? ` · ${med.dose}${med.unit ? ' ' + med.unit : ''}` : ''}${med.route ? ` · ${med.route}` : ''}`}
        actions={<><Button icon={Pencil} onClick={() => setEdit(true)}>Editar</Button></>} />
      {med.demo && <div className="-mt-3 mb-4"><Tag tone="info">exemplo fictício</Tag></div>}

      {sum.needsReview.length > 0 && (
        <Notice tone="warn" icon={AlertCircle} className="mb-5">
          <div className="font-medium">{sum.needsReview.length === 1 ? 'Uma dose precisa de revisão' : `${sum.needsReview.length} doses precisam de revisão`}</div>
          <div>A programação não foi deslocada. Registre se a dose foi dada em outro horário ou se não foi administrada.{med.instructions ? ' Veja as instruções do veterinário abaixo.' : ''}</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {sum.needsReview.map((s) => <Button key={s.index} size="sm" onClick={() => setDialog(s)}>Revisar dose de {fmtDateTime(s.scheduledAt)}</Button>)}
          </div>
        </Notice>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Próxima administração" value={sum.next ? relativeDayLabel(sum.next.scheduledAt.slice(0, 10)) : sum.finished ? 'Concluído' : '—'} hint={sum.next ? `${timeUntil(sum.next.scheduledAt, now)}` : undefined} icon={Clock} />
        <StatCard label="Horário" value={sum.next ? sum.next.scheduledAt.slice(11) : '—'} hint={sum.next ? `Dose ${sum.next.index + 1}${sum.total ? ` de ${sum.total}` : ''}` : undefined} icon={Clock} tone="info" />
        <StatCard label="Já administradas" value={sum.given} hint={[sum.before ? `+ ${sum.before} antes do cadastro` : '', sum.skipped ? `${sum.skipped} não administrada(s)` : ''].filter(Boolean).join(' · ') || undefined} icon={CheckCircle2} tone="ok" />
        <StatCard label="Restantes" value={sum.remaining ?? 'Contínuo'} hint={sum.total ? `Total previsto: ${sum.total}` : 'Sem data final'} icon={ClipboardList} tone="warn" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          {sum.next && (
            <Card className="p-5">
              <div className="flex flex-wrap items-center gap-4">
                {sum.progress !== undefined && <ProgressRing value={sum.progress} size={64} stroke={6} label="Progresso do tratamento">{Math.round(sum.progress * 100)}%</ProgressRing>}
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-muted">{sum.next.status === 'agora' ? 'Está na hora' : 'Próxima dose'}</div>
                  <div className="text-xl font-semibold text-ink">{fmtDateTime(sum.next.scheduledAt)}</div>
                </div>
                <Button variant="primary" size="lg" icon={Check} onClick={() => setDialog(sum.next!)}>Marcar como administrado</Button>
              </div>
            </Card>
          )}
          <Card>
            <CardHeader title="Programação" subtitle={showAll ? 'Todas as doses calculadas' : 'Últimas e próximas doses'} action={<Button size="sm" variant="ghost" onClick={() => setShowAll((x) => !x)}>{showAll ? 'Resumir' : 'Ver todas'}</Button>} />
            <ol className="px-3 pb-3">
              {visibleSlots.map((s) => (
                <li key={s.index}>
                  <button type="button" onClick={() => setDialog(s)} className={cn('flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-sunken', s.status === 'agora' && 'bg-accent-50')}>
                    <span className="w-9 shrink-0 text-center text-xs font-semibold text-muted">{s.index + 1}ª</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-ink">{fmtDateTime(s.scheduledAt)}</span>
                      {s.record?.givenAt && s.record.givenAt !== s.scheduledAt && <span className="block text-xs text-muted">Dada em {fmtDateTime(s.record.givenAt)}</span>}
                      {s.record?.note && <span className="block text-xs text-muted">{s.record.note}</span>}
                    </span>
                    <Tag tone={STATUS[s.status].tone}>{STATUS[s.status].label}</Tag>
                  </button>
                </li>
              ))}
            </ol>
            {!med.continuous && <p className="px-5 pb-4 text-xs text-muted">Toque em uma dose para registrar, corrigir ou remover o registro.</p>}
          </Card>
        </div>
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader title="Instruções" />
            <div className="px-5 pb-5 text-sm leading-relaxed text-ink">{med.instructions || <span className="text-muted">Nenhuma instrução registrada. Adicione as orientações do veterinário em Editar.</span>}</div>
            {med.notes && <div className="border-t border-line px-5 py-3 text-sm text-muted">{med.notes}</div>}
          </Card>
          <Card>
            <CardHeader title="Histórico de administrações" icon={History} />
            <ol className="px-5 pb-4">
              {history.length === 0 && <p className="text-sm text-muted">Nenhum registro ainda.</p>}
              {history.slice(0, 12).map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
                  <span className="text-ink">{d.index + 1}ª dose</span>
                  <span className="text-muted">{d.status === 'administrada' ? fmtDateTime(d.givenAt) : 'não administrada'}</span>
                </li>
              ))}
            </ol>
          </Card>
          <Card className="p-5">
            <Attachments title="Receita e prescrição" ids={med.prescriptionFileIds} owner={{ kind: 'medication', id: med.id }} onChange={(ids) => update((d) => { const x = d.medications.find((y) => y.id === med.id); if (x) x.prescriptionFileIds = ids; })} />
          </Card>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={Archive} onClick={() => update((d) => { const x = d.medications.find((y) => y.id === med.id); if (x) x.archived = !x.archived; }, { undo: med.archived ? 'Tratamento reativado' : 'Tratamento arquivado' })}>{med.archived ? 'Reativar' : 'Arquivar tratamento'}</Button>
            <Button size="sm" variant="danger" icon={Trash2} onClick={async () => {
              if (!(await confirmAction({ title: 'Excluir medicamento?', text: 'O histórico de administrações também será excluído. Para guardar o histórico, prefira arquivar.', confirmLabel: 'Excluir', danger: true }))) return;
              navigate('/shoyo/medicamentos');
              update((d) => { d.medications = d.medications.filter((x) => x.id !== med.id); }, { undo: 'Medicamento excluído' });
            }}>Excluir</Button>
          </div>
        </div>
      </div>
      {dialog && <DoseDialog med={med} slot={dialog} onClose={() => setDialog(null)} />}
      {edit && <MedicationForm initial={med} onClose={() => setEdit(false)} onSave={(m) => update((d) => { const i = d.medications.findIndex((x) => x.id === m.id); if (i >= 0) d.medications[i] = m; }, { toast: 'Medicamento atualizado' })} />}
    </div>
  );
}
