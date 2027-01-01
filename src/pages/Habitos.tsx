import { useState, type CSSProperties } from 'react';
import * as A from '../core/actions';
import { addDays, longDay, MONTHS, weekday, WEEKDAYS, weekStart, type Day } from '../core/dates';
import { afterText } from '../core/daily';
import { counted, habitCounts, habitDue, habits, logOf } from '../core/items';
import { byWhen, faceOf, facesOf, families, fillOf, firstDay, habitFacts, habitTone, HALF, monthOf, onDay, resting, weeksOf, type Family, type Span } from '../core/meter';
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
  const groups = [...new Set(live.map((h) => h.routine ?? ''))].sort(byWhen);
  const first = firstDay(db, live, today);
  const pick = (v?: Span) => { if (!v) return; setSpan(v); try { localStorage.setItem(KEY, v); } catch { /* sem armazenamento */ } };
  return (
    <>
      <PageTitle icon="habitos" title="Cuidados e hábitos">{live.length > 0 && <Pick className="period" label="Período" value={span} options={SPANS} onPick={pick} />}<Button kind="main" className="wide-only" onClick={() => ui.capture({ to: 'habit' })}>+ Hábito</Button></PageTitle>
      <EmViagem />
      {!list.length && <Empty icon="habitos">Comece com um só. Cada hábito pode ter uma versão mínima, que conta igual.</Empty>}
      {span === 'day' && live.length > 0 && <DayView list={live} groups={groups} today={today} />}
      {span !== 'day' && <div className={`meters by-${span}`}>{families(live).map((f) => <Meter key={f.id} f={f} span={span} today={today} first={first} />)}</div>}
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
  return counted(h) ? <span className="count"><Button aria-label={`Menos ${h.unit ?? ''} em ${h.name}`} disabled={!m.amount} onClick={() => m.more(-1)}>−</Button><Button aria-label={`Mais ${h.unit ?? ''} em ${h.name}`} onClick={() => m.more(1)}>+</Button></span>
    : <button type="button" className="meter-check" role="checkbox" aria-checked={m.on} aria-label={`${m.on ? 'Desmarcar' : 'Marcar'} ${h.name}`} onClick={() => m.set(m.on ? 'none' : 'full')}><span aria-hidden="true">{m.on ? '✓' : ''}</span></button>;
}
const subOf = (h: Habit, m: Mark, rule: boolean) => [counted(h) ? `${m.amount} de ${h.target} ${h.unit ?? ''}`.trim() : '', m.rest ? 'descanso' : '', rule && describeRule(h.rule), !m.on && !m.rest && h.after && afterText(h.after)].filter(Boolean).join(' · ');

