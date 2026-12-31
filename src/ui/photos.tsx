import { useRef, useState, type CSSProperties } from 'react';
import { PHOTO_MAX, photoOf, setPhoto } from '../core/photo';
import { remove } from '../core/actions';
import type { PhotoSlot } from '../core/model';
import { useDb, useStore } from '../app/store';
import { Button, Icon, Pick, type IconName } from './kit';

export function usePhoto(slot: PhotoSlot): { 'data-photo'?: 'on'; style?: CSSProperties } {
  const p = photoOf(useDb(), slot);
  return p ? { 'data-photo': 'on', style: { '--photo': `url("${p.data}")`, '--photo-y': `${p.y}%` } as CSSProperties } : {};
}
const SIDE: Partial<Record<PhotoSlot, number>> = { topo: 1500, us: 1500, menu: 640 };
/** Diminui a foto no próprio aparelho até caber no banco. */
export async function shrink(file: File, max: number): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (let side = max; side > 200; side *= 0.8) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const q of [0.86, 0.74, 0.62]) { const data = canvas.toDataURL('image/jpeg', q); if (data.length <= PHOTO_MAX) return data; }
    }
    throw new Error();
  } finally { URL.revokeObjectURL(url); }
}
export function PhotoPicker({ slot, label }: { slot: PhotoSlot; label: string }) {
  const db = useDb();
  const store = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const photo = photoOf(db, slot);
  const choose = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try { const data = await shrink(f, SIDE[slot] ?? (slot.startsWith('k-') ? 560 : 1000)); store.run((d, c) => setPhoto(d, c, slot, { data }), 'Foto trocada'); }
    catch { store.say('Não consegui abrir essa foto. Tente uma em JPG ou PNG.'); }
    setBusy(false);
    if (input.current) input.current.value = '';
  };
  return (
    <div className="photo-row">
      <span className="photo-thumb" {...usePhoto(slot)} aria-hidden="true" />
      <div className="grow"><b>{label}</b>
        <div className="actions quiet"><Button className="mini" disabled={busy} aria-label={`${photo ? 'Trocar' : 'Escolher'} foto: ${label}`} onClick={() => input.current?.click()}>{busy ? 'abrindo' : photo ? 'trocar' : 'escolher foto'}</Button>
          {photo && <Button kind="text" className="mini" aria-label={`Tirar foto: ${label}`} onClick={() => store.run((_, c) => remove(c, photo), 'Foto retirada')}>tirar</Button>}</div>
        {photo && <Pick label={`Parte da foto que aparece: ${label}`} value={photo.y} options={[[0, 'em cima'], [50, 'meio'], [100, 'embaixo']]} onPick={(y) => store.run((d, c) => setPhoto(d, c, slot, { y }))} />}
      </div>
      <input ref={input} type="file" accept="image/*" hidden data-slot={slot} onChange={(e) => choose(e.target.files?.[0])} />
    </div>
  );
}
/** Escolhe uma imagem e devolve já reduzida. Outros tipos de arquivo não cabem no banco. */
export function ImageButton({ label, icon, max = 1200, onPick }: { label: string; icon?: IconName; max?: number; onPick: (data: string) => void }) {
  const store = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const choose = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try { onPick(await shrink(f, max)); } catch { store.say('Não consegui abrir essa imagem. Tente uma em JPG ou PNG.'); }
    setBusy(false);
    if (input.current) input.current.value = '';
  };
  return <>{icon ? <button type="button" className="icon-btn" aria-label={label} title={label} disabled={busy} onClick={() => input.current?.click()}><Icon name={icon} /></button> : <Button disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Abrindo' : label}</Button>}<input ref={input} type="file" accept="image/*" hidden onChange={(e) => choose(e.target.files?.[0])} /></>;
}
