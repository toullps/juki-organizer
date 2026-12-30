import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import art from './art.json';

export type IconName = keyof typeof art.icons;
interface Pixels { w: number; h: number; p: Record<string, string> }
const Draw = ({ art: a, width, className }: { art: Pixels; width: number; className?: string }) => (
  <svg aria-hidden="true" className={`px ${className ?? ''}`} width={width} height={(width * a.h) / a.w} viewBox={`0 0 ${a.w} ${a.h}`} shapeRendering="crispEdges">
    {Object.entries(a.p).map(([k, d]) => <path key={k} className={`c-${k}`} d={d} />)}
  </svg>
);
export const Icon = ({ name, scale = 2 }: { name: IconName; scale?: number }) => <Draw art={art.icons[name]} width={art.icons[name].w * scale} />;
export const Bow = ({ width = 100 }: { width?: number }) => <Draw art={art.bow} width={width} className="bow" />;
export function Lace({ flip }: { flip?: boolean }) {
  const id = useId();
  return (
    <svg aria-hidden="true" className="lace" width="100%" height="22" style={flip ? { transform: 'scaleY(-1)' } : undefined}>
      <defs><pattern id={id} width="28" height="22" patternUnits="userSpaceOnUse">
        <path className="lace-body" d="M0 -1V8.500a3 3 0 0 1 3 3a4 4 0 0 0 5 4a6 5 0 0 0 12 0a4 4 0 0 0 5 -4a3 3 0 0 1 3 -3V-1z" />
        <g className="lace-hole"><circle cx="14" cy="13.500" r="2.200" /><circle cx="7.500" cy="9" r="1.500" /><circle cx="20.500" cy="9" r="1.500" /><circle cx="0" cy="4" r="1.500" /><circle cx="28" cy="4" r="1.500" /></g>
        <path className="lace-stitch" d="M0 .8h28" />
      </pattern></defs>
      <rect width="100%" height="22" fill={`url(#${id})`} />
    </svg>
  );
}

export const Button = ({ kind = 'plain', className = '', ...p }: { kind?: 'main' | 'plain' | 'text' } & ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" {...p} className={`btn ${kind} ${className}`} />;
export const Check = ({ on, label, onClick, half }: { on: boolean; half?: boolean; label: string; onClick: () => void }) => (
  <button type="button" className={`check ${on ? 'on' : ''} ${half ? 'half' : ''}`} role="checkbox" aria-checked={half ? 'mixed' : on} aria-label={label} onClick={onClick}><span aria-hidden="true">{half ? '–' : on ? '✓' : ''}</span></button>
);
export const Card = ({ title, action, children, className = '' }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`card ${className}`}>{(title || action) && <header>{title && <h2>{title}</h2>}{action}</header>}{children}</section>
);
export const Nook = ({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) => <section className={`nook ${className}`}><div><h2>{title}</h2><div className="nook-in">{children}</div></div></section>;
export const Empty = ({ icon, children }: { icon: IconName; children: ReactNode }) => <div className="empty"><Icon name={icon} scale={4} /><p>{children}</p></div>;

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
