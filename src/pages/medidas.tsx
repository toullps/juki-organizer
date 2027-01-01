import type { CSSProperties } from 'react';
import { addDays, longDay, MONTHS, type Day } from '../core/dates';
import { monthOf } from '../core/meter';

/** De 0 a 1, para o CSS pintar. */
export const fill = (n: number) => ({ '--f': n }) as CSSProperties;
/** Uma coluna por semana, um quadradinho por dia. */
export function Weeks({ of, rest, today, from, weeks, pad = 0, year }: { of: (d: Day) => number; rest?: (d: Day) => boolean; today: Day; from: Day; weeks: number; pad?: number; year?: boolean }) {
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(from, i));
  const out = (d: Day) => !!year && d.slice(0, 4) !== today.slice(0, 4);
  const names = days.filter((d, i) => d.endsWith('-01') && !out(d) && Math.floor(i / 7) < weeks - 1);
  return (
    <span className="weeks" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${weeks + pad}, minmax(0, 1fr))` }}>
      {names.map((d) => <small key={d} style={{ gridColumn: Math.floor(days.indexOf(d) / 7) + 1 }}>{MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)}</small>)}
      {days.map((d, i) => {
        const n = d > today ? 0 : of(d);
        return <i key={d} title={longDay(d)} className={`${n ? 'on' : ''} ${d === today ? 'now' : ''} ${d > today ? 'next' : ''} ${out(d) ? 'out' : ''} ${!n && rest?.(d) ? 'rest' : ''}`} style={{ gridColumn: Math.floor(i / 7) + 1, gridRow: (i % 7) + 2, ...(n ? fill(n) : {}) }} />;
      })}
    </span>
  );
}
/** Quantidade: uma barrinha por dia do mês. */
export function Bars({ of, today }: { of: (d: Day) => number; today: Day }) {
  return <span className="bars" aria-hidden="true">{monthOf(today).map((d) => { const n = d > today ? 0 : of(d), day = Number(d.slice(8)); return <span key={d} className={d === today ? 'now' : ''} title={longDay(d)}><i style={fill(n)} /><small>{day === 1 || day % 5 === 0 ? day : ''}</small></span>; })}</span>;
}
