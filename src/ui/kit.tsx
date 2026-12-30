import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { Archive, BookOpen, CalendarDays, Clock, Coffee, Coins, Feather, Flower2, Gamepad2, Gem, HandHeart, House, LayoutGrid, ListChecks, Mail, NotebookPen, Search, Settings2, type LucideIcon } from 'lucide-react';

const ICONS = { sol: Flower2, caixa: Mail, agenda: CalendarDays, casa: House, moeda: Coins, projetos: Feather, livro: BookOpen, jogo: Gamepad2, morango: Archive, xicara: Coffee, mais: LayoutGrid, nota: NotebookPen, habitos: HandHeart, tarefas: ListChecks, ajustes: Settings2, pontos: Gem, busca: Search, relogio: Clock } satisfies Record<string, LucideIcon>;
export type IconName = keyof typeof ICONS;
export const Icon = ({ name, scale = 2 }: { name: IconName; scale?: number }) => { const I = ICONS[name]; return <I aria-hidden="true" size={scale * 11} strokeWidth={scale > 4 ? .8 : scale > 2 ? 1.1 : 1.4} />; };

/** Laço de cetim: duas alças, duas pontas e o nó. */
export function Bow({ width = 100 }: { width?: number }) {
  const id = useId();
  const f = (n: string) => `url(#${id}${n})`;
  return (
    <svg aria-hidden="true" className="bow" width={width} height={width * 0.76} viewBox="0 0 200 152">
      <defs>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" className="s-lo" /><stop offset=".34" className="s-hi" /><stop offset=".62" className="s-mid" /><stop offset="1" className="s-lo" /></linearGradient>
        <linearGradient id={`${id}b`} x1="1" y1="0" x2="0" y2="1"><stop offset="0" className="s-mid" /><stop offset=".3" className="s-hi" /><stop offset=".7" className="s-mid" /><stop offset="1" className="s-lo" /></linearGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="s-lo" /><stop offset=".35" className="s-hi" /><stop offset="1" className="s-mid" /></linearGradient>
      </defs>
      <g className="bow-edge">
        <path fill={f('c')} d="M94 60C84 84 68 108 44 132l20-2 8 17C92 122 102 92 104 64z" />
        <path fill={f('c')} d="M106 60c10 24 26 48 50 72l-20-2-8 17C108 122 98 92 96 64z" />
        <path fill={f('a')} d="M96 54C74 26 40 8 17 13 5 16 6 34 9 50c3 18 6 36 20 38 22 3 48-12 67-28z" />
        <path fill={f('b')} d="M104 54c22-28 56-46 79-41 12 3 11 21 8 37-3 18-6 36-20 38-22 3-48-12-67-28z" />
      </g>
      <g className="bow-fold">
        <path d="M92 55C74 44 52 38 33 40M91 59C74 58 54 63 38 73M80 42C68 30 54 24 42 22" />
        <path d="M108 55c18-11 40-17 59-15M109 59c17-1 37 4 53 14M120 42c12-12 26-18 38-20" />
        <path d="M94 76c-6 18-16 34-29 48M106 76c6 18 16 34 29 48" />
      </g>
      <path className="bow-edge" fill={f('c')} d="M88 46c7-5 17-5 24 0 3 7 3 16 0 23-7 5-17 5-24 0-3-7-3-16 0-23z" />
      <path className="bow-fold" d="M95 48c-2 6-2 13 0 19M104 48c2 6 2 13 0 19" />
    </svg>
  );
}

