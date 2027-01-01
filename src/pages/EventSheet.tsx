import * as A from '../core/actions';
import { guessArea, usedAreas } from '../core/category';
import { addDays, daysBetween, niceTime, relativeDay } from '../core/dates';
import { eventCard, instant } from '../core/us';
import { lastDay } from '../core/items';
import { get, isApart, type CalEvent } from '../core/model';
import { describeRule } from '../core/recurrence';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { usePatch } from '../app/ui';
import { AutoText, Button, DateInput, Field, Pick, Sheet, Toggle } from '../ui/kit';
import { RemindField, RuleEditor } from './parts';
import { Mandar } from './Mandar';
import { VerJunto } from './UsJuntos';

export function EventSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const store = useStore();
  const patch = usePatch();
  const db = useDb();
  const e = get(db, 'event', id);
  const { remind } = useSettings();
  const { today } = useNow();
  if (!e) return null;
  const save = (f: Partial<CalEvent>) => patch('event', id, f);
  return (
    <Sheet title={e.block ? 'Período reservado' : 'Compromisso'} onClose={onClose}>
      <div className="stack">
        <AutoText className="big" aria-label="Título" required value={e.title} onSave={(title) => save({ title })} />
        <div className="two">
          <Field label={e.rule || e.endDate ? 'Primeiro dia' : 'Dia'}>{(x) => <DateInput id={x} value={e.date} onPick={(date) => date && save({ date, endDate: lastDay(e) !== e.date ? addDays(date, daysBetween(e.date, lastDay(e)!)) : undefined })} />}</Field>
          {!e.rule && <Field label="Até que dia vai">{(x) => <DateInput id={x} min={e.date} value={e.endDate ?? ''} onPick={(d) => save({ endDate: d > e.date ? d : undefined })} />}</Field>}
        </div>
        <div className="two">
          <Field label="Começa">{(x) => <input id={x} type="time" value={e.time ?? ''} onChange={(v) => save({ time: v.target.value || undefined })} />}</Field>
          <Field label="Termina">{(x) => <input id={x} type="time" min={e.time} value={e.endTime ?? ''} onChange={(v) => save({ endTime: v.target.value || undefined })} />}</Field>
        </div>
        {e.time && !e.block && <RemindField value={e.remind} standard={remind.before} onPick={(r) => save({ remind: r })} />}
        {!isApart(e.area) && <Field label="Área">{() => <Pick label="Área" clearable value={e.area ?? guessArea(db, e.title)} options={usedAreas(db).map((a) => [a, a] as const)} onPick={(area) => save({ area })} />}</Field>}
        <details>
          <summary>Mais opções</summary>
          <div className="stack">
            <Field label={e.rule ? `Repete ${describeRule(e.rule)}` : 'Repetir'}>{() => <RuleEditor rule={e.rule} start={e.date} onChange={(rule) => save({ rule, endDate: undefined })} />}</Field>
            <Toggle label="Reservar este período" hint="O app não sugere tarefas nesse horário" on={!!e.block} onChange={(block) => save({ block })} />
            <Field label="Anotação">{(x) => <AutoText id={x} multiline value={e.note ?? ''} onSave={(note) => save({ note: note || undefined })} />}</Field>
          </div>
        </details>
        <div className="actions quiet">{!e.block && <Mandar card={(note) => eventCard(e, [relativeDay(e.date, today), e.time && niceTime(e.time)].filter(Boolean).join(', '), note, undefined, isApart(e.area))} note={e.note ? 'a anotação' : undefined} />}{!e.block && e.time && !e.rule && !e.id.startsWith('us:') && e.date >= today && <VerJunto draft={{ title: e.title, start: instant(e.date, e.time) }} />}<Button kind="text" onClick={() => { store.run((_, c) => A.remove(c, e), 'Compromisso apagado'); onClose(); }}>Apagar</Button></div>
      </div>
    </Sheet>
  );
}
