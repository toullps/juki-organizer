import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { ShoppingCartIcon, CarIcon, HandbagIcon, ArrowsClockwiseIcon, DropIcon, BarcodeIcon, ForkKnifeIcon, ToothIcon, PillIcon, BarbellIcon, BedIcon, HandHeartIcon, ArchiveIcon, LightningIcon, ArrowBendDownRightIcon, EyeIcon, PlusCircleIcon, FlowerTulipIcon, BellSimpleIcon, BookOpenIcon, BooksIcon, BriefcaseIcon, CalendarBlankIcon, CheckSquareIcon, ClockIcon, CoffeeIcon, CreditCardIcon, CrownSimpleIcon, FeatherIcon, FlagIcon, FlowerLotusIcon, FolderSimpleIcon, GameControllerIcon, GearSixIcon, GiftIcon, GraduationCapIcon, HeartIcon, HourglassMediumIcon, HouseSimpleIcon, MagnifyingGlassIcon, MonitorPlayIcon, MoonIcon, MusicNotesIcon, NotePencilIcon, PaintBrushIcon, PlantIcon, SlidersHorizontalIcon, ImageIcon, QuotesIcon, TimerIcon, LinkSimpleIcon, PushPinIcon, StickerIcon, CalendarHeartIcon, DotsSixVerticalIcon, PlusIcon, SparkleIcon, SquareSplitHorizontalIcon, SquaresFourIcon, StarIcon, SunIcon, WalletIcon, UsersIcon, SmileyIcon, ChatCircleIcon, TrashSimpleIcon, ListBulletsIcon, CaretLeftIcon, CaretRightIcon, type Icon as Glyph } from '@phosphor-icons/react';

import type { Emblem } from '../core/model';
import { PixelCells, pixelRows } from './pixel';
import { MyDoll } from './doll';

const ICONS = { carrinho: ShoppingCartIcon, carro: CarIcon, sacola: HandbagIcon, repete: ArrowsClockwiseIcon, agua: DropIcon, comida: ForkKnifeIcon, codigo: BarcodeIcon, dente: ToothIcon, remedio: PillIcon, treino: BarbellIcon, sono: BedIcon, cuidado: HandHeartIcon, us: UsersIcon, reagir: SmileyIcon, conversa: ChatCircleIcon, apagar: TrashSimpleIcon, lista: ListBulletsIcon, antes: CaretLeftIcon, depois: CaretRightIcon, arrumar: SlidersHorizontalIcon, foto: ImageIcon, frase: QuotesIcon, timer: TimerIcon, link: LinkSimpleIcon, fixar: PushPinIcon, enfeite: StickerIcon, falta: CalendarHeartIcon, pegar: DotsSixVerticalIcon, aviso: BellSimpleIcon, tulipa: FlowerTulipIcon, energia: LightningIcon, seta: ArrowBendDownRightIcon, olho: EyeIcon, anotar: PlusCircleIcon, sol: SunIcon, agenda: CalendarBlankIcon, casa: HouseSimpleIcon, moeda: WalletIcon, projetos: FolderSimpleIcon, livro: BookOpenIcon, jogo: GameControllerIcon, morango: ArchiveIcon, xicara: CoffeeIcon, mais: SquaresFourIcon, nota: NotePencilIcon, habitos: PlantIcon, tarefas: CheckSquareIcon, ajustes: GearSixIcon, pontos: SparkleIcon, busca: MagnifyingGlassIcon, relogio: ClockIcon, lua: MoonIcon, dia: SunIcon, soma: PlusIcon, cartao: CreditCardIcon, desejo: HeartIcon, favorito: StarIcon, loja: GiftIcon, presente: GiftIcon, biblioteca: BooksIcon, trabalho: BriefcaseIcon, coroa: CrownSimpleIcon, pena: FeatherIcon, meta: FlagIcon, estudos: GraduationCapIcon, revisao: HourglassMediumIcon, tela: MonitorPlayIcon, musica: MusicNotesIcon, criar: PaintBrushIcon, laco: FlowerLotusIcon, areas: SquareSplitHorizontalIcon } satisfies Record<string, Glyph>;
export type IconName = keyof typeof ICONS;
export const Icon = ({ name, scale = 2, full }: { name: IconName; scale?: number; full?: boolean }) => { const I = ICONS[name]; return <I aria-hidden="true" size={`${scale * 0.65}rem`} weight={full ? 'fill' : 'regular'} />; };

