import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import type { Walk } from '../core/walk';
import { useSettings, useStore } from '../app/store';
import { Doll, useReact, useStill, useWho, type Who } from '../ui/doll';
import { Pixel } from '../ui/pixel';

const Flag = ({ on }: { on: boolean }) => <svg className="walk-flag" viewBox="0 0 12 22" shapeRendering="crispEdges" aria-hidden="true"><path className="pole" d="M1 0h2v22H1z" /><path className="cloth" d={on ? 'M3 1h8v2h-1v2h1v3H3z' : 'M3 1h8v1h-1v1h-1v2h1v1h1v2H3z'} /></svg>;
const LEFT = 62, RIGHT = 74, GAP = 104;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** O bonequinho anda até onde as metas chegaram. Ele lembra de onde parou na última visita. */
export function Caminho({ walk, name, says, to, friend, low }: { walk: Walk; /** Nome do caminho, para lembrar o lugar. */ name: string; says: string[]; to?: (id: string) => string; friend?: { at: number; total: number; name: string }; low?: boolean }) {
  const store = useStore(), still = useStill(), who = useWho(), other = useWho(false);
  const goth = useSettings().palette === 'gotico';
  const n = walk.stops.length, goal = n ? clamp(walk.at / n, 0, 1) : 0;
  const key = `juki2027:caminho:${store.local.scope}:${name}`;
  const [at, setAt] = useState(() => { if (still) return goal; try { return clamp(Number(localStorage.getItem(key)) || 0, 0, 1); } catch { return 0; } });
  const [going, setGoing] = useState(0);
  const [party, setParty] = useState(0);
  const box = useRef<HTMLDivElement>(null), won = useRef(walk.done);
  const me = useReact(says), pal = useReact([`Aqui é ${friend?.name ?? ''}!`, 'Cada um no seu ritmo']);
  const width = Math.max(box.current?.clientWidth ?? 0, LEFT + RIGHT + n * GAP);
  const x = (f: number) => `calc(${LEFT}px + (100% - ${LEFT + RIGHT}px) * ${f})`;

  useEffect(() => {
    try { localStorage.setItem(key, String(goal)); } catch { /* sem espaço: começa do início na próxima vez */ }
    const more = walk.done > won.current;
    won.current = walk.done;
    const cheer = () => { if (more) { setParty((p) => p + 1); me.play('hop', walk.done === n ? 'Chegamos ao fim do caminho!' : 'Mais uma bandeirinha!'); } };
    if (still || Math.abs(goal - at) < 0.002) { setAt(goal); cheer(); return; }
    const secs = clamp((Math.abs(goal - at) * (width - LEFT - RIGHT)) / 95, 0.7, 5);
    const start = window.setTimeout(() => { setGoing(secs); setAt(goal); }, 350);
    const end = window.setTimeout(() => { setGoing(0); cheer(); }, 350 + secs * 1000);
    return () => { window.clearTimeout(start); window.clearTimeout(end); setGoing(0); };
  }, [goal, walk.done, n, still]); // eslint-disable-line react-hooks/exhaustive-deps
  // Com muitas metas o caminho rola de lado, e a tela acompanha quem anda.
  useEffect(() => { const b = box.current; if (b && b.scrollWidth > b.clientWidth) b.scrollTo({ left: LEFT + (b.scrollWidth - LEFT - RIGHT) * goal - b.clientWidth / 2, behavior: still ? 'auto' : 'smooth' }); }, [goal, n, still]);

  const doll = (w: Who, f: number, r: typeof me, secs: number, label: string, cls = '') => <button type="button" className={`walker ${cls} ${f > 0.8 ? 'end' : f < 0.12 ? 'start' : ''}`} style={{ left: x(f), transitionDuration: `${secs}s` }} aria-label={label} onClick={r.poke}>
    {r.text && <span className="doll-say" role="status">{r.text}</span>}
    <Doll who={w} act={secs ? 'walk' : r.act} />
    {cls === '' && party > 0 && <span className="walk-party" key={party} aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} style={{ '--i': i } as CSSProperties}><Pixel name={i % 2 ? 'estrela' : goth ? 'rosa' : 'coracao'} /></i>)}</span>}
  </button>;
  return (
    <div className={`walk ${low ? 'low' : ''}`} ref={box} tabIndex={-1}>
      <div className="walk-in" style={{ minWidth: LEFT + RIGHT + n * GAP }}>
        <i className="walk-cloud" aria-hidden="true" /><i className="walk-hill far" aria-hidden="true" /><i className="walk-hill" aria-hidden="true" /><i className="walk-ground" aria-hidden="true" />
        <span className="walk-moon" aria-hidden="true"><Pixel name="lua" /></span>
        {Array.from({ length: Math.max(3, n + 1) }, (_, i) => <span key={i} className={`walk-plant p${i % 3}`} style={{ left: x((i + 0.45) / Math.max(3, n + 1)) }} aria-hidden="true"><Pixel name={goth ? (i % 2 ? 'vela' : 'rosa') : 'tulipa'} /></span>)}
        <ol>{walk.stops.map((s, i) => { const body = <><Flag on={s.done} /><span>{s.label}</span></>; return <li key={s.id} className={`m${s.tone} ${s.done ? 'done' : ''}`} style={{ left: x((i + 1) / n) }}>{to ? <Link to={to(s.id)} aria-label={`${s.label}${s.done ? ', alcançada' : ''}`}>{body}</Link> : <div>{body}{s.done && <span className="sr">feita</span>}</div>}</li>; })}</ol>
        {friend && friend.total > 0 && doll(other, clamp(friend.at / friend.total, 0, 1), pal, 0, `${friend.name} no caminho`, 'pal')}
        {doll(who, at, me, going, `Seu bonequinho, ${walk.done} de ${n} no caminho. Tocar para falar`)}
      </div>
    </div>
  );
}
