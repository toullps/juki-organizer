import { useState, type CSSProperties } from 'react';
import * as A from '../core/actions';
import { addDays, longDay, MONTHS, weekday, WEEKDAYS, weekStart, type Day } from '../core/dates';
import { afterText } from '../core/daily';
import { habitCounts, habitDue, habits, logOf } from '../core/items';
import { fillOf, firstDay, habitFacts, habitTone, HALF, monthOf, onDay, weeksOf, type Span } from '../core/meter';
import type { Habit } from '../core/model';
import { describeRule } from '../core/recurrence';
import { withTimer } from '../core/timing';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card, Empty, Icon, Pick, useNarrow } from '../ui/kit';
import { lookOf } from '../ui/look-habit';
import { EmViagem } from './Viagem';
import { PageTitle, TimeButton } from './parts';

const SPANS: [Span, string][] = [['day', 'Dia'], ['month', 'Mês'], ['half', '6 meses'], ['year', 'Ano']];
const KEY = 'juki2027:habitos';
const readSpan = (): Span => { try { const v = localStorage.getItem(KEY); return SPANS.some(([s]) => s === v) ? (v as Span) : 'half'; } catch { return 'half'; } };
const fill = (n: number) => ({ '--f': n }) as CSSProperties;

export function Habitos() {
  const db = useDb();
  const ui = useUi();
  const { today } = useNow();
  const [span, setSpan] = useState(readSpan);
  const list = habits(db), live = list.filter((h) => !h.paused), paused = list.filter((h) => h.paused);
  const groups = [...new Set(live.map((h) => h.routine ?? ''))].sort();
  const first = firstDay(db, live, today);
  const pick = (v?: Span) => { if (!v) return; setSpan(v); try { localStorage.setItem(KEY, v); } catch { /* sem armazenamento */ } };
  return (
    <>
      <PageTitle icon="habitos" title="Cuidados e hábitos">{live.length > 0 && <Pick className="period" label="Período" value={span} options={SPANS} onPick={pick} />}<Button kind="main" className="wide-only" onClick={() => ui.capture({ to: 'habit' })}>+ Hábito</Button></PageTitle>
      <EmViagem />
      {!list.length && <Empty icon="habitos">Comece com um só. Cada hábito pode ter uma versão mínima, que conta igual.</Empty>}
      {span === 'day' && live.length > 0 && <DayView list={live} groups={groups} today={today} />}
      {span !== 'day' && groups.map((g) => <section key={g} className="stack tight" aria-label={g || 'Hábitos'}>{groups.length > 1 && <h2>{g || 'Outros'}</h2>}
        <div className={`meters by-${span}`}>{live.filter((h) => (h.routine ?? '') === g).map((h) => <Meter key={h.id} h={h} span={span} today={today} first={first} />)}</div></section>)}
      {paused.length > 0 && <Card title="Em pausa"><ul className="rows">{paused.map((h) => <li key={h.id} className="row"><button type="button" className="row-main" onClick={() => ui.habit(h.id)}><b>{h.name}</b></button></li>)}</ul></Card>}
    </>
  );
}

/** Marca um hábito em um dia. O timer só vale para hoje. */
function useMark(h: Habit, day: Day, today: Day) {
  const store = useStore(), log = logOf(useDb(), h.id, day), amount = log?.amount ?? 0;
  return {
    on: habitCounts(log), amount, rest: log?.level === 'rest',
    set: (level: 'none' | 'minimum' | 'full') => store.run((d, c) => { const out = A.setHabit(d, c, h, day, level); return level === 'none' || day !== today ? out : withTimer(d, c, h.id, out); }, level === 'none' ? 'Desmarcado' : 'Feito! Conta igual'),
    more: (n: number) => store.run((d, c) => A.setHabitAmount(d, c, h, day, amount + n), n > 0 ? 'Anotado, já conta' : undefined),
  };
}
type Mark = ReturnType<typeof useMark>;
const useTone = (h: Habit) => habitTone(h, useSettings().palette === 'gotico');
function Act({ h, m }: { h: Habit; m: Mark }) {
  return h.target ? <span className="count"><Button aria-label={`Menos ${h.unit ?? ''} em ${h.name}`} disabled={!m.amount} onClick={() => m.more(-1)}>−</Button><Button aria-label={`Mais ${h.unit ?? ''} em ${h.name}`} onClick={() => m.more(1)}>+</Button></span>
    : <button type="button" className="meter-check" role="checkbox" aria-checked={m.on} aria-label={`${m.on ? 'Desmarcar' : 'Marcar'} ${h.name}`} onClick={() => m.set(m.on ? 'none' : 'full')}><span aria-hidden="true">{m.on ? '✓' : ''}</span></button>;
}
const subOf = (h: Habit, m: Mark, rule: boolean) => [h.target ? `${m.amount} de ${h.target} ${h.unit ?? ''}`.trim() : '', m.rest ? 'descanso' : '', rule && describeRule(h.rule), !m.on && !m.rest && h.after && afterText(h.after)].filter(Boolean).join(' · ');

