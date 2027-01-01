import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { addDays, addMonths, longDay, MONTHS, monthStart, WEEKDAYS, weekday, type Day } from '../core/dates';
import { mealDays } from '../core/meals';
import { monthOf } from '../core/meter';
import { addWater, CUPS, liters, parseWater, setWater, setWaterGoal, waterGoal, waterOn } from '../core/water';
import { useDb, useNow, useStore } from '../app/store';
import { Button, Field, Icon, Sheet } from '../ui/kit';
import { Diary } from './Comida';
import { PageTitle } from './parts';

/** A garrafinha enche e acorda conforme a pessoa bebe. */
function Bottle({ full }: { full: number }) {
  const f = Math.min(1, Math.max(0, full)), top = 104 - 74 * f, id = useId().replace(/\W/g, '');
  const wave = `M-32 ${top}q8-5 16 0t16 0 16 0 16 0 16 0 16 0 16 0V116H-32Z`;
  return <svg className={`bottle ${f >= 1 ? 'full' : ''}`} viewBox="-16 0 96 112" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" strokeLinejoin="round">
    <clipPath id={id}><path d="M22 20h20c0 8 12 11 12 24v52c0 6-4 10-10 10H20c-6 0-10-4-10-10V44c0-13 12-16 12-24Z" /></clipPath>
    <g clipPath={`url(#${id})`} stroke="none"><rect width="64" height="112" className="glass" />{f > 0 && <><path className="wet back" d={wave} /><path className="wet" d={wave} /><g className="bubbles"><circle cx="20" cy="98" r="2" /><circle cx="44" cy="101" r="1.500" /><circle cx="33" cy="99" r="2.500" /></g></>}</g>
    <path d="M22 20h20c0 8 12 11 12 24v52c0 6-4 10-10 10H20c-6 0-10-4-10-10V44c0-13 12-16 12-24Z" /><path className="cap" d="M20 8h24v12H20Z" /><path d="M27 9v6M32 9v6M37 9v6M17 46v14" />
    {f >= 1 ? <path d="M21 69q3-4 6 0M37 69q3-4 6 0M28 75q4 5 8 0" /> : f > 0 ? <path d="M24 67v2.500M40 67v2.500M29 74q3 3 6 0" /> : <path d="M21 68q3 2.500 6 0M37 68q3 2.500 6 0M31 75h2" />}
    <g stroke="none" className="cheeks"><ellipse cx="19" cy="75" rx="3.500" ry="2" /><ellipse cx="45" cy="75" rx="3.500" ry="2" /></g>
    {f >= 1 && <g className="spark"><path d="m-4 40 8 4M-6 56h8M-4 72l8-4M68 44l8-4M66 56h8M68 68l8 4" /></g>}
  </svg>;
}
/** Copo, garrafinha e garrafa, para escolher pelo desenho. */
function Cup({ n }: { n: number }) {
  const body = n <= 250 ? 'M9 9h14l-2 18H11Z' : n <= 500 ? 'M12 9h8c0 4 3 4 3 9v9c0 1-1 2-2 2H11c-1 0-2-1-2-2v-9c0-5 3-5 3-9ZM12 5h8v4h-8Z' : 'M11 8h10c0 3 4 4 4 9v11c0 1-1 2-2 2H9c-1 0-2-1-2-2V17c0-5 4-6 4-9ZM12 3h8v5h-8Z';
  const wet = n <= 250 ? 'M9.800 15h12.400L21 27H11Z' : n <= 500 ? 'M9 18h14v9c0 1-1 2-2 2H11c-1 0-2-1-2-2Z' : 'M7 17h18v11c0 1-1 2-2 2H9c-1 0-2-1-2-2Z';
  return <svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round"><path className="wet" d={wet} stroke="none" /><path d={body} /><path d="M13.500 21.500v.5M18.500 21.500v.5M15 24q1 1 2 0" /></svg>;
}
/** Água de hoje. Em Hoje tem o atalho para a página; na página, não. */
export function Water({ home }: { home?: boolean }) {
  const db = useDb();
  const store = useStore();
  const { today } = useNow();
  const [other, setOther] = useState(false);
  const [splash, setSplash] = useState(0);
  const ml = waterOn(db, today), goal = waterGoal(db), left = goal - ml;
  return <>
    {home && <header><h2>Água</h2><Link className="btn text more" to="/alimentacao">ver tudo</Link></header>}
    <div className="water">
      <span className="bottle-box"><Bottle full={ml / goal} />{splash > 0 && <i key={splash} className="drops" aria-hidden="true"><b /><b /><b /><b /></i>}</span>
      <div className="water-main">
        <p><b>{liters(ml)}</b><small>{left > 0 ? `de ${liters(goal)}` : 'meta do dia completa'}</small></p>
        <span className="bar"><i style={{ width: `${Math.min(100, (ml / goal) * 100)}%` }} /></span>
        <div className="cups">{CUPS.map((n) => <Button key={n} aria-label={`Somar ${n} mL`} onClick={() => { setSplash(splash + 1); store.run((d, c) => addWater(d, c, c.today, n), `Mais ${n} mL`); }}><Cup n={n} />{n} mL</Button>)}<Button aria-label="Outra quantidade de água" onClick={() => setOther(true)}><svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round"><path className="wet" d="M16 4c5 7 8 11 8 15a8 8 0 0 1-16 0c0-4 3-8 8-15Z" /><path d="M16 15v8M12 19h8" /></svg>outra</Button></div>
      </div>
    </div>
    {other && <Other ml={ml} onClose={() => setOther(false)} />}
  </>;
}
function Other({ ml, onClose }: { ml: number; onClose: () => void }) {
  const store = useStore();
  const [text, setText] = useState('');
  const n = parseWater(text);
  const add = (e: FormEvent) => { e.preventDefault(); if (!n) return; store.run((d, c) => addWater(d, c, c.today, n), `Mais ${liters(n)}`); onClose(); };
  return <Sheet title="Outra quantidade" onClose={onClose}><form className="stack" onSubmit={add}>
    <Field label="Quanto foi" hint="Em mL. Também entendo 1,5 litro.">{(id) => <input id={id} autoFocus inputMode="decimal" autoComplete="off" placeholder="300" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
    <div className="actions"><Button kind="main" type="submit" disabled={!n}>Somar</Button>{ml > 0 && <Button disabled={!n} onClick={() => { store.run((d, c) => setWater(d, c, c.today, n!), 'Total corrigido'); onClose(); }}>Esse é o total de hoje</Button>}{ml > 0 && <Button kind="text" onClick={() => { store.run((d, c) => setWater(d, c, c.today, 0), 'Água zerada'); onClose(); }}>zerar hoje</Button>}</div>
  </form></Sheet>;
}
export function Alimentacao() {
  const db = useDb();
  const { today } = useNow();
  const [day, setDay] = useState(today);
  const [aim, setAim] = useState(false);
  const goal = waterGoal(db), days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => ({ day: d, ml: waterOn(db, d) }));
  return <>
    <PageTitle icon="comida" title="Alimentação" />
    <div className="food-page">
      <section className="meter water-card m1"><header><h2>Água</h2><Button kind="text" className="mini" onClick={() => setAim(true)}>mudar a meta</Button></header>
        <Water />
        <ol className="water-week">{days.map(({ day: d, ml }) => <li key={d} aria-label={`${WEEKDAYS[weekday(d)]}: ${liters(ml)}`}><Glass full={ml / goal} /><small className={d === today ? 'now' : ''}>{WEEKDAYS[weekday(d)].slice(0, 3)}</small></li>)}</ol></section>
      <Diary day={day} setDay={setDay} />
      <FoodMonth day={day} setDay={setDay} />
    </div>
    {aim && <Goal goal={goal} onClose={() => setAim(false)} />}
  </>;
}
/** Um copinho para cada dia da semana. */
function Glass({ full }: { full: number }) {
  const top = 29 - 21 * Math.min(1, full), id = useId().replace(/\W/g, '');
  return <svg viewBox="0 0 28 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.500" strokeLinejoin="round" strokeLinecap="round"><clipPath id={id}><path d="M4 4h20l-3 25H7Z" /></clipPath>{full > 0 && <path className="wet" stroke="none" clipPath={`url(#${id})`} d={`M0 ${top}q3.500-2 7 0t7 0 7 0 7 0V32H0Z`} />}<path d="M4 4h20l-3 25H7Z" />{full >= 1 && <path d="M10 17q1.500-2 3 0M15 17q1.500-2 3 0M12.500 20.500q1.500 1.500 3 0" />}</svg>;
}
function Goal({ goal, onClose }: { goal: number; onClose: () => void }) {
  const store = useStore();
  const [text, setText] = useState(''), n = parseWater(text);
  return <Sheet title="Meta de água" onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); if (n) { store.run((d, c) => setWaterGoal(d, c, n), `Meta: ${liters(n)}`); onClose(); } }}><Field label="Quanto por dia" hint={`Agora é ${liters(goal)}.`}>{(id) => <input id={id} inputMode="decimal" autoComplete="off" placeholder={liters(goal)} value={text} onChange={(e) => setText(e.target.value)} />}</Field><Button kind="main" type="submit" disabled={!n}>Mudar</Button></form></Sheet>;
}
/** O mês em desenhos: pratinho no dia em que algo foi anotado, gota no dia em que bebeu água. Não diz quanto nem aponta falta. */
function FoodMonth({ day, setDay }: { day: Day; setDay: (d: Day) => void }) {
  const db = useDb();
  const { today } = useNow();
  const [back, setBack] = useState(0), first = addMonths(monthStart(today), -back), days = monthOf(first), ate = mealDays(db);
  const meals = days.filter((d) => ate.has(d)).length, drank = days.filter((d) => waterOn(db, d) > 0).length;
  return <section className="meter food-month m0"><header><h2>{MONTHS[Number(first.slice(5, 7)) - 1]}</h2><span className="day-nav"><button type="button" className="icon-btn" aria-label="Mês anterior" onClick={() => setBack(back + 1)}><Icon name="antes" /></button><button type="button" className="icon-btn" aria-label="Próximo mês" disabled={!back} onClick={() => setBack(back - 1)}><Icon name="depois" /></button></span></header>
    <div className="food-days">{WEEKDAYS.map((w) => <small key={w} aria-hidden="true">{w[0]}</small>)}{days.map((d, i) => { const m = ate.has(d), w = waterOn(db, d) > 0; return <button type="button" key={d} disabled={d > today} className={`${m ? 'ate' : ''} ${d === day ? 'now' : ''}`} aria-pressed={d === day} aria-label={[longDay(d), m && 'comidinhas anotadas', w && 'bebeu água'].filter(Boolean).join(', ')} style={i ? undefined : { gridColumnStart: weekday(d) + 1 }} onClick={() => setDay(d)}><span>{Number(d.slice(8))}</span><i>{m && <MiniPlate />}{w && <MiniDrop />}</i></button>; })}</div>
    <footer><small><MiniPlate /><b>{meals}</b> {meals === 1 ? 'dia com comidinhas' : 'dias com comidinhas'}</small><small><MiniDrop /><b>{drank}</b> {drank === 1 ? 'dia com água' : 'dias com água'}</small></footer>
  </section>;
}
const MiniPlate = () => <svg className="mini-plate" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14.500C3 11 1 8.500 1 5.500 1 3 2.800 1.500 4.800 1.500 6.300 1.500 7.400 2.300 8 3.600 8.600 2.300 9.700 1.500 11.200 1.500c2 0 3.800 1.500 3.800 4 0 3-2 5.500-7 9Z" /><path className="in" d="M8 11.500C5 9.300 3.700 7.700 3.700 5.900c0-2.300 3-2.600 4.300-.2 1.300-2.400 4.300-2.100 4.300.2 0 1.800-1.300 3.400-4.300 5.600Z" /></svg>;
const MiniDrop = () => <svg className="mini-drop" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1c3.500 5 5.300 7 5.300 9.300a5.300 5.300 0 0 1-10.600 0C2.700 8 4.500 6 8 1Z" /></svg>;
