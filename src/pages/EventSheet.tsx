import * as A from '../core/actions';
import { get, type CalEvent } from '../core/model';
import { describeRule } from '../core/recurrence';
import { useDb, useSettings, useStore } from '../app/store';
import { usePatch } from '../app/ui';
import { AutoText, Button, DateInput, Field, Sheet, Toggle } from '../ui/kit';
import { RemindField, RuleEditor } from './parts';

export function EventSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const store = useStore();
  const patch = usePatch();
  const e = get(useDb(), 'event', id);
  const { remind } = useSettings();
  if (!e) return null;
  const save = (f: Partial<CalEvent>) => patch('event', id, f);
  return (
    <Sheet title={e.block ? 'Período reservado' : 'Compromisso'} onClose={onClose}>
      <div className="stack">
        <AutoText className="big" aria-label="Título" required value={e.title} onSave={(title) => save({ title })} />
        <Field label={e.rule ? 'Primeiro dia' : 'Dia'}>{(x) => <DateInput id={x} value={e.date} onPick={(date) => date && save({ date })} />}</Field>
        <div className="two">
          <Field label="Começa">{(x) => <input id={x} type="time" value={e.time ?? ''} onChange={(v) => save({ time: v.target.value || undefined })} />}</Field>
          <Field label="Termina">{(x) => <input id={x} type="time" min={e.time} value={e.endTime ?? ''} onChange={(v) => save({ endTime: v.target.value || undefined })} />}</Field>
        </div>
        {e.time && !e.block && <RemindField value={e.remind} standard={remind.before} onPick={(r) => save({ remind: r })} />}
        <details>
          <summary>Mais opções</summary>
          <div className="stack">
            <Field label={e.rule ? `Repete ${describeRule(e.rule)}` : 'Repetir'}>{() => <RuleEditor rule={e.rule} start={e.date} onChange={(rule) => save({ rule })} />}</Field>
            <Toggle label="Reservar este período" hint="O app não sugere tarefas nesse horário" on={!!e.block} onChange={(block) => save({ block })} />
            <Field label="Anotação">{(x) => <AutoText id={x} multiline value={e.note ?? ''} onSave={(note) => save({ note: note || undefined })} />}</Field>
          </div>
        </details>
        <div className="actions quiet"><Button kind="text" onClick={() => { store.run((_, c) => A.remove(c, e), 'Compromisso apagado'); onClose(); }}>Apagar</Button></div>
      </div>
    </Sheet>
  );
}