/** Um dia só: a semana em cima para escolher, e o que cabe nele embaixo. */
function DayView({ list, groups, today }: { list: Habit[]; groups: string[]; today: Day }) {
  const db = useDb();
  const goth = useSettings().palette === 'gotico';
  const [day, setDay] = useState(today);
  const from = weekStart(day), week = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const mine = onDay(db, list, day), done = mine.filter((h) => habitCounts(logOf(db, h.id, day))).length;
  const move = (n: number) => { const to = addDays(day, n); setDay(to > today ? today : to); };
  return (
    <div className="hday-view">
      <header><button type="button" className="icon-btn" aria-label="Semana anterior" onClick={() => move(-7)}><Icon name="antes" /></button>
        <h2 aria-live="polite">{day === today ? `Hoje, ${longDay(day).split(', ')[1]}` : longDay(day)}</h2>
        <button type="button" className="icon-btn" aria-label="Próxima semana" disabled={weekStart(today) <= from} onClick={() => move(7)}><Icon name="depois" /></button>
        {day !== today && <Button kind="text" onClick={() => setDay(today)}>hoje</Button>}
        {mine.length > 0 && <small>{done} de {mine.length}</small>}</header>
      <div className="hdays" role="group" aria-label="Dia da semana">{week.map((d) => {
        const due = onDay(db, list, d);
        return <button type="button" key={d} aria-pressed={d === day} aria-label={longDay(d)} disabled={d > today} className={d === today ? 'now' : ''} onClick={() => setDay(d)}><small>{WEEKDAYS[weekday(d)].slice(0, 3)}</small><b>{Number(d.slice(8))}</b>
          <span aria-hidden="true">{due.slice(0, 10).map((h) => <i key={h.id} className={`m${habitTone(h, goth)} ${d <= today && habitCounts(logOf(db, h.id, d)) ? 'on' : ''}`} />)}</span></button>;
      })}</div>
      {!mine.length && <p className="fine">Nenhum hábito neste dia.</p>}
      {groups.map((g) => { const some = mine.filter((h) => (h.routine ?? '') === g); return some.length > 0 && <section key={g} className="stack tight" aria-label={g || 'Hábitos'}>{groups.length > 1 && <h3>{g || 'Outros'}</h3>}<ul className="hlist">{some.map((h) => <DayRow key={h.id} h={h} day={day} today={today} />)}</ul></section>; })}
    </div>
  );
}
function DayRow({ h, day, today }: { h: Habit; day: Day; today: Day }) {
  const ui = useUi();
  const m = useMark(h, day, today), t = useTone(h), sub = subOf(h, m, false);
  return (
    <li className={`meter m${t} ${m.on ? 'on' : ''}`}>
      <span className={`meter-icon t${t}`}><Icon name={lookOf(h)} scale={2.3} /></span>
      <button type="button" className="row-main" onClick={() => ui.habit(h.id)}><b>{h.name}</b>{sub && <small>{sub}</small>}{h.target && <span className="bar" aria-hidden="true"><i style={{ width: `${Math.min(1, m.amount / h.target) * 100}%` }} /></span>}</button>
      {!m.on && !m.rest && !h.target && <>{day === today && <TimeButton icon of={h} itemKey={h.id} date={day} name={h.name} />}{h.minimum && <Button kind="text" className="mini" aria-label={`Fiz o mínimo de ${h.name}: ${h.minimum}`} title={h.minimum} onClick={() => m.set('minimum')}>mínimo</Button>}</>}
      <Act h={h} m={m} />
    </li>
  );
}
function Meter({ h, span, today, first }: { h: Habit; span: Span; today: Day; first: Day }) {
  const db = useDb();
  const ui = useUi();
  const phone = useNarrow();
  const m = useMark(h, today, today), t = useTone(h), { on, rest } = m;
  const f = habitFacts(db, h, today);
  const daily = h.rule.freq === 'day' && h.rule.every === 1;
  const sub = subOf(h, m, !daily);
  const label = `${h.name}: ${f.month === 1 ? '1 vez' : `${f.month} vezes`} neste mês. Abrir`;
  const grid = weeksOf(span === 'year' ? 'year' : 'half', today, first);
  return (
    <article className={`meter m${t} ${on ? 'on' : ''}`}>
      <header>
        <span className={`meter-icon t${t}`}><Icon name={lookOf(h)} scale={2.3} /></span>
        <button type="button" className="row-main" onClick={() => ui.habit(h.id)}><b>{h.name}</b>{sub && <small>{sub}</small>}</button>
        <Act h={h} m={m} />
      </header>
      {span === 'month' ? (h.target ? <button type="button" className="meter-map" aria-label={label} onClick={() => ui.habit(h.id)}><Bars h={h} today={today} /></button> : <Month h={h} today={today} />)
        : <button type="button" className="meter-map" aria-label={label} onClick={() => ui.habit(h.id)}>
          {span === 'year' && phone ? <><Weeks h={h} today={today} from={grid.from} weeks={HALF} pad={grid.weeks - 2 * HALF} year /><Weeks h={h} today={today} from={addDays(grid.from, HALF * 7)} weeks={grid.weeks - HALF} year /></>
            : <Weeks h={h} today={today} from={grid.from} weeks={grid.weeks} year={span === 'year'} />}
        </button>}
      <footer>
        {f.weekDue > 0 && <><span className="bar" aria-hidden="true"><i style={{ width: `${(f.week / f.weekDue) * 100}%` }} /></span><small>{f.week} de {f.weekDue} na semana</small></>}
        {f.row > 1 && <small><b>{f.row}</b> {daily ? 'dias seguidos' : 'vezes seguidas'}</small>}
        {!on && !rest && !h.target && <span className="meter-do"><TimeButton icon of={h} itemKey={h.id} date={today} name={h.name} />{h.minimum && <Button kind="text" className="mini" aria-label={`Fiz o mínimo de ${h.name}: ${h.minimum}`} title={h.minimum} onClick={() => m.set('minimum')}>fiz o mínimo</Button>}</span>}
      </footer>
    </article>
  );
}
/** Uma coluna por semana, um quadradinho por dia. */
function Weeks({ h, today, from, weeks, pad = 0, year }: { h: Habit; today: Day; from: Day; weeks: number; pad?: number; year?: boolean }) {
  const db = useDb();
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(from, i));
  const out = (d: Day) => !!year && d.slice(0, 4) !== today.slice(0, 4);
  const names = days.filter((d, i) => d.endsWith('-01') && !out(d) && Math.floor(i / 7) < weeks - 1);
  return (
    <span className="weeks" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${weeks + pad}, minmax(0, 1fr))` }}>
      {names.map((d) => <small key={d} style={{ gridColumn: Math.floor(days.indexOf(d) / 7) + 1 }}>{MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)}</small>)}
      {days.map((d, i) => {
        const n = d > today ? 0 : fillOf(db, h, d);
        return <i key={d} title={longDay(d)} className={`${n ? 'on' : ''} ${d === today ? 'now' : ''} ${d > today ? 'next' : ''} ${out(d) ? 'out' : ''} ${logOf(db, h.id, d)?.level === 'rest' ? 'rest' : ''}`} style={{ gridColumn: Math.floor(i / 7) + 1, gridRow: (i % 7) + 2, ...(n ? fill(n) : {}) }} />;
      })}
    </span>
  );
}
/** O mês com os números: aqui dá para marcar um dia que passou. */
function Month({ h, today }: { h: Habit; today: Day }) {
  const db = useDb();
  const store = useStore();
  return (
    <div className="meter-month">
      {WEEKDAYS.map((w) => <small key={w} aria-hidden="true">{w[0]}</small>)}
      {monthOf(today).map((d, i) => {
        const on = habitCounts(logOf(db, h.id, d));
        return <button type="button" key={d} disabled={d > today} className={`${on ? 'on' : ''} ${d === today ? 'now' : ''} ${habitDue(h, d) ? '' : 'off'} ${logOf(db, h.id, d)?.level === 'rest' ? 'rest' : ''}`} style={i ? undefined : { gridColumnStart: weekday(d) + 1 }} aria-pressed={on} aria-label={`${h.name}, ${longDay(d)}`} onClick={() => store.run((x, c) => A.setHabit(x, c, h, d, on ? 'none' : 'full'), on ? 'Desmarcado' : 'Marcado')}>{Number(d.slice(8))}</button>;
      })}
    </div>
  );
}
/** Hábito com quantidade: uma barrinha por dia do mês. */
function Bars({ h, today }: { h: Habit; today: Day }) {
  const db = useDb();
  return <span className="bars" aria-hidden="true">{monthOf(today).map((d) => { const n = d > today ? 0 : fillOf(db, h, d), day = Number(d.slice(8)); return <span key={d} className={d === today ? 'now' : ''} title={longDay(d)}><i style={fill(n)} /><small>{day === 1 || day % 5 === 0 ? day : ''}</small></span>; })}</span>;
}