const around = (n: number, rx: number, ry: number) => Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * Math.PI; return [100 + rx * Math.cos(t), 120 + ry * Math.sin(t)] as const; });
/** Moldura oval de renda e pérolas. */
export function Cameo({ icon }: { icon: IconName }) {
  const id = useId();
  return (
    <div className="cameo" aria-hidden="true">
      <svg viewBox="0 0 200 240">
        <defs>
          <radialGradient id={`${id}p`} cx=".35" cy=".3" r=".8"><stop offset="0" className="p-hi" /><stop offset=".55" className="p-mid" /><stop offset="1" className="p-lo" /></radialGradient>
          <radialGradient id={`${id}g`} cx=".5" cy=".4" r=".7"><stop offset="0" className="g-in" /><stop offset="1" className="g-out" /></radialGradient>
        </defs>
        <g className="cameo-lace">{around(40, 87, 107).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="8.500" />)}</g>
        <ellipse className="cameo-lace" cx="100" cy="120" rx="87" ry="107" />
        <g className="cameo-hole">{around(40, 87, 107).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.600" />)}</g>
        <g>{around(52, 77, 96).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.700" fill={`url(#${id}p)`} />)}</g>
        <ellipse className="cameo-glass" cx="100" cy="120" rx="69" ry="88" fill={`url(#${id}g)`} />
      </svg>
      <Icon name={icon} scale={6} />
    </div>
  );
}
export const Spark = () => <svg aria-hidden="true" className="spark" width="15" height="15" viewBox="0 0 20 20"><path d="M10 0c.8 6.500 3 9 10 10-7 1-9.200 3.500-10 10C9.200 13.500 7 11 0 10c7-1 9.200-3.500 10-10z" /></svg>;

export const Button = ({ kind = 'plain', className = '', ...p }: { kind?: 'main' | 'plain' | 'text' } & ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" {...p} className={`btn ${kind} ${className}`} />;
export const Check = ({ on, label, onClick, half }: { on: boolean; half?: boolean; label: string; onClick: () => void }) => (
  <button type="button" className={`check ${on ? 'on' : ''} ${half ? 'half' : ''}`} role="checkbox" aria-checked={half ? 'mixed' : on} aria-label={label} onClick={onClick}><span aria-hidden="true">{half ? '–' : on ? '✓' : ''}</span></button>
);
export const Card = ({ title, action, children, className = '' }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`card ${className}`}>{(title || action) && <header>{title && <h2>{title}</h2>}{action}</header>}{children}</section>
);
export const Nook = ({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) => <section className={`nook ${className}`}><div><h2>{title}</h2><div className="nook-in">{children}</div></div></section>;
export const Empty = ({ icon, children }: { icon: IconName; children: ReactNode }) => <div className="empty"><Cameo icon={icon} /><p>{children}</p></div>;

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>{children(id)}{hint && <small>{hint}</small>}</div>;
}
/** Campo que salva sozinho: ao sair dele ou meio segundo depois da última tecla. */
export function AutoText({ value, onSave, multiline, required, ...p }: { value: string; onSave: (v: string) => void; multiline?: boolean; required?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  const [text, set] = useState(value);
  const saved = useRef(value);
  const latest = useRef({ text, onSave });
  latest.current = { text, onSave };
  useEffect(() => { if (value !== saved.current) { saved.current = value; set(value); } }, [value]);
  const flush = () => {
    const v = latest.current.text;
    if (v === saved.current || (required && !v.trim())) return;
    saved.current = v;
    latest.current.onSave(v);
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => { const t = window.setTimeout(() => flushRef.current(), 600); return () => window.clearTimeout(t); }, [text]);
  useEffect(() => () => flushRef.current(), []);
  const blur = () => { flush(); if (required && !text.trim()) set(saved.current); };
  return multiline
    ? <textarea id={p.id} placeholder={p.placeholder} aria-label={p['aria-label']} rows={Math.min(12, Math.max(3, text.split('\n').length + 1))} value={text} onChange={(e) => set(e.target.value)} onBlur={blur} />
    : <input {...p} value={text} onChange={(e) => set(e.target.value)} onBlur={blur} />;
}
export function Pick<T extends string | number>({ label, value, options, onPick, clearable }: { label: string; value: T | undefined; options: readonly (readonly [T, string])[]; onPick: (v: T | undefined) => void; clearable?: boolean }) {
  return (
    <div className="pick" role="group" aria-label={label}>
      {options.map(([v, name]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onPick(clearable && v === value ? undefined : v)}>{name}</button>)}
    </div>
  );
}
export const Toggle = ({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={on} className="toggle" onClick={() => onChange(!on)}><span><b>{label}</b>{hint && <small>{hint}</small>}</span><i aria-hidden="true" /></button>
);

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="sheet-in"><header><h2 id={id}>{title}</h2><Button kind="text" onClick={onClose}>Fechar</Button></header>{children}</div>
    </dialog>
  );
}
/** Data digitada só vale quando o ano está completo (o navegador avisa a cada tecla). */
export function DateInput({ value, onPick, ...p }: { value: string; onPick: (v: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>) {
  const [text, set] = useState(value);
  useEffect(() => set(value), [value]);
  return <input {...p} type="date" value={text} onChange={(e) => { const v = e.target.value; set(v); if ((v === '' || v >= '2000') && v !== value) onPick(v); }} onBlur={() => set(value)} />;
}
