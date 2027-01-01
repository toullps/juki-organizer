import { useId } from 'react';
import { CIRCLE, cutOk, doodleOf, plateOf, type DoodleId } from '../core/plate';
import { photoOk } from '../core/photo';
import type { Meal, MealTime } from '../core/model';
import { useSettings } from '../app/store';
import { doodleSvg, palOf, plateSvg, sceneSvg, servedSvg, wrap } from './plates';

export const useGoth = () => useSettings().palette === 'gotico';
/** Os desenhos são textos fixos do app; nada que a pessoa escreve entra aqui. */
const Draw = ({ svg }: { svg: string }) => <g dangerouslySetInnerHTML={{ __html: svg }} />;
export function Doodle({ id, className = 'doodle' }: { id: DoodleId; className?: string }) {
  const goth = useGoth();
  return <svg className={className} viewBox="0 0 32 32" aria-hidden="true"><Draw svg={doodleSvg(id, goth)} /></svg>;
}
/** Onde a comida fica: o quadrado do recorte no meio do prato. */
const FOOD = 62, EDGE = (100 - FOOD) / 2;
type Dish = Pick<Meal, 'plate' | 'scene' | 'image' | 'cut'>;
/** O pratinho inteiro: fundo, prato e a foto recortada, ou os desenhos do que foi anotado. */
export function Dish({ at, of, names = [], className = 'dish' }: { at: MealTime; of?: Dish; names?: string[]; className?: string }) {
  const goth = useGoth(), p = palOf(goth), id = useId().replace(/\W/g, ''), { plate, scene } = plateOf(at, goth, of);
  const cut = cutOk(of?.cut) ? of.cut : CIRCLE;
  return <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
    <Draw svg={sceneSvg(scene, p) + plateSvg(plate, p) + (photoOk(of?.image) ? '' : servedSvg([...new Set(names.map(doodleOf))], p))} />
    {photoOk(of?.image) && <svg x={EDGE} y={EDGE + 2} width={FOOD} height={FOOD} viewBox="0 0 100 100" overflow="visible"><clipPath id={id}><path d={cut} /></clipPath><path d={cut} fill={p.glow} stroke={p.glow} strokeWidth="5" strokeLinejoin="round" /><image href={of.image} width="100" height="100" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id})`} /></svg>}
  </svg>;
}
const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
/** O mesmo pratinho em uma imagem só, pequena, para mandar. */
export async function flatten(at: MealTime, goth: boolean, of: Dish | undefined, names: string[]): Promise<string> {
  const side = 560, p = palOf(goth), { plate, scene } = plateOf(at, goth, of), photo = photoOk(of?.image) ? of.image : undefined;
  const art = await load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(wrap(sceneSvg(scene, p) + plateSvg(plate, p) + (photo ? '' : servedSvg([...new Set(names.map(doodleOf))], p))))}`);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(art, 0, 0, side, side);
  if (photo) {
    const img = await load(photo), path = new Path2D(cutOk(of?.cut) ? of.cut : CIRCLE), s = Math.min(img.naturalWidth, img.naturalHeight);
    ctx.scale(side / 100, side / 100); ctx.translate(EDGE, EDGE + 2); ctx.scale(FOOD / 100, FOOD / 100);
    ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = ctx.fillStyle = p.glow; ctx.stroke(path); ctx.fill(path);
    ctx.clip(path);
    ctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 100, 100);
  }
  return canvas.toDataURL('image/jpeg', 0.8);
}
