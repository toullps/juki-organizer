import * as A from '../core/actions';
import { TONE_NAMES } from '../core/category';
import { addDays, longDay, range, weekStart, WEEKDAYS, weekday } from '../core/dates';
import { habitCounts, habitDue, habits, logOf } from '../core/items';
import { get, type Habit } from '../core/model';
import { describeRule } from '../core/recurrence';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { usePatch, useUi } from '../app/ui';
import { faceOf, families, GOTH_NAMES, habitFacts, habitTone } from '../core/meter';
import { AutoText, Button, Field, Icon, Pick, Sheet } from '../ui/kit';
import { HABIT_ICONS, lookOf } from '../ui/look-habit';
import { RuleEditor, TimesBox } from './parts';
import { canTime } from '../core/timing';
import { Mandar } from './Mandar';

export function HabitSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const db = useDb();
  const store = useStore();
  const patch = usePatch();
  const ui = useUi();
  const { today } = useNow();
  const { areas, palette } = useSettings(), goth = palette === 'gotico';
  const h = get(db, 'habit', id);
  if (!h) return null;
  const save = (f: Partial<Habit>, m?: string) => patch('habit', id, f, m);
  const fam = families(habits(db).filter((x) => !x.paused)).find((f) => f.parts.length > 1 && f.parts.some((x) => x.id === id)), face = fam ? faceOf(fam) : h;
  /** Cor e desenho valem para todas as horas do mesmo hábito. */
  const paint = (f: Partial<Habit>) => store.run((d) => (fam?.parts ?? [h]).flatMap((x) => { const r = get(d, 'habit', x.id); return r ? [{ ...r, ...f }] : []; }));
  const from = addDays(weekStart(today), -21);
  const days = range(from, addDays(weekStart(today), 6));
  const done = days.filter((d) => habitCounts(logOf(db, id, d))).length;
  const tone = habitTone(face, goth);
  const facts = habitFacts(db, h, today), row = facts.row;
  const numbers: [string, string][] = [[String(facts.month), 'neste mês'], [String(facts.total), 'ao todo'], [String(row), 'em sequência'], [String(facts.best), 'maior sequência']];
  const resting = logOf(db, id, today)?.level === 'rest';
  return (
    <Sheet title="Hábito" onClose={onClose}>
      <div className="stack">
        {fam && <Pick label="Hora do dia" value={id} options={fam.parts.map((x, i) => [x.id, fam.whens[i]] as const)} onPick={(to) => to && ui.habit(to)} />}
        <AutoText className="big" aria-label="Nome" required value={h.name} onSave={(name) => save({ name })} />
        <div className="meter-facts">{numbers.map(([n, t]) => <p key={t}><b>{n}</b><small>{t}</small></p>)}</div>
        <Field label="Versão mínima" hint="O menor jeito de fazer. Conta igual.">{(x) => <AutoText id={x} placeholder="Ex.: 30 segundos" value={h.minimum ?? ''} onSave={(v) => save({ minimum: v.trim() || undefined })} />}</Field>
        <Field label="Depois de quê" hint="Junta com algo que você já faz">{(x) => <AutoText id={x} placeholder="Ex.: do café" value={h.after ?? ''} onSave={(v) => save({ after: v.trim() || undefined })} />}</Field>
        <div>
          <h3>{done === 0 ? 'Últimas 4 semanas' : done === 1 ? '1 vez nas últimas 4 semanas' : `${done} vezes nas últimas 4 semanas`}</h3>
          <div className={`dots m${tone}`}>
            {WEEKDAYS.map((w) => <span key={w} aria-hidden="true">{w[0]}</span>)}
            {days.map((d) => {
              const log = logOf(db, id, d);
              const on = habitCounts(log);
              return <button type="button" key={d} disabled={d > today} className={`${on ? 'on' : ''} ${log?.level === 'rest' ? 'rest' : ''} ${habitDue(h, d) ? 'due' : ''}`} aria-pressed={on} aria-label={`${longDay(d)}${on ? ', feito' : ''}`} style={weekday(d) === 0 ? { gridColumnStart: 1 } : undefined} onClick={() => store.run((x, c) => A.setHabit(x, c, h, d, on ? 'none' : 'full'), on ? 'Desmarcado' : 'Marcado')}>{Number(d.slice(8))}</button>;
            })}
          </div>
          <p className="fine">Toque em um dia passado para registrar depois.</p>
        </div>
        <div className="actions">
          <Button onClick={() => store.run((x, c) => A.setHabit(x, c, h, today, resting ? 'none' : 'rest'), resting ? 'Hábito de volta para hoje' : 'Hoje é descanso')}>{resting ? 'Tirar o descanso' : 'Hoje é descanso'}</Button>
          <Button onClick={() => save({ paused: !h.paused }, h.paused ? 'Hábito retomado' : 'Hábito em pausa. O histórico fica.')}>{h.paused ? 'Retomar' : 'Pausar'}</Button>
          {row > 1 && <Mandar label="Mandar conquista" card={() => ({ type: 'win', title: h.name, sub: `${row} ${h.rule.freq === 'day' && h.rule.every === 1 ? 'dias seguidos' : 'vezes seguidas'}` })} />}
        </div>
        <Field label="Cor">{() => <div className="paints start tones">{(goth ? GOTH_NAMES : TONE_NAMES).map((n, t) => <button type="button" key={t} className={`m${t}`} aria-label={n} aria-pressed={tone === t} onClick={() => paint({ tone: t })} />)}</div>}</Field>
        <Field label="Desenho">{() => <div className={`habit-icons m${tone}`} role="group" aria-label="Desenho">{HABIT_ICONS.map(([id, n]) => <button type="button" key={id} aria-label={n} title={n} aria-pressed={lookOf(face) === id} onClick={() => paint({ icon: id })}><Icon name={id} /></button>)}</div>}</Field>
        {canTime(h) && <TimesBox of={h} itemKey={h.id} name={h.name} />}
        <details>
          <summary>Mais opções</summary>
          <div className="stack">
            <Field label={`Repete ${describeRule(h.rule)}`}>{() => <RuleEditor required rule={h.rule} start={h.start} onChange={(rule) => rule && save({ rule })} />}</Field>
            <div className="two">
              <Field label="Quantidade por dia">{(x) => <input id={x} type="number" min={0} max={999} value={h.target ?? ''} onChange={(e) => save({ target: Number(e.target.value) > 0 ? Number(e.target.value) : undefined })} />}</Field>
              <Field label="Medida">{(x) => <AutoText id={x} placeholder="copos, minutos" value={h.unit ?? ''} onSave={(v) => save({ unit: v.trim() || undefined })} />}</Field>
            </div>
            <div className="two">
              <Field label="Horário">{(x) => <input id={x} type="time" value={h.time ?? ''} onChange={(e) => save({ time: e.target.value || undefined })} />}</Field>
              <Field label="Rotina" hint="Junta hábitos com o mesmo nome">{(x) => <AutoText id={x} placeholder="Ex.: manhã" value={h.routine ?? ''} onSave={(v) => save({ routine: v.trim() || undefined })} />}</Field>
            </div>
            <Field label="Área">{() => <Pick label="Área" clearable value={h.area} options={areas.map((a) => [a, a] as const)} onPick={(area) => save({ area })} />}</Field>
            <div className="actions quiet"><Button kind="text" onClick={() => { store.run((_, c) => A.remove(c, h), 'Hábito apagado'); onClose(); }}>Apagar</Button></div>
          </div>
        </details>
      </div>
    </Sheet>
  );
}