/** Desenho em traço fino, para o canto dos cartões. O enfeite escolhido em Ajustes aparece por CSS. */
const CHARMS = {
  tulipa: 'M60 58c-17 0-27-10-27-27V12c7 0 13 3 17 8L60 6l10 14c4-5 10-8 17-8v19c0 17-10 27-27 27ZM60 58v32M60 82c-4-10-13-15-25-15 2 11 11 17 25 15ZM60 82c4-10 13-15 25-15-2 11-11 17-25 15Z',
  laco: 'M53 33C40 14 20 5 9 10c-7 4-5 32 1 39 9 7 30-1 43-9M67 33c13-19 33-28 44-23 7 4 5 32-1 39-9 7-30-1-43-9M53 31c4-3 10-3 14 0 3 4 3 8 0 12-4 3-10 3-14 0-3-4-3-8 0-12ZM52 35C40 31 27 27 17 28M52 39c-10 1-20 4-29 8M68 35c12-4 25-8 35-7M68 39c10 1 20 4 29 8M54 44C48 58 40 72 27 85l13-1 6 8c8-14 13-30 14-47M66 44c6 14 14 28 27 41l-13-1-6 8C66 78 61 62 60 45',
  coracao: 'M60 88C28 66 14 48 14 30 14 16 24 8 36 8c11 0 19 7 24 17C65 15 73 8 84 8c12 0 22 8 22 22 0 18-14 36-46 58ZM60 72C38 56 27 44 27 31c0-7 5-11 11-11',
  lua: 'M76 80A40 40 0 1 1 62 8c-14 8-21 20-21 34 0 20 14 36 35 38ZM86 20l3 8 8 3-8 3-3 8-3-8-8-3 8-3ZM102 50l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z',
  flor: 'M60 36c-8-8-10-22 0-30 10 8 8 22 0 30ZM60 36c5-10 17-17 28-11-3 12-17 16-28 11ZM60 36c11-1 24 6 25 18-12 2-23-7-25-18ZM60 36c2 11-3 24-15 27-5-11 4-23 15-27ZM60 36c-11 4-25-1-28-12 11-5 24 2 28 12ZM60 48c2 14 0 28-6 42M58 76c-10-8-20-8-28-4 8 8 18 10 27 7',
};
export type CharmName = keyof typeof CHARMS | Emblem;
/** Os símbolos góticos são em pixel art e ocupam o mesmo lugar dos desenhos em traço. */
const EMBLEM_IDS: Emblem[] = ['morcego', 'caveira', 'rosa', 'vela'];
const isEmblem = (n: CharmName): n is Emblem => (EMBLEM_IDS as string[]).includes(n);
function PixelMark({ name }: { name: Emblem }) {
  const rows = pixelRows(name), k = Math.min(120 / rows[0].length, 96 / rows.length);
  return <g transform={`translate(${(120 - k * rows[0].length) / 2} ${(96 - k * rows.length) / 2}) scale(${k})`} stroke="none" shapeRendering="crispEdges"><PixelCells rows={rows} /></g>;
}
export const LineBow = ({ className = 'line-bow', only }: { className?: string; only?: CharmName }) => <svg className={`${className} charm`} data-only={only} viewBox="0 0 120 96" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{(only ? [only] : [...Object.keys(CHARMS) as CharmName[], ...EMBLEM_IDS]).map((n) => <g key={n} className={n}>{isEmblem(n) ? <PixelMark name={n} /> : <path d={CHARMS[n]} />}</g>)}</svg>;

export const Button = ({ kind = 'plain', className = '', ...p }: { kind?: 'main' | 'plain' | 'text' } & ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" {...p} className={`btn ${kind} ${className}`} />;
export const Check = ({ on, label, onClick, half }: { on: boolean; half?: boolean; label: string; onClick: () => void }) => (
  <button type="button" className={`check ${on ? 'on' : ''} ${half ? 'half' : ''}`} role="checkbox" aria-checked={half ? 'mixed' : on} aria-label={label} onClick={onClick}><span aria-hidden="true">{half ? '–' : on ? '✓' : ''}</span></button>
);
export const Card = ({ title, icon, action, children, className = '' }: { title?: string; icon?: IconName; action?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`card ${className}`}>{(title || action) && <header>{title && <h2>{icon && <Icon name={icon} />}{title}</h2>}{action}</header>}{children}</section>
);
export const Nook = ({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) => <section className={`nook ${className}`}><div><h2>{title}</h2><div className="nook-in">{children}</div></div></section>;
export const Empty = ({ icon, children }: { icon: IconName; children: ReactNode }) => <div className="empty"><Icon name={icon} scale={4} /><MyDoll /><p>{children}</p></div>;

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
    ? <textarea id={p.id} maxLength={p.maxLength} placeholder={p.placeholder} aria-label={p['aria-label']} rows={Math.min(12, Math.max(3, text.split('\n').length + 1))} value={text} onChange={(e) => set(e.target.value)} onBlur={blur} />
    : <input {...p} value={text} onChange={(e) => set(e.target.value)} onBlur={blur} />;
}
export function Pick<T extends string | number>({ label, value, options, onPick, clearable, className = '' }: { label: string; value: T | undefined; options: readonly (readonly [T, string])[]; onPick: (v: T | undefined) => void; clearable?: boolean; className?: string }) {
  return (
    <div className={`pick ${className}`} role="group" aria-label={label}>
      {options.map(([v, name]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onPick(clearable && v === value ? undefined : v)}>{name}</button>)}
    </div>
  );
}
export const Toggle = ({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={on} className="toggle" onClick={() => onChange(!on)}><span><b>{label}</b>{hint && <small>{hint}</small>}</span><i aria-hidden="true" /></button>
);

/** Um aviso aparece por cima da janela aberta: tocar nele não pode fechar o que a pessoa está escrevendo. */
const onNotice = (x: number, y: number) => [...document.querySelectorAll('.toast, .news-card')].some((el) => { const r = el.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === ref.current && !onNotice(e.clientX, e.clientY)) onClose(); }}>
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

/** Círculo do timer: esvazia conforme o tempo passa. */
export const Ring = ({ left, children }: { left: number; children: ReactNode }) => (
  <div className="ring"><svg viewBox="0 0 120 120" aria-hidden="true" fill="none" strokeWidth="5" strokeLinecap="round"><circle cx="60" cy="60" r="55" className="ring-back" />{left > 0 && <circle cx="60" cy="60" r="55" pathLength="100" strokeDasharray={`${Math.min(100, left * 100)} 200`} className="ring-left" transform="rotate(-90 60 60)" />}</svg><div>{children}</div></div>
);
/** Tela de celular em pé. */
export function useNarrow() {
  const [query] = useState(() => window.matchMedia('(max-width: 700px)'));
  const [narrow, set] = useState(query.matches);
  useEffect(() => { const on = () => set(query.matches); query.addEventListener('change', on); return () => query.removeEventListener('change', on); }, [query]);
  return narrow;
}
