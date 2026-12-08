import { forwardRef, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Check, X, Inbox, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

// ---------------- Botões ----------------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
type Size = 'sm' | 'md' | 'lg';

const variantCls: Record<Variant, string> = {
  primary: 'bg-primary text-primary-ink hover:bg-primary-hover shadow-softsm',
  secondary: 'bg-surface text-ink border border-line-strong hover:bg-sunken',
  ghost: 'text-ink hover:bg-sunken',
  danger: 'bg-danger-bg text-danger hover:brightness-95',
  soft: 'bg-accent-50 text-accent-ink hover:bg-accent-100',
};
const sizeCls: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5 rounded-xl',
  md: 'h-11 px-4 text-[0.938rem] gap-2 rounded-xl',
  lg: 'h-12 px-5 text-base gap-2 rounded-2xl',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon: Icon, iconRight: IconR, block, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex select-none items-center justify-center font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50',
        variantCls[variant],
        sizeCls[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {Icon && <Icon className={size === 'sm' ? 'size-4' : 'size-[1.125rem]'} aria-hidden />}
      {children}
      {IconR && <IconR className="size-4" aria-hidden />}
    </button>
  );
});

export function IconButton({ icon: Icon, label, className, size = 'md', active, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; size?: 'sm' | 'md'; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-sunken hover:text-ink',
        size === 'sm' ? 'size-9' : 'size-11',
        active && 'bg-accent-50 text-accent-ink',
        className,
      )}
      {...rest}
    >
      <Icon className={size === 'sm' ? 'size-4' : 'size-5'} aria-hidden />
    </button>
  );
}

// ---------------- Cartões ----------------
export function Card({ className, children, as: As = 'section', ...rest }: { className?: string; children: ReactNode; as?: 'section' | 'div' | 'article' } & React.HTMLAttributes<HTMLElement>) {
  return (
    <As className={cn('min-w-0 rounded-card border border-line bg-surface shadow-softsm', className)} {...rest}>
      {children}
    </As>
  );
}

export function CardHeader({ title, icon: Icon, action, subtitle, className }: { title: ReactNode; icon?: LucideIcon; action?: ReactNode; subtitle?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 px-5 pt-4 pb-2', className)}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-[0.95rem] font-semibold text-ink">
          {Icon && <Icon className="size-[1.05rem] text-accent-600" aria-hidden />}
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/** Cartão com faixa colorida no topo (inspirado em quadros de tarefas acadêmicas). */
export function BandCard({ band, bandRight, color = 'var(--accent-400)', children, className, onClick }: { band: ReactNode; bandRight?: ReactNode; color?: string; children: ReactNode; className?: string; onClick?: () => void }) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp onClick={onClick} className={cn('block w-full overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-softsm transition-shadow', onClick && 'hover:shadow-soft', className)}>
      <div className="flex items-center justify-between gap-2 px-4 py-1.5 text-xs font-semibold text-white" style={{ background: color }}>
        <span className="truncate">{band}</span>
        {bandRight && <span className="shrink-0 opacity-95">{bandRight}</span>}
      </div>
      <div className="p-4">{children}</div>
    </Comp>
  );
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'accent', onClick }: { label: string; value: ReactNode; hint?: ReactNode; icon?: LucideIcon; tone?: 'accent' | 'ok' | 'warn' | 'info' | 'danger' | 'neutral'; onClick?: () => void }) {
  const toneCls = { accent: 'bg-accent-50 text-accent-ink', ok: 'bg-ok-bg text-ok', warn: 'bg-warn-bg text-warn', info: 'bg-info-bg text-info', danger: 'bg-danger-bg text-danger', neutral: 'bg-sunken text-muted' }[tone];
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp onClick={onClick} className={cn('flex min-w-0 flex-col gap-2 rounded-2xl border border-line bg-surface p-4 text-left shadow-softsm', onClick && 'transition-shadow hover:shadow-soft')}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.8rem] font-medium text-muted">{label}</span>
        {Icon && (
          <span className={cn('grid size-8 place-items-center rounded-xl', toneCls)}>
            <Icon className="size-4" aria-hidden />
          </span>
        )}
      </div>
      <div className="truncate text-xl font-semibold tracking-tight text-ink">{value}</div>
      {hint && <div className="truncate text-xs text-muted">{hint}</div>}
    </Comp>
  );
}

// ---------------- Etiquetas ----------------
type Tone = 'accent' | 'ok' | 'warn' | 'danger' | 'info' | 'neutral';
const tagTone: Record<Tone, string> = {
  accent: 'bg-accent-50 text-accent-ink',
  ok: 'bg-ok-bg text-ok',
  warn: 'bg-warn-bg text-warn',
  danger: 'bg-danger-bg text-danger',
  info: 'bg-info-bg text-info',
  neutral: 'bg-sunken text-muted',
};
export function Tag({ children, tone = 'neutral', className, dot, icon: Icon }: { children: ReactNode; tone?: Tone; className?: string; dot?: string; icon?: LucideIcon }) {
  return (
    <span className={cn('inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[0.72rem] leading-5 font-medium whitespace-nowrap', tagTone[tone], className)}>
      {dot && <span className="size-1.5 shrink-0 rounded-full" style={{ background: dot }} />}
      {Icon && <Icon className="size-3" aria-hidden />}
      <span className="truncate">{children}</span>
    </span>
  );
}

