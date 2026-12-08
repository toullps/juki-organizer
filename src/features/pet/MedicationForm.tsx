import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Medication } from '@/types';
import { Button, Field, Input, Modal, Notice, Select, Switch, Textarea } from '@/components/ui';
import { WeekdayPicker, ReminderEditor } from '@/components/tasks/Editors';
import { computeSchedule, plannedTotal } from '@/domain/medication';
import { combine, fmtDateTime, nowISO, today } from '@/domain/dates';
import { uid } from '@/lib/id';
import { cn } from '@/lib/cn';

type Mode = 'quantidade' | 'dias' | 'continuo' | 'termino';

export function MedicationForm({ initial, onSave, onClose }: { initial?: Medication; onSave: (m: Medication) => void; onClose: () => void }) {
  const [m, setM] = useState<Medication>(
    initial ?? { id: uid(), name: '', startDate: today(), firstTime: '19:00', schedule: { type: 'intervalo', hours: 24 }, continuous: false, durationDays: 7, prescriptionFileIds: [], doses: [] },
  );
  const [mode, setMode] = useState<Mode>(initial ? (initial.continuous ? 'continuo' : initial.totalDoses ? 'quantidade' : initial.durationDays ? 'dias' : 'termino') : 'dias');
  // Tratamento que já tinha começado antes do cadastro: doses passadas não ficam atrasadas.
  const [inProgress, setInProgress] = useState(initial ? !!initial.trackedFrom : true);
  const startedBefore = !!m.startDate && !!m.firstTime && combine(m.startDate, m.firstTime) < nowISO();
  const [more, setMore] = useState(!!initial && !!(initial.dose || initial.instructions || initial.route));
  const set = (p: Partial<Medication>) => setM((x) => ({ ...x, ...p }));
  const intervalPreset = m.schedule.type === 'intervalo' ? ([6, 8, 12, 24, 48, 72, 168].includes(m.schedule.hours) ? String(m.schedule.hours) : 'outro') : 'dias';
  const [customHours, setCustomHours] = useState(m.schedule.type === 'intervalo' && intervalPreset === 'outro' ? m.schedule.hours : 36);

  const final: Medication = useMemo(() => {
    const base = { ...m, continuous: mode === 'continuo' };
    base.trackedFrom = startedBefore && inProgress ? (initial?.trackedFrom ?? nowISO()) : undefined;
    if (mode !== 'quantidade') base.totalDoses = undefined;
    if (mode !== 'dias') base.durationDays = undefined;
    if (mode !== 'termino' && mode !== 'continuo') base.endDate = mode === 'quantidade' || mode === 'dias' ? base.endDate : undefined;
    return base;
  }, [m, mode, startedBefore, inProgress, initial?.trackedFrom]);
  const preview = useMemo(() => (final.name || true) ? computeSchedule(final).slice(0, 4) : [], [final]);
  const total = plannedTotal(final);
  const valid = m.name.trim() && m.startDate && m.firstTime && (m.schedule.type === 'intervalo' ? m.schedule.hours > 0 : m.schedule.weekdays.length > 0) && (mode !== 'termino' || !!m.endDate);
  const chip = (on: boolean) => cn('h-9 rounded-xl border px-3 text-sm font-medium', on ? 'border-transparent bg-accent-50 text-accent-ink' : 'border-line text-muted');

  return (
    <Modal open onClose={onClose} size="lg" title={initial ? 'Editar medicamento' : 'Novo medicamento'} description="Preencha o básico agora. Os detalhes podem ser completados depois."
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" disabled={!valid} onClick={() => { onSave({ ...final, name: final.name.trim() }); onClose(); }}>Salvar</Button></>}>
      <div className="flex flex-col gap-4">
        <Field label="Nome do medicamento"><Input value={m.name} onChange={(e) => set({ name: e.target.value })} placeholder="Como está na receita" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data de início"><Input type="date" value={m.startDate} onChange={(e) => set({ startDate: e.target.value })} /></Field>
          <Field label="Horário da 1ª administração"><Input type="time" value={m.firstTime} onChange={(e) => set({ firstTime: e.target.value })} /></Field>
        </div>
        {startedBefore && (
          <Switch
            checked={inProgress}
            onChange={setInProgress}
            label="O tratamento já tinha começado antes de cadastrar"
            description={inProgress ? 'As doses que já passaram contam como feitas e não aparecem como atrasadas. Você só confirma as próximas.' : 'Cada dose que já passou vai pedir revisão (dada ou não dada).'}
          />
        )}
        <Field label="Frequência">
          <Select value={intervalPreset} onChange={(e) => {
            const v = e.target.value;
            if (v === 'dias') set({ schedule: { type: 'dias_semana', weekdays: [1, 3, 5] } });
            else if (v === 'outro') set({ schedule: { type: 'intervalo', hours: customHours } });
            else set({ schedule: { type: 'intervalo', hours: Number(v) } });
          }}>
            <option value="24">A cada 24 horas (uma vez por dia)</option>
            <option value="12">A cada 12 horas</option>
            <option value="8">A cada 8 horas</option>
            <option value="6">A cada 6 horas</option>
            <option value="48">A cada 48 horas</option>
            <option value="72">A cada 72 horas</option>
            <option value="168">Uma vez por semana</option>
            <option value="dias">Dias específicos da semana</option>
            <option value="outro">Outro intervalo em horas</option>
          </Select>
        </Field>
        {intervalPreset === 'outro' && (
          <label className="flex items-center gap-2 text-sm text-muted">A cada <Input type="number" min={1} value={customHours} onChange={(e) => { const h = Math.max(1, Number(e.target.value) || 1); setCustomHours(h); set({ schedule: { type: 'intervalo', hours: h } }); }} className="w-24" /> horas</label>
        )}
        {m.schedule.type === 'dias_semana' && <WeekdayPicker value={m.schedule.weekdays} onChange={(w) => set({ schedule: { type: 'dias_semana', weekdays: w } })} />}

        <Field group label="Duração">
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={chip(mode === 'dias')} onClick={() => setMode('dias')}>Por dias</button>
            <button type="button" className={chip(mode === 'quantidade')} onClick={() => setMode('quantidade')}>Por nº de aplicações</button>
            <button type="button" className={chip(mode === 'termino')} onClick={() => setMode('termino')}>Até uma data</button>
            <button type="button" className={chip(mode === 'continuo')} onClick={() => setMode('continuo')}>Contínuo</button>
          </div>
        </Field>
        {mode === 'dias' && <label className="flex items-center gap-2 text-sm text-muted">Durante <Input type="number" min={1} value={m.durationDays ?? ''} onChange={(e) => set({ durationDays: Number(e.target.value) || undefined })} className="w-24" /> dias</label>}
        {mode === 'quantidade' && <label className="flex items-center gap-2 text-sm text-muted">Total de <Input type="number" min={1} value={m.totalDoses ?? ''} onChange={(e) => set({ totalDoses: Number(e.target.value) || undefined })} className="w-24" /> administrações</label>}
        {mode === 'termino' && <Field label="Data de término"><Input type="date" value={m.endDate ?? ''} onChange={(e) => set({ endDate: e.target.value || undefined })} /></Field>}

        <Notice tone="accent">
          <div className="font-medium">Prévia calculada</div>
          {preview.length ? (
            <ul className="mt-1">
              {preview.map((s) => <li key={s.index}>{s.index + 1}ª: {fmtDateTime(s.scheduledAt)}</li>)}
            </ul>
          ) : <span>Preencha a frequência.</span>}
          <div className="mt-1">{mode === 'continuo' ? 'Tratamento contínuo, sem data final.' : total ? `Total previsto: ${total} administrações.` : ''}</div>
        </Notice>

        <button type="button" onClick={() => setMore((x) => !x)} className="flex items-center gap-2 text-sm font-medium text-accent-ink" aria-expanded={more}>
          <ChevronDown className={cn('size-4 transition-transform', more && 'rotate-180')} /> Detalhes opcionais
        </button>
        {more && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-3">
              <Field label="Dose" optional><Input value={m.dose ?? ''} onChange={(e) => set({ dose: e.target.value || undefined })} placeholder="Conforme receita" /></Field>
              <Field label="Unidade" optional><Input value={m.unit ?? ''} onChange={(e) => set({ unit: e.target.value || undefined })} placeholder="ml, comp." /></Field>
              <Field label="Via" optional><Input value={m.route ?? ''} onChange={(e) => set({ route: e.target.value || undefined })} placeholder="Oral" /></Field>
            </div>
            <Field label="Instruções do veterinário" optional hint="Ex.: o que fazer se esquecer uma dose. O app não dá orientações médicas."><Textarea value={m.instructions ?? ''} onChange={(e) => set({ instructions: e.target.value || undefined })} /></Field>
            {mode !== 'termino' && mode !== 'continuo' && <Field label="Data de término" optional><Input type="date" value={m.endDate ?? ''} onChange={(e) => set({ endDate: e.target.value || undefined })} /></Field>}
            <Field label="Observações" optional><Textarea value={m.notes ?? ''} onChange={(e) => set({ notes: e.target.value || undefined })} /></Field>
            <div>
              <div className="mb-2 text-sm font-medium text-ink">Lembretes</div>
              <ReminderEditor value={m.reminder ?? { offsets: [0], attention: 'importante', repeatMinutes: 15 }} onChange={(r) => set({ reminder: r })} />
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
