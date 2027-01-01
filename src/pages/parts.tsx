import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import * as A from '../core/actions';
import { niceTime, relativeDay, shortDay, weekday, WEEKDAYS, type Day } from '../core/dates';
import { counted, blockers, habitCounts, logOf, nextStep, type TaskItem } from '../core/items';
import { afterText, ago, lastDone } from '../core/daily';
import { average, clearTimes, clockOf, dropTimer, elapsed, finishTimer, learning, sayTime, startTimer, timesOf, TOO_LONG, withTimer, type Timed } from '../core/timing';
import { nextOccurrence } from '../core/recurrence';
import type { Freq, Habit, Remind, Rule, Step } from '../core/model';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { AutoText, Button, Check, DateInput, Field, Icon, Pick } from '../ui/kit';

export function useTaskActions() {
  const store = useStore();
  const game = useSettings().game;
  return {
    toggle: (i: TaskItem) => i.done
      ? store.run((db, c) => A.reopenTask(db, c, i), 'Tarefa reaberta')
      : store.run((db, c) => withTimer(db, c, i.task.id, A.completeTask(db, c, i)), game ? `Feito! ${i.task.title}` : 'Feito!'),
    move: (i: TaskItem, to: Day | undefined, today: Day) => store.run((db, c) => A.moveItem(db, c, i, to), to ? `Foi para ${relativeDay(to, today)}` : i.occ ? 'Pulada só desta vez' : 'Ficou sem data'),
    retime: (i: TaskItem, time: string | undefined) => store.run((db, c) => A.retimeItem(db, c, i, time), time && time !== i.task.time ? `Só desta vez às ${niceTime(time)}` : 'Horário de sempre'),
  };
}
/** Aparece nas primeiras vezes, até o app saber quanto aquilo costuma levar. */
export function TimeButton({ of, itemKey, date, name, always, icon }: { of: Timed; itemKey: string; date: Day; name: string; always?: boolean; icon?: boolean }) {
  const store = useStore();
  const { timer } = useSettings();
  if (timer?.of === of.id) return <small className="timing">contando</small>;
  if (timer || (!always && !learning(of))) return null;
  return <Button kind={always ? 'plain' : 'text'} className={always ? '' : 'mini'} aria-label={`Medir o tempo de ${name}`} onClick={() => store.run((d, c) => startTimer(d, c, of.id, itemKey, date), 'Contando o tempo')} title={icon ? 'medir tempo' : undefined}>{icon ? <Icon name="timer" /> : always ? 'Medir agora' : 'medir tempo'}</Button>;
}
/** Cor da etiqueta: sempre a mesma para o mesmo nome. */
export const tone = (name: string) => `t${[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 5}`;
export function TaskRow({ item, showDay, star, tag, last, timed, end }: { /** Uma coisa a mais no fim da linha. */ end?: ReactNode; item: TaskItem; showDay?: boolean; star?: boolean; tag?: boolean; last?: boolean; timed?: boolean }) {
  const db = useDb();
  const ui = useUi();
  const store = useStore();
  const { today } = useNow();
  const act = useTaskActions();
  const t = item.task;
  const closed = t.status === 'archived' || t.status === 'cancelled';
  const wait = item.done ? undefined : blockers(db, t)[0];
  const before = last ? lastDone(db, t) : undefined;
  const facts = [
    t.status === 'doing' && !item.done && 'em andamento',
    showDay && item.day && relativeDay(item.day, today),
    item.time && niceTime(item.time),
    t.deadline && !item.done && `prazo ${relativeDay(t.deadline, today)}`,
    t.minutes && `${t.times?.length ? 'costuma levar ' : ''}${t.minutes} min`,
    wait && `depois de "${wait.title}"`,
    t.status === 'cancelled' && 'cancelada',
    before && !item.done && `última vez ${ago(before, today)}`,
  ].filter(Boolean).join(' · ');
  const project = t.projectId ? db.get(t.projectId) : undefined;
  const label = tag ? (project?.kind === 'project' ? project.name : t.area) : undefined;
  const chosen = !!star && db.get(A.dayId(today))?.kind === 'day' && (db.get(A.dayId(today)) as { priorities?: string[] }).priorities?.includes(item.key);
  return (
    <li className={`row ${item.done ? 'done' : ''}`}>
      {!closed && <Check on={item.done} label={item.done ? `Reabrir ${t.title}` : `Concluir ${t.title}`} onClick={() => act.toggle(item)} />}
      <button type="button" className="row-main flat" onClick={() => ui.task(item.key)}><b>{t.title}</b>{(label || facts) && <span>{label && <i className={`tag ${tone(label)}`}>{label}</i>}{facts && <small>{facts}</small>}</span>}</button>
      {timed && !item.done && !closed && <TimeButton of={t} itemKey={item.key} date={today} name={t.title} />}
      {star && !item.done && <Button kind="text" className="mini" aria-label={`${chosen ? 'Tirar a prioridade de' : 'Priorizar'} ${t.title}`} aria-pressed={chosen} onClick={() => store.run((d, c) => A.togglePriority(d, c, item.key))}><span className="wide-only">{chosen ? 'é prioridade' : 'priorizar'}</span><span className="phone-only"><Icon name="favorito" full={chosen} /></span></Button>}
      {end}
    </li>
  );
}
export const TaskList = ({ items, showDay, star, tag, last, timed, end }: { end?: (i: TaskItem) => ReactNode; items: TaskItem[]; showDay?: boolean; star?: boolean; tag?: boolean; last?: boolean; timed?: boolean }) => <ul className="rows">{items.map((i) => <TaskRow key={i.key} item={i} showDay={showDay} star={star} tag={tag} last={last} timed={timed} end={end?.(i)} />)}</ul>;

