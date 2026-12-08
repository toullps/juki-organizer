import { useRef, useState, type ReactNode } from 'react';
import { BookOpen, Plus, Star, X } from 'lucide-react';
import type { ReadingItem } from '@/types';
import { usePoster } from '@/features/shows/ShowsPage';
import { norm } from '@/domain/text';
import { splitNames } from '@/domain/readings';
import { cn } from '@/lib/cn';

export function Cover({ fileId, title, className }: { fileId?: string; title: string; className?: string }) {
  const url = usePoster(fileId);
  return (
    <div className={cn('relative grid place-items-center overflow-hidden bg-accent-50', className)}>
      {url ? <img src={url} alt="" className="size-full object-cover" loading="lazy" /> : (
        <div className="flex flex-col items-center gap-2 p-3 text-center">
          <BookOpen className="size-7 text-accent-400" aria-hidden />
          <span className="line-clamp-3 text-xs font-medium text-accent-ink">{title}</span>
        </div>
      )}
    </div>
  );
}

export function Thumb({ fileId, className, onClick }: { fileId: string; className?: string; onClick?: () => void }) {
  const url = usePoster(fileId);
  return (
    <button type="button" onClick={onClick} className={cn('block w-full overflow-hidden rounded-2xl bg-sunken', className)}>
      {url ? <img src={url} alt="" className="w-full object-cover" loading="lazy" /> : <div className="aspect-square animate-pulse" />}
    </button>
  );
}

export function Stars({ value, onChange, size = 'md' }: { value?: number; onChange?: (v: number | undefined) => void; size?: 'sm' | 'md' }) {
  return (
    <div className="flex items-center gap-0.5" role={onChange ? 'radiogroup' : undefined} aria-label="Nota">
      {[1, 2, 3, 4, 5].map((n) => {
        const on = (value ?? 0) >= n;
        const icon = <Star className={cn(size === 'sm' ? 'size-3.5' : 'size-5', on ? 'fill-accent-400 text-accent-400' : 'text-line-strong')} aria-hidden />;
        return onChange ? (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} de 5`} onClick={() => onChange(value === n ? undefined : n)} className="grid size-8 place-items-center rounded-lg hover:bg-sunken">{icon}</button>
        ) : <span key={n}>{icon}</span>;
      })}
    </div>
  );
}

/** Campo de nomes: digite e aperte Enter ou vírgula. */
export function NamesInput({ value, onChange, suggestions, placeholder }: { value: string[]; onChange: (v: string[]) => void; suggestions: string[]; placeholder?: string }) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  const add = (t = text) => { if (t.trim()) onChange(splitNames(t, value)); setText(''); };
  const open = suggestions.filter((s) => !value.some((v) => norm(v) === norm(s)) && (!text || norm(s).includes(norm(text)))).slice(0, 8);
  return (
    <div>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-2 py-1.5 focus-within:border-accent-400 focus-within:ring-3 focus-within:ring-accent-100" onClick={() => ref.current?.focus()}>
        {value.map((n) => (
          <span key={n} className="inline-flex items-center gap-1 rounded-full bg-accent-50 py-0.5 pr-1 pl-2.5 text-sm text-accent-ink">
            {n}
            <button type="button" className="grid size-5 place-items-center rounded-full hover:bg-accent-100" aria-label={`Tirar ${n}`} onClick={(e) => { e.stopPropagation(); onChange(value.filter((x) => x !== n)); }}><X className="size-3" /></button>
          </span>
        ))}
        <input ref={ref} value={text} placeholder={value.length ? '' : placeholder}
          onChange={(e) => { const v = e.target.value; if (/[,;]/.test(v)) add(v); else setText(v); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); add(); }
            else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => add()}
          className="h-8 min-w-28 flex-1 bg-transparent px-1 text-[0.95rem] text-ink outline-none placeholder:text-faint" aria-label="Adicionar nome" />
      </div>
      {open.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {open.map((s) => <button key={s} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onChange(splitNames(s, value))} className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-strong px-2.5 py-0.5 text-xs text-muted hover:border-accent-400 hover:text-accent-ink"><Plus className="size-3" />{s}</button>)}
        </div>
      )}
    </div>
  );
}

/** Escolher várias categorias e criar novas na hora. */
export function CategoryPicker({ all, value, onChange }: { all: string[]; value: string[]; onChange: (v: string[]) => void }) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const has = (c: string) => value.some((v) => norm(v) === norm(c));
  const options = [...all, ...value.filter((v) => !all.some((a) => norm(a) === norm(v)))];
  const create = () => { const t = text.trim(); if (t && !has(t)) onChange([...value, t]); setText(''); setAdding(false); };
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((c) => (
        <button key={c} type="button" aria-pressed={has(c)} onClick={() => onChange(has(c) ? value.filter((v) => norm(v) !== norm(c)) : [...value, c])}
          className={cn('h-8 rounded-full border px-3 text-sm transition-colors', has(c) ? 'border-transparent bg-primary text-white' : 'border-line text-muted hover:text-ink')}>{c}</button>
      ))}
      {adding ? (
        <span className="inline-flex items-center gap-1">
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); create(); } if (e.key === 'Escape') setAdding(false); }} onBlur={create}
            placeholder="Nome da categoria" className="h-8 w-40 rounded-full border border-accent-400 bg-surface px-3 text-sm text-ink outline-none" />
        </span>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-line-strong px-3 text-sm text-accent-ink hover:bg-accent-50"><Plus className="size-3.5" />Nova categoria</button>
      )}
      {options.length === 0 && !adding && <span className="self-center text-xs text-faint">Crie as categorias do seu jeito: AU, enemies to lovers, fluff…</span>}
    </div>
  );
}

export function Chip({ children, onClick, tone = 'neutral' }: { children: ReactNode; onClick?: () => void; tone?: 'neutral' | 'accent' }) {
  const cls = cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', tone === 'accent' ? 'bg-accent-50 text-accent-ink' : 'bg-sunken text-muted', onClick && 'hover:ring-1 hover:ring-accent-200');
  return onClick ? <button type="button" onClick={onClick} className={cls}>{children}</button> : <span className={cls}>{children}</span>;
}

export const subtitleOf = (r: ReadingItem) => [r.author, r.fandom].filter(Boolean).join(' · ');
