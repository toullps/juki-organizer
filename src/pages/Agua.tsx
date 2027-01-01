import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { addDays, WEEKDAYS, weekday } from '../core/dates';
import { addWater, CUPS, liters, parseWater, setWater, setWaterGoal, waterGoal, waterOn } from '../core/water';
import { useDb, useNow, useStore } from '../app/store';
import { Button, Card, Field, Sheet } from '../ui/kit';
import { Diary } from './Comida';
import { PageTitle } from './parts';

/** A garrafinha enche conforme a pessoa bebe. */
function Bottle({ full }: { full: number }) {
  const top = 104 - 70 * Math.min(1, Math.max(0, full));
  return <svg className="bottle" viewBox="0 0 64 112" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <clipPath id="garrafa"><path d="M22 20h20c0 8 12 11 12 24v52c0 6-4 10-10 10H20c-6 0-10-4-10-10V44c0-13 12-16 12-24Z" /></clipPath>
    <g clipPath="url(#garrafa)" stroke="none"><rect width="64" height="112" className="glass" />{full > 0 && <path className="wet" d={`M0 ${top}q8-5 16 0t16 0 16 0 16 0V112H0Z`} />}</g>
    <path d="M22 20h20c0 8 12 11 12 24v52c0 6-4 10-10 10H20c-6 0-10-4-10-10V44c0-13 12-16 12-24ZM20 8h24v12H20ZM27 8v6M32 8v6M37 8v6" />
    <path d="M25 66v2M39 66v2M29 73q3 3 6 0" />
  </svg>;
}
/** Água de hoje. Em Hoje tem o atalho para a página; na página, não. */
export function Water({ home }: { home?: boolean }) {
  const db = useDb();
  const store = useStore();
  const { today } = useNow();
  const [other, setOther] = useState(false);
  const ml = waterOn(db, today), goal = waterGoal(db), left = goal - ml;
  return <>
    {home && <header><h2>Água</h2><Link className="btn text more" to="/alimentacao">ver tudo</Link></header>}
    <div className="water">
      <Bottle full={ml / goal} />
      <div className="water-main">
        <p><b>{liters(ml)}</b><small>{left > 0 ? `de ${liters(goal)}` : 'meta do dia completa'}</small></p>
        <span className="bar"><i style={{ width: `${Math.min(100, (ml / goal) * 100)}%` }} /></span>
        <div className="cups">{CUPS.map((n) => <Button key={n} aria-label={`Somar ${n} mL`} onClick={() => store.run((d, c) => addWater(d, c, c.today, n), `Mais ${n} mL`)}>{n} mL</Button>)}<Button aria-label="Outra quantidade de água" onClick={() => setOther(true)}>outra</Button></div>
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
  const store = useStore();
  const { today } = useNow();
  const goal = waterGoal(db), days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((day) => ({ day, ml: waterOn(db, day) }));
  const [text, setText] = useState(''), n = parseWater(text), most = Math.max(goal, ...days.map((d) => d.ml));
  return <>
    <PageTitle icon="comida" title="Alimentação" />
    <div className="columns">
      <Card title="Água" icon="agua"><Water /></Card>
      <Diary />
      <Card title="Água nos últimos 7 dias"><ol className="water-week">{days.map(({ day, ml }) => <li key={day} aria-label={`${WEEKDAYS[weekday(day)]}: ${liters(ml)}`}><small>{ml ? liters(ml).split(' ')[0] : ''}</small><span><i className={ml >= goal ? 'all' : ''} style={{ height: `${(ml / most) * 100}%` }} /></span><small className={day === today ? 'now' : ''}>{WEEKDAYS[weekday(day)].slice(0, 3)}</small></li>)}</ol></Card>
      <Card title="Meta de água"><form className="stack" onSubmit={(e) => { e.preventDefault(); if (n) { store.run((d, c) => setWaterGoal(d, c, n), `Meta: ${liters(n)}`); setText(''); } }}><Field label="Quanto por dia" hint={`Agora é ${liters(goal)}.`}>{(id) => <input id={id} inputMode="decimal" autoComplete="off" placeholder={liters(goal)} value={text} onChange={(e) => setText(e.target.value)} />}</Field><Button type="submit" className="start" disabled={!n}>Mudar</Button></form></Card>
    </div>
  </>;
}