export function HabitRow({ habit, date }: { habit: Habit; date: Day }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const log = logOf(db, habit.id, date);
  const done = habitCounts(log);
  const amount = log?.amount ?? 0;
  const base = log?.level === 'rest' ? 'descanso' : counted(habit) ? `${amount} de ${habit.target} ${habit.unit ?? ''}` : done ? (log?.level === 'minimum' ? 'versão mínima, conta igual' : '') : habit.minimum ? `${habit.minimum} já conta` : '';
  const facts = [!done && log?.level !== 'rest' && habit.after && afterText(habit.after), base, !done && timesOf(habit).length > 0 && `costuma levar ${sayTime(average(timesOf(habit))!)}`].filter(Boolean).join(' · ');
  const set = (level: 'none' | 'minimum' | 'full') => store.run((d, c) => { const out = A.setHabit(d, c, habit, date, level, counted(habit) && level === 'full' ? habit.target : undefined); return level === 'none' ? out : withTimer(d, c, habit.id, out); }, level === 'none' ? 'Desmarcado' : 'Feito! Conta igual');
  return (
    <li className={`row ${done ? 'done' : ''}`}>
      {!counted(habit) && <Check on={done} label={done ? `Desmarcar ${habit.name}` : `Marcar ${habit.name}`} onClick={() => set(done ? 'none' : 'full')} />}
      <button type="button" className="row-main" onClick={() => ui.habit(habit.id)}><b>{habit.name}</b>{facts && <small>{facts}</small>}</button>
      {counted(habit) ? (
        <span className="count">
          <Button aria-label={`Menos ${habit.unit ?? ''} em ${habit.name}`} disabled={!amount} onClick={() => store.run((d, c) => A.setHabitAmount(d, c, habit, date, amount - 1))}>−</Button>
          <Button aria-label={`Mais ${habit.unit ?? ''} em ${habit.name}`} onClick={() => store.run((d, c) => A.setHabitAmount(d, c, habit, date, amount + 1), 'Anotado, já conta')}>+</Button>
        </span>
      ) : !done && <><TimeButton of={habit} itemKey={habit.id} date={date} name={habit.name} />{habit.minimum && <Button kind="text" className="mini" onClick={() => set('minimum')}>fiz o mínimo</Button>}</>}
    </li>
  );
}
const FREQ: [Freq | 'none', string][] = [['none', 'Não repete'], ['day', 'Dias'], ['week', 'Semanas'], ['month', 'Meses'], ['year', 'Anos']];
/** Com `onStart`, também dá para escolher o dia em que a repetição começa, no passado ou no futuro. */
export function RuleEditor({ rule, start, onChange, onStart, required }: { rule?: Rule; start: Day; onChange: (r: Rule | undefined) => void; onStart?: (d: Day) => void; required?: boolean }) {
  const days = rule?.weekdays ?? [weekday(start)];
  const first = rule && onStart ? nextOccurrence(rule, start, start) : undefined;
  return (
    <div className="stack">
      <Pick label="Repetir por" value={rule?.freq ?? 'none'} options={required ? FREQ.slice(1) : FREQ} onPick={(f) => onChange(!f || f === 'none' ? undefined : { freq: f, every: 1, weekdays: f === 'week' ? [weekday(start)] : undefined })} />
      {rule?.freq === 'week' && <div className="pick" role="group" aria-label="Dias da semana">{WEEKDAYS.map((n, d) => <button type="button" key={d} aria-pressed={days.includes(d)} aria-label={n} onClick={() => { const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort(); if (next.length) onChange({ ...rule, weekdays: next }); }}>{n.slice(0, 3)}</button>)}</div>}
      {rule && <div className="two">
        {onStart && <Field label="Começa em">{(id) => <DateInput id={id} value={start} onPick={(d) => d && onStart(d)} />}</Field>}
        <Field label="Até (opcional)">{(id) => <DateInput id={id} min={start} value={rule.until ?? ''} onPick={(d) => onChange({ ...rule, until: d || undefined })} />}</Field>
        <Field label="A cada">{(id) => <input id={id} type="number" min={1} max={99} value={rule.every} onChange={(e) => onChange({ ...rule, every: Math.max(1, Math.min(99, Number(e.target.value) || 1)) })} />}</Field>
      </div>}
      {rule && onStart && first !== start && <p className="fine">{first ? `A primeira vez cai em ${WEEKDAYS[weekday(first)]}, ${shortDay(first)}.` : 'Com essas datas, ela não acontece nenhuma vez.'}</p>}
    </div>
  );
}
export function StepsEditor({ steps, onToggle, onChange, label }: { steps: Step[]; onToggle: (id: string) => void; onChange: (s: Step[]) => void; label: string }) {
  const [text, set] = useState('');
  const add = (e: FormEvent) => { e.preventDefault(); if (!text.trim()) return; onChange([...steps, { id: crypto.randomUUID(), title: text.trim(), done: false }]); set(''); };
  return (
    <div>
      <ul className="rows">{steps.map((s, i) => (
        <li key={s.id} className={`row ${s.done ? 'done' : ''}`}>
          <Check on={s.done} label={`${s.done ? 'Reabrir' : 'Concluir'} ${s.title}`} onClick={() => onToggle(s.id)} />
          <AutoText className="bare" aria-label={`${label} ${i + 1}`} required value={s.title} onSave={(title) => onChange(steps.map((x) => (x.id === s.id ? { ...x, title } : x)))} />
          {i > 0 && <Button kind="text" className="mini" aria-label={`Subir ${s.title}`} onClick={() => onChange(steps.map((x, n) => (n === i - 1 ? s : n === i ? steps[i - 1] : x)))}>↑</Button>}
          <Button kind="text" className="mini" aria-label={`Tirar ${s.title}`} onClick={() => onChange(steps.filter((x) => x.id !== s.id))}>×</Button>
        </li>))}</ul>
      <form className="inline" onSubmit={add}><input aria-label={`Nova ${label.toLowerCase()}`} placeholder={`Nova ${label.toLowerCase()}`} value={text} onChange={(e) => set(e.target.value)} /><Button type="submit" disabled={!text.trim()}>Pôr</Button></form>
    </div>
  );
}
/** Número inteiro que salva ao sair do campo. */
export function NumberInput({ id, value, onSave, max }: { id: string; value?: number; onSave: (v: number | undefined) => void; max: number }) {
  const [text, set] = useState(value === undefined ? '' : String(value));
  useEffect(() => set(value === undefined ? '' : String(value)), [value]);
  const save = () => { const v = text.trim() === '' ? undefined : Math.max(0, Math.min(max, Math.round(Number(text) || 0))); set(v === undefined ? '' : String(v)); if (v !== value) onSave(v); };
  return <input id={id} type="number" inputMode="numeric" min={0} max={max} value={text} onChange={(e) => set(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />;
}
export const BEFORE: [Exclude<Remind, 'off'>, string][] = [[0, 'Na hora'], [10, '10 min antes'], [30, '30 min antes'], [60, '1 h antes'], [1440, '1 dia antes']];
export const RemindField = ({ value, standard, onPick }: { value?: Remind; standard: Remind; onPick: (r: Remind | undefined) => void }) => (
  <Field label="Avisar">{(id) => <select id={id} value={String(value ?? standard)} onChange={(e) => { const r = (e.target.value === 'off' ? 'off' : Number(e.target.value)) as Remind; onPick(r === standard ? undefined : r); }}>{BEFORE.map(([v, n]) => <option key={v} value={v}>{n}</option>)}<option value="off">Não avisar</option></select>}</Field>
);
export const StepLine = ({ item }: { item: TaskItem }) => { const s = nextStep(item.task); return s ? <p className="step">primeiro, {s}</p> : null; };
/** O que já foi medido, dentro da tarefa ou do hábito. */
export function TimesBox({ of, itemKey, name }: { of: Timed; itemKey: string; name: string }) {
  const store = useStore();
  const { today } = useNow();
  const list = timesOf(of);
  return <div className="stack tight times"><p>{list.length ? <>Costuma levar <b>{sayTime(average(list)!)}</b></> : 'Ainda não sei quanto isso leva.'}</p>
    {list.length > 0 && <p className="fine">Últimas vezes: {list.slice(-5).map(sayTime).join(', ')}</p>}
    <div className="actions"><TimeButton always of={of} itemKey={itemKey} date={today} name={name} />{list.length > 0 && <Button kind="text" onClick={() => store.run(() => clearTimes(of), 'Medidas apagadas')}>apagar medidas</Button>}</div></div>;
}
/** O timer ligado fica à vista em qualquer página, até terminar. */
export function TimerBar() {
  const db = useDb();
  const store = useStore();
  const { timer } = useSettings();
  const [now, set] = useState(Date.now());
  useEffect(() => { if (!timer) return; set(Date.now()); const t = window.setInterval(() => set(Date.now()), 1000); return () => window.clearInterval(t); }, [timer]);
  const of = timer && db.get(timer.of);
  if (!timer || !of || of.deletedAt || (of.kind !== 'task' && of.kind !== 'habit')) return null;
  const s = elapsed(db, now), long = s > TOO_LONG;
  return <section className="card timer-bar" aria-label="Timer ligado"><div className="grow"><b>{of.kind === 'task' ? of.title : of.name}</b>{long ? <small>ficou ligado muito tempo, então não vou contar esta vez</small> : <span className="ticks" role="timer">{clockOf(s)}</span>}</div>
    <Button kind="main" onClick={() => store.run(finishTimer, long ? 'Feito!' : `Feito em ${sayTime((Date.now() - Date.parse(timer.at)) / 1000)}`)}>Terminei</Button><Button kind="text" onClick={() => store.run(dropTimer, 'Timer desligado, sem contar')}>cancelar</Button></section>;
}
export const PageTitle = ({ icon, title, children }: { icon: Parameters<typeof Icon>[0]['name']; title: string; children?: React.ReactNode }) => <div className="page-title"><Icon name={icon} scale={3} /><h1>{title}</h1><div className="page-actions">{children}</div></div>;