// ---------------- Progresso ----------------
export function ProgressBar({ value, className, color, label }: { value: number; className?: string; color?: string; label?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-sunken', className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="h-full rounded-full bg-accent-400 transition-[width] duration-500" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

export function ProgressRing({ value, size = 44, stroke = 5, children, label }: { value: number; size?: number; stroke?: number; children?: ReactNode; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} role="progressbar" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--sunken)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent-400)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} className="transition-[stroke-dashoffset] duration-500" />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-[0.7rem] font-semibold text-ink">{children}</div>
    </div>
  );
}

// ---------------- Formulários ----------------
/**
 * Rótulo + campo. Use `group` quando o conteúdo for um conjunto de botões
 * (chips, estrelas, segmentos): um <label> em volta faria o clique "vazio"
 * acionar o primeiro botão.
 */
export function Field({ label, hint, children, className, optional, group }: { label: string; hint?: ReactNode; children: ReactNode; className?: string; optional?: boolean; group?: boolean }) {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className={cn('flex min-w-0 flex-col gap-1.5', className)} {...(group ? { role: 'group', 'aria-label': label } : {})}>
      <span className="text-sm font-medium text-ink">
        {label}
        {optional && <span className="ml-1 font-normal text-faint">(opcional)</span>}
      </span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </Tag>
  );
}

const inputCls = 'w-full min-w-0 rounded-xl border border-line-strong bg-surface px-3.5 py-2.5 text-[0.95rem] text-ink placeholder:text-faint outline-none transition-colors focus:border-accent-400 focus:ring-3 focus:ring-accent-100';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cn(inputCls, 'h-11 py-0', className)} {...rest} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cn(inputCls, 'min-h-24 leading-relaxed', className)} {...rest} />;
});
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(inputCls, 'h-11 appearance-none bg-[length:16px] bg-[right_0.75rem_center] bg-no-repeat py-0 pr-9', className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23827780' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }} {...rest}>
      {children}
    </select>
  );
}

export function MoneyInput({ value, onChange, ...rest }: { value: string; onChange: (v: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm text-muted">R$</span>
      <Input inputMode="decimal" placeholder="0,00" value={value} onChange={(e) => onChange(e.target.value)} className="pl-10" {...rest} />
    </div>
  );
}

export function Switch({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <div className="text-[0.95rem] font-medium text-ink">{label}</div>
        {description && <div className="text-sm text-muted">{description}</div>}
      </label>
      <button
        id={id}
        role="switch"
        type="button"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', checked ? 'bg-primary' : 'bg-line-strong')}
      >
        <span className={cn('absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} />
      </button>
    </div>
  );
}

/** Caixa de conclusão redonda com área de toque confortável. */
export function CheckCircle({ checked, onChange, label, color, size = 'md' }: { checked: boolean; onChange: () => void; label: string; color?: string; size?: 'sm' | 'md' }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      className="group -m-2 grid shrink-0 place-items-center p-2"
    >
      <span
        className={cn(
          'grid place-items-center rounded-full border-2 transition-colors',
          size === 'sm' ? 'size-5' : 'size-[1.4rem]',
          checked ? 'border-transparent bg-accent-400 text-white' : 'border-line-strong group-hover:border-accent-400',
        )}
        style={checked && color ? { background: color } : !checked && color ? { borderColor: color } : undefined}
      >
        {checked && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
      </span>
    </button>
  );
}

// ---------------- Segmentos / abas ----------------
export function Segmented<T extends string>({ value, onChange, options, className, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: LucideIcon; count?: number }[]; className?: string; size?: 'sm' | 'md' }) {
  return (
    <div className={cn('no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-sunken p-1', className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-xl font-medium whitespace-nowrap transition-colors',
            size === 'sm' ? 'h-8 px-3 text-[0.8rem]' : 'h-9 px-3.5 text-sm',
            value === o.value ? 'bg-surface text-ink shadow-softsm' : 'text-muted hover:text-ink',
          )}
        >
          {o.icon && <o.icon className="size-4" aria-hidden />}
          {o.label}
          {o.count !== undefined && o.count > 0 && <span className="rounded-full bg-accent-50 px-1.5 text-[0.7rem] text-accent-ink">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: LucideIcon }[] }) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto border-b border-line px-1" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'relative inline-flex h-11 shrink-0 items-center gap-1.5 px-3 text-sm font-medium whitespace-nowrap transition-colors',
            value === o.value ? 'text-ink' : 'text-muted hover:text-ink',
          )}
        >
          {o.icon && <o.icon className="size-4" aria-hidden />}
          {o.label}
          {value === o.value && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent-600" />}
        </button>
      ))}
    </div>
  );
}