/** Um dia só: a semana em cima para escolher, e o que cabe nele embaixo. */
function DayView({ list, groups, today }: { list: Habit[]; groups: string[]; today: Day }) {
  const db = useDb();
  const goth = useSettings().palette === 'gotico';
  const [day, setDay] = useState(today);
  const from = weekStart(day), week = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const fams = families(list), face = facesOf(list), names = new Map(fams.flatMap((f) => f.parts.map((h) => [h.id, f.name] as const)));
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
        const due = fams.filter((f) => onDay(db, f.parts, d).length);
        return <button type="button" key={d} aria-pressed={d === day} aria-label={longDay(d)} disabled={d > today} className={d === today ? 'now' : ''} onClick={() => setDay(d)}><small>{WEEKDAYS[weekday(d)].slice(0, 3)}</small><b>{Number(d.slice(8))}</b>
          <span aria-hidden="true">{due.slice(0, 10).map((f) => <i key={f.id} className={`m${habitTone(faceOf(f), goth)} ${d <= today && fillOf(db, f.parts, d) ? 'on' : ''}`} />)}</span></button>;
      })}</div>
      {!mine.length && <p className="fine">Nenhum hábito neste dia.</p>}
      {groups.map((g) => { const some = mine.filter((h) => (h.routine ?? '') === g); return some.length > 0 && <section key={g} className="stack tight" aria-label={g || 'Hábitos'}>{groups.length > 1 && <h3>{g || 'Outros'}</h3>}<ul className="hlist">{some.map((h) => <DayRow key={h.id} h={h} face={face.get(h.id) ?? h} name={groups.length > 1 && h.routine ? names.get(h.id) ?? h.name : h.name} day={day} today={today} />)}</ul></section>; })}
    </div>
  );
}
function DayRow({ h, face, name, day, today }: { h: Habit; face: Habit; name: string; day: Day; today: Day }) {
  const ui = useUi();
  const m = useMark(h, day, today), t = useTone(face), sub = subOf(h, m, false);
  return (
    <li className={`meter m${t} ${m.on ? 'on' : ''}`}>
      <span className={`meter-icon t${t}`}><Icon name={lookOf(face)} scale={2.3} /></span>
      <button type="button" className="row-main" onClick={() => ui.habit(h.id)}><b>{name}</b>{sub && <small>{sub}</small>}{counted(h) && <span className="bar" aria-hidden="true"><i style={{ width: `${Math.min(1, m.amount / h.target!) * 100}%` }} /></span>}</button>
      {!m.on && !m.rest && !counted(h) && <>{day === today && <TimeButton icon of={h} itemKey={h.id} date={day} name={h.name} />}{h.minimum && <Button kind="text" className="mini" aria-label={`Fiz o mínimo de ${h.name}: ${h.minimum}`} title={h.minimum} onClick={() => m.set('minimum')}>mínimo</Button>}</>}
      <Act h={h} m={m} />
    </li>
  );
}
/** Um botão para cada hora do mesmo hábito. */
function Part({ h, when, day, today }: { h: Habit; when: string; day: Day; today: Day }) {
  const m = useMark(h, day, today), many = counted(h);
  return <button type="button" role="checkbox" aria-checked={m.on} aria-label={`${h.name}, ${longDay(day)}`} onClick={() => (many && m.amount < h.target! ? m.more(1) : m.set(m.on ? 'none' : 'full'))}><span aria-hidden="true">{m.on ? '✓' : ''}</span>{when}{many && <small>{m.amount} de {h.target}</small>}</button>;
}
function Meter({ f: fam, span, today, first }: { f: Family; span: Span; today: Day; first: Day }) {
  const db = useDb();
  const ui = useUi();
  const phone = useNarrow();
  const { parts, whens } = fam, h = faceOf(fam), many = parts.length > 1;
  const [picked, setPicked] = useState(today), day = span === 'month' && picked <= today && monthOf(today).includes(picked) ? picked : today;
  const m = useMark(parts[0], today, today), t = useTone(h);
  const mine = onDay(db, parts, day), n = mine.filter((x) => habitCounts(logOf(db, x.id, day))).length;
  const on = many ? n > 0 && n === mine.length : m.on, f = habitFacts(db, parts, today);
  const daily = h.rule.freq === 'day' && h.rule.every === 1;
  const sub = many ? !n && day === today ? '' : `${n} de ${mine.length} ${day === today ? 'hoje' : `no dia ${Number(day.slice(8))}`}` : [h.routine, subOf(h, m, !daily)].filter(Boolean).join(' · ');
  const label = `${fam.name}: ${f.month === 1 ? '1 vez' : `${f.month} vezes`} neste mês. Abrir`;
  const grid = weeksOf(span === 'year' ? 'year' : 'half', today, first);
  return (
    <article className={`meter m${t} ${on ? 'on' : ''}`}>
      <header>
        <span className={`meter-icon t${t}`}><Icon name={lookOf(h)} scale={2.3} /></span>
        <button type="button" className="row-main" onClick={() => ui.habit(h.id)}><b>{fam.name}</b>{sub && <small>{sub}</small>}</button>
        {!many && <Act h={h} m={m} />}
      </header>
      {many && <div className="parts">{parts.map((x, i) => mine.includes(x) && <Part key={x.id} h={x} when={whens[i]} day={day} today={today} />)}</div>}
      {span === 'month' ? (!many && counted(h) ? <button type="button" className="meter-map" aria-label={label} onClick={() => ui.habit(h.id)}><Bars h={h} today={today} /></button> : <Month name={fam.name} parts={parts} today={today} picked={many ? day : undefined} onPick={setPicked} />)
        : <button type="button" className="meter-map" aria-label={label} onClick={() => ui.habit(h.id)}>
          {span === 'year' && phone ? <><Weeks parts={parts} today={today} from={grid.from} weeks={HALF} pad={grid.weeks - 2 * HALF} year /><Weeks parts={parts} today={today} from={addDays(grid.from, HALF * 7)} weeks={grid.weeks - HALF} year /></>
            : <Weeks parts={parts} today={today} from={grid.from} weeks={grid.weeks} year={span === 'year'} />}
        </button>}
      <footer>
        {f.weekDue > 0 && <><span className="bar" aria-hidden="true"><i style={{ width: `${(f.week / f.weekDue) * 100}%` }} /></span><small>{f.week} de {f.weekDue} na semana</small></>}
        {f.row > 1 && <small><b>{f.row}</b> {daily ? 'dias seguidos' : 'vezes seguidas'}</small>}
        {!many && !on && !m.rest && !counted(h) && <span className="meter-do"><TimeButton icon of={h} itemKey={h.id} date={today} name={h.name} />{h.minimum && <Button kind="text" className="mini" aria-label={`Fiz o mínimo de ${h.name}: ${h.minimum}`} title={h.minimum} onClick={() => m.set('minimum')}>fiz o mínimo</Button>}</span>}
      </footer>
    </article>
  );
}
/** Uma coluna por semana, um quadradinho por dia. */
function Weeks({ parts, today, from, weeks, pad = 0, year }: { parts: Habit[]; today: Day; from: Day; weeks: number; pad?: number; year?: boolean }) {
  const db = useDb();
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(from, i));
  const out = (d: Day) => !!year && d.slice(0, 4) !== today.slice(0, 4);
  const names = days.filter((d, i) => d.endsWith('-01') && !out(d) && Math.floor(i / 7) < weeks - 1);
  return (
    <span className="weeks" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${weeks + pad}, minmax(0, 1fr))` }}>
      {names.map((d) => <small key={d} style={{ gridColumn: Math.floor(days.indexOf(d) / 7) + 1 }}>{MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)}</small>)}
      {days.map((d, i) => {
        const n = d > today ? 0 : fillOf(db, parts, d);
        return <i key={d} title={longDay(d)} className={`${n ? 'on' : ''} ${d === today ? 'now' : ''} ${d > today ? 'next' : ''} ${out(d) ? 'out' : ''} ${!n && resting(db, parts, d) ? 'rest' : ''}`} style={{ gridColumn: Math.floor(i / 7) + 1, gridRow: (i % 7) + 2, ...(n ? fill(n) : {}) }} />;
      })}
    </span>
  );
}
/** O mês com os números: aqui dá para marcar um dia que passou. Com várias horas, o toque escolhe o dia e os botões marcam. */
function Month({ name, parts, today, picked, onPick }: { name: string; parts: Habit[]; today: Day; picked?: Day; onPick: (d: Day) => void }) {
  const db = useDb();
  const store = useStore();
  return (
    <div className="meter-month">
      {WEEKDAYS.map((w) => <small key={w} aria-hidden="true">{w[0]}</small>)}
      {monthOf(today).map((d, i) => {
        const n = d > today ? 0 : fillOf(db, parts, d), on = n > 0;
        const tap = () => (picked ? onPick(d) : store.run((x, c) => A.setHabit(x, c, parts[0], d, on ? 'none' : 'full'), on ? 'Desmarcado' : 'Marcado'));
        return <button type="button" key={d} disabled={d > today} className={`${on ? 'on' : ''} ${n && n < 1 ? 'some' : ''} ${d === (picked ?? today) ? 'now' : ''} ${parts.some((h) => habitDue(h, d)) ? '' : 'off'} ${!on && resting(db, parts, d) ? 'rest' : ''}`} style={{ ...fill(n), ...(i ? {} : { gridColumnStart: weekday(d) + 1 }) }} aria-pressed={picked ? d === picked : on} aria-label={`${name}, ${longDay(d)}`} onClick={tap}>{Number(d.slice(8))}</button>;
      })}
    </div>
  );
}
/** Hábito com quantidade: uma barrinha por dia do mês. */
function Bars({ h, today }: { h: Habit; today: Day }) {
  const db = useDb();
  return <span className="bars" aria-hidden="true">{monthOf(today).map((d) => { const n = d > today ? 0 : fillOf(db, h, d), day = Number(d.slice(8)); return <span key={d} className={d === today ? 'now' : ''} title={longDay(d)}><i style={fill(n)} /><small>{day === 1 || day % 5 === 0 ? day : ''}</small></span>; })}</span>;
}
