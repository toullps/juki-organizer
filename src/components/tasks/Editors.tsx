import { useState } from 'react';
import type { Attention, Recurrence, RecurrenceFreq, ReminderConfig } from '@/types';
import { Input, Select } from '@/components/ui';
import { WEEKDAYS_SHORT } from '@/domain/dates';
import { offsetLabel } from '@/domain/notifications';
import { cn } from '@/lib/cn';

const chip = (on: boolean) => cn('h-9 rounded-xl border px-3 text-sm font-medium transition-colors', on ? 'border-transparent bg-accent-50 text-accent-ink' : 'border-line text-muted hover:text-ink');

export function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dias da semana">
      {WEEKDAYS_SHORT.map((w, i) => {
        const on = value.includes(i);
        return (
          <button key={w} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== i) : [...value, i].sort())} className={cn(chip(on), 'w-12 px-0')}>
            {w}
          </button>
        );
      })}
    </div>
  );
}

export function RecurrenceEditor({ value, onChange }: { value?: Recurrence; onChange: (r?: Recurrence) => void }) {
  const freq = value?.freq ?? 'nenhuma';
  const set = (patch: Partial<Recurrence>) => onChange({ ...(value ?? { freq: 'diaria' }), ...patch } as Recurrence);
  const endType = value?.end?.type ?? 'nunca';
  return (
    <div className="flex flex-col gap-3">
      <Select value={freq} onChange={(e) => (e.target.value === 'nenhuma' ? onChange(undefined) : set({ freq: e.target.value as RecurrenceFreq, interval: e.target.value === 'intervalo' ? value?.interval ?? 2 : value?.interval }))} aria-label="Repetição">
        <option value="nenhuma">Não se repete</option>
        <option value="diaria">Todos os dias</option>
        <option value="dias_semana">Dias específicos da semana</option>
        <option value="semanal">Semanalmente</option>
        <option value="mensal">Mensalmente</option>
        <option value="anual">Anualmente</option>
        <option value="intervalo">Intervalo personalizado (a cada N dias)</option>
      </Select>
      {value?.freq === 'dias_semana' && <WeekdayPicker value={value.weekdays ?? []} onChange={(weekdays) => set({ weekdays })} />}
      {(value?.freq === 'intervalo' || value?.freq === 'semanal' || value?.freq === 'mensal') && (
        <label className="flex items-center gap-2 text-sm text-muted">
          A cada
          <Input type="number" min={1} value={value.interval ?? 1} onChange={(e) => set({ interval: Math.max(1, Number(e.target.value) || 1) })} className="w-20" />
          {value.freq === 'intervalo' ? 'dias' : value.freq === 'semanal' ? 'semana(s)' : 'mês(es)'}
        </label>
      )}
      {value && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          Termina
          <Select
            value={endType}
            onChange={(e) => {
              const t = e.target.value;
              set({ end: t === 'data' ? { type: 'data', date: '' } : t === 'vezes' ? { type: 'vezes', count: 10 } : { type: 'nunca' } });
            }}
            className="w-auto"
          >
            <option value="nunca">Nunca</option>
            <option value="data">Em uma data</option>
            <option value="vezes">Depois de algumas vezes</option>
          </Select>
          {value.end?.type === 'data' && <Input type="date" value={value.end.date} onChange={(e) => set({ end: { type: 'data', date: e.target.value } })} className="w-auto" aria-label="Data de término" />}
          {value.end?.type === 'vezes' && <Input type="number" min={1} value={value.end.count} onChange={(e) => set({ end: { type: 'vezes', count: Math.max(1, Number(e.target.value) || 1) } })} className="w-24" aria-label="Quantidade de vezes" />}
        </div>
      )}
    </div>
  );
}

const PRESETS = [0, 5, 15, 30, 60, 1440];

export function ReminderEditor({ value, onChange }: { value?: ReminderConfig; onChange: (r?: ReminderConfig) => void }) {
  const [custom, setCustom] = useState('');
  const [unit, setUnit] = useState<'min' | 'h' | 'd'>('min');
  const offsets = value?.offsets ?? [];
  const set = (patch: Partial<ReminderConfig>) => {
    const next = { offsets, attention: 'informativo' as Attention, ...value, ...patch };
    onChange(next.offsets.length ? next : undefined);
  };
  const toggle = (o: number) => set({ offsets: offsets.includes(o) ? offsets.filter((x) => x !== o) : [...offsets, o].sort((a, b) => a - b) });
  const extra = offsets.filter((o) => !PRESETS.includes(o));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5">
        {[...PRESETS, ...extra].map((o) => (
          <button key={o} type="button" aria-pressed={offsets.includes(o)} onClick={() => toggle(o)} className={chip(offsets.includes(o))}>
            {offsetLabel(o)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        Personalizado:
        <Input type="number" min={1} value={custom} onChange={(e) => setCustom(e.target.value)} className="w-20" aria-label="Antecedência personalizada" />
        <Select value={unit} onChange={(e) => setUnit(e.target.value as 'min')} className="w-auto">
          <option value="min">minutos</option>
          <option value="h">horas</option>
          <option value="d">dias</option>
        </Select>
        <button
          type="button"
          className={chip(false)}
          onClick={() => {
            const n = Number(custom);
            if (!n) return;
            const mins = unit === 'min' ? n : unit === 'h' ? n * 60 : n * 1440;
            if (!offsets.includes(mins)) set({ offsets: [...offsets, mins].sort((a, b) => a - b) });
            setCustom('');
          }}
        >
          Adicionar
        </button>
      </div>
      {offsets.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted">Nível de atenção</span>
            <Select value={value?.attention ?? 'informativo'} onChange={(e) => set({ attention: e.target.value as Attention })}>
              <option value="informativo">Informativo</option>
              <option value="importante">Importante</option>
              <option value="urgente">Urgente</option>
            </Select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted">Se eu não confirmar</span>
            <Select value={value?.repeatMinutes ?? 0} onChange={(e) => set({ repeatMinutes: Number(e.target.value) || undefined })}>
              <option value={0}>Não repetir</option>
              <option value={5}>Lembrar de novo em 5 min</option>
              <option value={10}>Lembrar de novo em 10 min</option>
              <option value={15}>Lembrar de novo em 15 min</option>
              <option value={30}>Lembrar de novo em 30 min</option>
            </Select>
          </label>
        </div>
      )}
    </div>
  );
}
