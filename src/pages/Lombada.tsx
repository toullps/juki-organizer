import { useEffect, useState, type CSSProperties } from 'react';
import { coverTone, mixed, SEARCH } from '../core/covers';
import type { Media } from '../core/model';
import { photoOk } from '../core/photo';
import { clothOf, colorsOf, spineLines, type RGB } from '../core/spine';
import { Icon } from '../ui/kit';
import { iconOf } from './Biblioteca';

type Kind = 'book' | 'show' | 'game' | 'disc' | 'fic' | 'other';
const kindOf = (m: Media): Kind => (SEARCH[m.shelf] === 'music' ? 'disc' : ['book', 'show', 'game', 'fic'].includes(m.shelf) ? (m.shelf as Kind) : 'other');
/** Quanto ocupam, em rem, o enfeite de cima e o de baixo. */
const ENDS: Record<Kind, [number, number]> = { book: [2.2, 1.5], show: [2.5, 1.5], game: [1.7, 1.7], disc: [1.4, 1.5], fic: [0.5, 1.6], other: [1.6, 0.5] };
// A letra da lombada tem .92rem; aqui sai a largura do texto em rem, do jeito que aparece: em minúsculas.
let pen: CanvasRenderingContext2D | null | undefined;
const size = (t: string) => { pen ??= document.createElement('canvas').getContext('2d'); if (!pen) return t.length * 0.55; pen.font = "600 92px 'Inter Variable', system-ui, sans-serif"; return pen.measureText(t.toLowerCase()).width / 100; };
/** Tamanho da lombada, em rem. Nome comprido tira os enfeites primeiro e só depois engrossa. */
export function spineSize(m: Media, book: number) {
  const kind = kindOf(m), n = mixed(`${m.title}.`), tall = book * (kind === 'disc' ? 0.68 : 0.88 + (n % 5) * 0.025);
  const split = ([top, foot]: [number, number]) => { const room = tall - top - foot - (kind === 'show' ? 0.85 : kind === 'fic' ? 1.2 : 0.5); return { top, foot, lines: spineLines(m.title, room, 5, size), tight: m.title.split(/\s+/).some((w) => size(w) > room) }; };
  const full = split(ENDS[kind]), bare = full.tight || full.lines.length > 2, small = split([0.9, 0.5]), got = !bare ? full : small.tight ? split([0.4, 0.2]) : small;
  return { kind, tall, ...got, bare, wide: got.lines.length * 1.07 + (kind === 'show' ? 1.65 : 1.15) + ((n >>> 4) % 4) * 0.12 };
}

// As cores de cada capa são lidas uma vez só por visita.
const seen = new Map<string, RGB[]>();
const keyOf = (src: string) => `${src.length}|${src.slice(-40)}`;
async function read(src: string): Promise<RGB[]> {
  const img = new Image(), w = 24, h = 36;
  img.src = src;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const x = canvas.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, w, h);
  return colorsOf(x.getImageData(0, 0, w, h).data, w);
}
function useColors(src?: string): RGB[] | undefined {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!src || seen.has(keyOf(src))) return;
    let on = true;
    void read(src).catch((): RGB[] => []).then((c) => { seen.set(keyOf(src), c); if (on) redraw((n) => n + 1); });
    return () => { on = false; };
  }, [src]);
  return src ? seen.get(keyOf(src)) : undefined;
}
/** A lombada de um item, feita da capa. `book` é a altura da prateleira em rem. */
export function Lombada({ m, book }: { m: Media; book: number }) {
  const src = photoOk(m.image) ? m.image : undefined, cloth = clothOf(useColors(src) ?? [], m.spine);
  const { kind, top, foot, tall, lines, wide, bare } = spineSize(m, book);
  const style = { '--tall': `${tall}rem`, '--wide': `${wide}rem`, '--top': `${top}rem`, '--foot': `${foot}rem`, ...(src ? { '--art': `url("${src}")` } : {}), ...(cloth ? { '--cloth': cloth.base, '--ink2': cloth.ink, '--trim': cloth.trim } : {}) } as CSSProperties;
  const icon = bare ? null : <Icon name={iconOf(m.shelf)} scale={1.5} />, art = src ? 'spine-art' : '';
  const up = kind === 'book' || kind === 'show' || kind === 'disc';
  return <span className={`spine k-${kind} m${coverTone(m.title, m.spine)}`} style={style} aria-hidden="true">
    <i className={`spine-top ${up ? art : ''}`}>{kind === 'game' || kind === 'other' || (up && !src && kind !== 'disc') ? icon : null}</i>
    <b>{lines.map((l, i) => <span key={i}>{l}</span>)}</b>
    <i className={`spine-foot ${kind === 'game' ? art : ''}`}>{kind === 'fic' || kind === 'disc' || ((kind === 'book' || kind === 'show') && src) ? icon : null}</i>
  </span>;
}