// ---------------- Estados vazios ----------------
export function Empty({ icon: Icon = Inbox, title, text, action }: { icon?: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-accent-50 text-accent-600">
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="font-medium text-ink">{title}</p>
      {text && <p className="max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

// ---------------- Modal / folha inferior ----------------
export function Modal({ open, onClose, title, children, footer, size = 'md', description }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl'; description?: ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.setTimeout(() => {
      const el = panelRef.current?.querySelector<HTMLElement>('[data-autofocus], input:not([type=checkbox]), textarea, select, button');
      el?.focus();
    }, 30);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  const width = { sm: 'md:max-w-md', md: 'md:max-w-lg', lg: 'md:max-w-2xl', xl: 'md:max-w-4xl' }[size];
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6" role="presentation">
      <div className="anim-fade absolute inset-0 bg-[#28232b]/35 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn('anim-sheet relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl border border-line bg-surface shadow-float md:rounded-3xl', width)}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-2 md:px-6 md:pt-5">
          <div className="min-w-0">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong md:hidden" aria-hidden />
            <h2 id={titleId} className="text-lg font-semibold text-ink">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
          <IconButton icon={X} label="Fechar" onClick={onClose} className="-mr-2" />
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-5 pb-4 md:px-6">{children}</div>
        {footer && <div className="pb-safe flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3 md:px-6">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ---------------- Confirmação ----------------
let confirmImpl: ((opts: ConfirmOpts) => Promise<boolean>) | null = null;
interface ConfirmOpts { title: string; text?: string; confirmLabel?: string; danger?: boolean }

export function confirmAction(opts: ConfirmOpts): Promise<boolean> {
  if (!confirmImpl) return Promise.resolve(window.confirm(opts.title));
  return confirmImpl(opts);
}

export function ConfirmHost() {
  const [state, setState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  useEffect(() => {
    confirmImpl = (opts) => new Promise((resolve) => setState({ ...opts, resolve }));
    return () => {
      confirmImpl = null;
    };
  }, []);
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  return (
    <Modal
      open={!!state}
      onClose={() => close(false)}
      title={state?.title ?? ''}
      size="sm"
      footer={
        <>
          <Button onClick={() => close(false)}>Voltar</Button>
          <Button variant={state?.danger ? 'danger' : 'primary'} onClick={() => close(true)} data-autofocus>
            {state?.confirmLabel ?? 'Confirmar'}
          </Button>
        </>
      }
    >
      {state?.text && <p className="text-[0.95rem] text-muted">{state.text}</p>}
    </Modal>
  );
}

// ---------------- Cabeçalho de página ----------------
export function PageHeader({ title, subtitle, actions, icon: Icon, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; icon?: LucideIcon; eyebrow?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3 md:mb-6">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-sm text-muted">{eyebrow}</div>}
        <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight text-ink md:text-[1.75rem]">
          {Icon && <Icon className="size-6 text-accent-600" aria-hidden />}
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-[0.95rem] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-2 flex items-center justify-between gap-2', className)}>
      <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{children}</h3>
      {action}
    </div>
  );
}

export function DemoBadge() {
  return <Tag tone="info">exemplo fictício</Tag>;
}

export function Notice({ tone = 'info', icon: Icon, children, className }: { tone?: Tone; icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex gap-3 rounded-2xl px-4 py-3 text-sm', tagTone[tone], className)}>
      {Icon && <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />}
      <div className="min-w-0 leading-relaxed">{children}</div>
    </div>
  );
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  if (children === undefined || children === null || children === '') return null;
  return (
    <div className="flex flex-col gap-0.5 py-1.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-[0.95rem] break-words text-ink">{children}</dd>
    </div>
  );
}

export function Menu({ trigger, items }: { trigger: (props: { onClick: () => void; 'aria-expanded': boolean }) => ReactNode; items: { label: string; icon?: LucideIcon; onClick: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      {trigger({ onClick: () => setOpen((o) => !o), 'aria-expanded': open })}
      {open && (
        <div role="menu" className="anim-fade absolute right-0 z-40 mt-1 min-w-52 overflow-hidden rounded-2xl border border-line bg-surface p-1 shadow-float">
          {items.map((it) => (
            <button
              key={it.label}
              role="menuitem"
              type="button"
              onClick={() => {
                setOpen(false);
                it.onClick();
              }}
              className={cn('flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-sunken', it.danger ? 'text-danger' : 'text-ink')}
            >
              {it.icon && <it.icon className="size-4 opacity-80" aria-hidden />}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
