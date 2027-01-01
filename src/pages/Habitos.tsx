import { useState, type CSSProperties } from 'react';
import * as A from '../core/actions';
import { addDays, longDay, MONTHS, weekday, WEEKDAYS, type Day } from '../core/dates';
import { afterText } from '../core/daily';
import { habitCounts, habitDue, habits, logOf } from '../core/items';
import { fillOf, firstDay, habitFacts, habitTone, HALF, monthOf, weeksOf, type Span } from '../core/meter';
import type { Habit } from '../core/model';
import { describeRule } from '../core/recurrence';
import { withTimer } from '../core/timing';
import { useDb, useNow, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card, Empty, Icon, Pick, useNarrow } from '../ui/kit';
import { lookOf } from '../ui/look-habit';
import { EmViagem } from './Viagem';
import { PageTitle, TimeButton } from './parts';

const SPANS: [Span, string][] = [['month', 'Mês'], ['half', '6 meses'], ['year', 'Ano']];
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
      <PageTitle icon="habitos" title="Cuidados e hábitos">{live.length > 0 && <Pick label="Período" value={span} options={SPANS} onPick={pick} />}<Button kind="main" className="wide-only" onClick={() => ui.capture({ to: 'habit' })}>+ Hábito</Button></PageTitle>
      <EmViagem />
      {!list.length && <Empty icon="habitos">Comece com um só. Cada hábito pode ter uma versão mínima, que conta igual.</Empty>}
      {groups.map((g) => <section key={g} className="stack tight" aria-label={g || 'Hábitos'}>{groups.length > 1 && <h2>{g || 'Outros'}</h2>}
        <div className={`meters by-${span}`}>{live.filter((h) => (h.routine ?? '') === g).map((h) => <Meter key={h.id} h={h} span={span} today={today} first={first} />)}</div></section>)}
      {paused.length > 0 && <Card title="Em pausa"><ul className="rows">{paused.map((h) => <li key={h.id} className="row"><button type="button" className="row-main" onClick={() => ui.habit(h.id)}><b>{h.name}</b></button></li>)}</ul></Card>}
    </>
  );
}

function Meter({ h, span, today, first }: { h: Habit; span: Span; today: Day; first: Day }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const phone = useNarrow();
  const log = logOf(db, h.id, today), on = habitCounts(log), amount = log?.amount ?? 0, rest = log?.level === 'rest';
  const f = habitFacts(db, h, today);
  const set = (level: 'none' | 'minimum' | 'full') => store.run((d, c) => { const out = A.setHabit(d, c, h, today, level); return level === 'none' ? out : withTimer(d, c, h.id, out); }, level === 'none' ? 'Desmarcado' : 'Feito! Conta igual');
  const more = (n: number) => store.run((d, c) => A.setHabitAmount(d, c, h, today, amount + n), n > 0 ? 'Anotado, já conta' : undefined);
  const daily = h.rule.freq === 'day' && h.rule.every === 1;
  const sub = [h.target ? `${amount} de ${h.target} ${h.unit ?? ''}`.trim() : '', rest ? 'descanso' : '', !daily && describeRule(h.rule), !on && !rest && h.after && afterText(h.after)].filter(Boolean).join(' · ');
  const label = `${h.name}: ${f.month === 1 ? '1 vez' : `${f.month} vezes`} neste mês. Abrir`;
  const grid = weeksOf(span === 'month' ? 'half' : span, today, first);
  return (
    <article className={`meter m${habitTone(h)} ${on ? 'on' : ''}`}>
      <header>
        <span className={`meter-icon t${habitTone(h)}`}><Icon name={lookOf(h)} scale={2.3} /></span>
        <button type="button" className="row-main" onClick={() => ui.habit(h.id)}><b>{h.name}</b>{sub && <small>{sub}</small>}</button>
        {h.target ? <span className="count"><Button aria-label={`Menos ${h.unit ?? ''} em ${h.name}`} disabled={!amount} onClick={() => more(-1)}>−</Button><Button aria-label={`Mais ${h.unit ?? ''} em ${h.name}`} onClick={() => more(1)}>+</Button></span>
          : <button type="button" className="meter-check" role="checkbox" aria-checked={on} aria-label={`${on ? 'Desmarcar' : 'Marcar'} ${h.name}`} onClick={() => set(on ? 'none' : 'full')}><span aria-hidden="true">{on ? '✓' : ''}</span></button>}
      </header>
      {span === 'month' ? (h.target ? <button type="button" className="meter-map" aria-label={label} onClick={() => ui.habit(h.id)}><Bars h={h} today={today} /></button> : <Month h={h} today={today} />)
        : <button type="button" className="meter-map" aria-label={label} onClick={() => ui.habit(h.id)}>
          {span === 'year' && phone ? <><Weeks h={h} today={today} from={grid.from} weeks={HALF} pad={grid.weeks - 2 * HALF} year /><Weeks h={h} today={today} from={addDays(grid.from, HALF * 7)} weeks={grid.weeks - HALF} year /></>
            : <Weeks h={h} today={today} from={grid.from} weeks={grid.weeks} year={span === 'year'} />}
        </button>}
      <footer>
        {f.weekDue > 0 && <><span className="bar" aria-hidden="true"><i style={{ width: `${(f.week / f.weekDue) * 100}%` }} /></span><small>{f.week} de {f.weekDue} na semana</small></>}
        {f.row > 1 && <small><b>{f.row}</b> {daily ? 'dias seguidos' : 'vezes seguidas'}</small>}
        {!on && !rest && !h.target && <span className="meter-do"><TimeButton icon of={h} itemKey={h.id} date={today} name={h.name} />{h.minimum && <Button kind="text" className="mini" aria-label={`Fiz o mínimo de ${h.name}: ${h.minimum}`} title={h.minimum} onClick={() => set('minimum')}>fiz o mínimo</Button>}</span>}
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
