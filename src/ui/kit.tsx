import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { Archive, BookOpen, CalendarDays, Clock, Coffee, Coins, Feather, Flower2, Gamepad2, Gem, HandHeart, House, LayoutGrid, ListChecks, Mail, NotebookPen, Search, Settings2, type LucideIcon } from 'lucide-react';
import bow from './arte/bow.webp';

const ICONS = { sol: Flower2, caixa: Mail, agenda: CalendarDays, casa: House, moeda: Coins, projetos: Feather, livro: BookOpen, jogo: Gamepad2, morango: Archive, xicara: Coffee, mais: LayoutGrid, nota: NotebookPen, habitos: HandHeart, tarefas: ListChecks, ajustes: Settings2, pontos: Gem, busca: Search, relogio: Clock } satisfies Record<string, LucideIcon>;
export type IconName = keyof typeof ICONS;
export const Icon = ({ name, scale = 2 }: { name: IconName; scale?: number }) => { const I = ICONS[name]; return <I aria-hidden="true" size={scale * 11} strokeWidth={scale > 4 ? .8 : scale > 2 ? 1.1 : 1.4} />; };

/** Único enfeite do app: um laço pequeno. */
export const Bow = ({ width = 100 }: { width?: number }) => <img src={bow} alt="" className="bow" width={width} height={Math.round(width * 1.207)} draggable={false} />;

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
