import { useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from 'react';
import { TONE_NAMES } from '../core/category';
import type { Widget, WidgetType } from '../core/model';
import * as W from '../core/widgets';
import { useSettings, useStore } from '../app/store';
import { AutoText, Button, DateInput, Field, Icon, Pick, Sheet, type IconName } from '../ui/kit';
import { PhotoPicker } from '../ui/photos';
import { Pixel, STICKERS } from '../ui/pixel';
import { Body, type Now } from './Cartoes';

const ICON: Record<WidgetType, IconName> = { start: 'seta', today: 'tarefas', care: 'habitos', water: 'agua', calendar: 'agenda', next: 'relogio', projects: 'projetos', memo: 'nota', timer: 'timer', photo: 'foto', quote: 'frase', clock: 'relogio', count: 'falta', sticker: 'enfeite', media: 'biblioteca', goals: 'meta', wish: 'desejo', kpop: 'musica', money: 'moeda', links: 'link' };
/** Estes precisam de alguma coisa da pessoa: ao chegar, já abrem as opções. */
const ASKS: WidgetType[] = ['photo', 'quote', 'count', 'links', 'sticker'];
const GAP = 14, ROW = 100;

/** Os cartões da tela Hoje. Em "arrumar", cada um pode ser arrastado, esticado pelo canto ou aberto para mudar. */
export function Board({ now, phone, editing, done }: { now: Now; phone: boolean; editing: boolean; done: () => void }) {
  const store = useStore();
  const s = useSettings();
  const board = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [order, setOrder] = useState<string[]>();
  const [held, hold] = useState<string>();
  const [size, setSize] = useState<{ id: string; w: number; h: number }>();
  const drag = useRef<{ id: string; x: number; y: number; moved: boolean; over?: string }>(undefined);
  const saved = W.homeOf(s, phone);
  const all = order ? order.flatMap((id) => saved.filter((w) => w.id === id)) : saved;
  const list = editing ? all : W.shownIn(all, now.mode, s);
  const alone = !list.some((w) => w.type === 'next');

  const down = (id: string, anywhere: boolean) => (e: PointerEvent) => {
    drag.current = undefined;
    // No toque só a alça arrasta, para a página continuar rolando com o dedo.
    if (e.button || (!anywhere && e.pointerType !== 'mouse')) return;
    drag.current = { id, x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return; d.moved = true; hold(d.id); }
    if (e.clientY < 70) window.scrollBy(0, -12); else if (e.clientY > window.innerHeight - 90) window.scrollBy(0, 12);
    const over = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest<HTMLElement>('[data-w]')?.dataset.w).find(Boolean);
    if (over === d.over) return;
    d.over = over;
    if (over && over !== d.id) setOrder((o) => W.reorder((o ?? saved.map((w) => w.id)).map((id) => ({ id })), d.id, over).map((x) => x.id));
  };
  const up = () => {
    if (drag.current?.moved && order) store.run((db, c) => W.orderWidgets(db, c, order, phone), 'Cartão mudou de lugar');
    setOrder(undefined); hold(undefined);
  };
  const stretch = (w: Widget) => (e: PointerEvent) => {
    if (size?.id !== w.id) return;
    const box = e.currentTarget.closest('[data-w]')!.getBoundingClientRect(), cols = phone ? 2 : 4;
    // Com o app diminuído, a tela e o cartão medem em escalas diferentes.
    const area = board.current!.getBoundingClientRect(), z = area.width / board.current!.offsetWidth || 1, gap = (phone ? 10 : GAP) * z;
    const unit = (area.width + gap) / cols;
    setSize({ id: w.id, w: Math.min(cols, W.clamp((e.clientX - box.left + gap) / unit)), h: W.clamp((e.clientY - box.top + gap) / ((phone ? 84 : ROW) * z + gap)) });
  };
  const add = (type: WidgetType) => {
    setAdding(false);
    const made = store.run((db, c) => W.addWidget(db, c, type, phone), 'Cartão na tela');
    const home = made.find((r) => r.kind === 'settings')?.[phone ? 'phoneHome' : 'home']?.at(-1);
    if (!home) return;
    if (ASKS.includes(type)) setOpen(home.id);
    window.setTimeout(() => board.current?.querySelector(`[data-w="${home.id}"]`)?.scrollIntoView({ block: 'center' }), 60);
  };
  const current = saved.find((w) => w.id === open);
  return (
    <>
      {editing && <div className="edit-bar" role="toolbar" aria-label="Arrumar os cartões"><p>Arraste para mudar de lugar. Toque em um cartão para mudar o resto.{phone && ' O computador não muda.'}</p><div className="actions"><Button onClick={() => setAdding(true)}>+ Cartão</Button><Button kind="main" onClick={done}>Pronto</Button></div></div>}
      <div ref={board} className={`home ${editing ? 'editing' : ''}`}>
        {list.map((w) => {
          const at = size?.id === w.id ? size : w, name = W.infoOf(w.type).name;
          return <section key={w.id} data-w={w.id} aria-label={name} className={`tile w-${w.type} ${phone && at.w === 1 ? 'slim' : ''} ${w.tone !== undefined ? `t${w.tone}` : ''} ${held === w.id ? 'held' : ''}`} style={{ '--w': at.w, '--h': at.h } as CSSProperties}>
            <div className="tile-in" inert={editing}><Body w={w} now={now} alone={alone} setup={() => setOpen(w.id)} /></div>
            {editing && <>
              <button type="button" className="tile-edit" aria-label={`Mudar o cartão ${name}`} onPointerDown={down(w.id, false)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={() => { if (!drag.current?.moved) setOpen(w.id); }} />
              <span className="tile-grab" aria-hidden="true" onPointerDown={down(w.id, true)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><Icon name="pegar" /></span>
              <button type="button" className="tile-out" aria-label={`Tirar ${name} da tela`} onClick={() => store.run((db, c) => W.removeWidget(db, c, w.id, phone), 'Cartão retirado')}>×</button>
              <span className="tile-grip" aria-hidden="true" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setSize({ id: w.id, w: w.w, h: w.h }); }} onPointerMove={stretch(w)} onPointerUp={() => { if (size && (size.w !== w.w || size.h !== w.h)) store.run((db, c) => W.setWidget(db, c, w.id, { w: size.w, h: size.h }, phone), 'Tamanho mudado'); setSize(undefined); }} onPointerCancel={() => setSize(undefined)} />
            </>}
          </section>;
        })}
      </div>
      {!list.length && !editing && <p className="fine center">Sua tela está vazia. Toque em Arrumar, ali em cima, para pôr cartões.</p>}
      {adding && <Add have={saved} onAdd={add} onClose={() => setAdding(false)} />}
      {current && <Options key={current.id} w={current} list={saved} phone={phone} onClose={() => setOpen(undefined)} />}
    </>
  );
}
function Add({ have, onAdd, onClose }: { have: Widget[]; onAdd: (t: WidgetType) => void; onClose: () => void }) {
  const s = useSettings();
  return <Sheet title="Pôr um cartão" onClose={onClose}><div className="stack">{W.GROUPS.map(([group, items]) => <div key={group}><h3>{group}</h3><div className="shelf">{items.filter((i) => !s.hidden.includes(i.needs ?? '')).map((i) => {
    const there = !i.many && have.some((w) => w.type === i.type);
    return <button type="button" key={i.type} disabled={there} onClick={() => onAdd(i.type)}><Icon name={ICON[i.type]} scale={2.6} /><span><b>{i.name}</b><small>{there ? 'já está na tela' : i.hint}</small></span></button>; })}</div></div>)}</div></Sheet>;
}
function Options({ w, list, phone, onClose }: { w: Widget; list: Widget[]; phone: boolean; onClose: () => void }) {
  const store = useStore();
  const set = (patch: Partial<Widget>) => store.run((db, c) => W.setWidget(db, c, w.id, patch, phone));
  const at = list.findIndex((x) => x.id === w.id);
  const shift = (n: number) => store.run((db, c) => W.orderWidgets(db, c, W.reorder(list, w.id, list[at + n].id).map((x) => x.id), phone));
  const sizes = phone ? W.PHONE_SIZES : W.SIZES;
  const size = sizes.find(([, , a, b]) => a === w.w && b === w.h)?.[0];
  return <Sheet title={W.infoOf(w.type).name} onClose={onClose}><div className="stack">
    {w.type === 'photo' && <><PhotoPicker slot={`w-${w.id}`} label="Foto do cartão" /><Field label="Legenda (opcional)">{(id) => <AutoText id={id} value={w.text ?? ''} onSave={(text) => set({ text: text.trim() || undefined })} />}</Field></>}
    {w.type === 'quote' && <Field label="Suas frases" hint="Uma por linha. A cada dia aparece uma. Sem nenhuma, uso as minhas.">{(id) => <AutoText id={id} multiline value={w.text ?? ''} onSave={(text) => set({ text: text.trim() || undefined })} />}</Field>}
    {w.type === 'count' && <div className="two"><Field label="Falta para">{(id) => <AutoText id={id} placeholder="o show" value={w.text ?? ''} onSave={(text) => set({ text: text.trim() || undefined })} />}</Field><Field label="Que dia é">{(id) => <DateInput id={id} value={w.date ?? ''} onPick={(d) => set({ date: d || undefined })} />}</Field></div>}
    {w.type === 'sticker' && <Field label="Desenho">{() => <div className="swatches" role="group" aria-label="Desenho">{STICKERS.map(([id, name]) => <button type="button" key={id} aria-pressed={(w.sticker ?? 'tulipa') === id} onClick={() => set({ sticker: id })}><Pixel name={id} />{name}</button>)}</div>}</Field>}
    {w.type === 'links' && <LinksEditor w={w} set={set} />}
    <Field label="Tamanho" hint={w.type === 'care' ? 'No Grande, mostra a semana.' : undefined}>{() => <Pick label="Tamanho" value={size} options={sizes.map(([id, name]) => [id, name] as const)} onPick={(id) => { const [, , a, b] = sizes.find(([x]) => x === id) ?? sizes[0]; set({ w: a, h: b }); }} />}</Field>
    {['memo', 'quote', 'clock', 'count', 'sticker', 'links'].includes(w.type) && <Field label="Cor do cartão">{() => <div className="paints start"><button type="button" aria-label="Branco" aria-pressed={w.tone === undefined} onClick={() => set({ tone: undefined })} />{TONE_NAMES.map((n, t) => <button type="button" key={t} className={`t${t}`} aria-label={n} aria-pressed={w.tone === t} onClick={() => set({ tone: t })} />)}</div>}</Field>}
    <div className="actions"><Button disabled={at <= 0} onClick={() => shift(-1)}>Mover para antes</Button><Button disabled={at >= list.length - 1} onClick={() => shift(1)}>Mover para depois</Button><Button kind="text" onClick={() => { onClose(); store.run((db, c) => W.removeWidget(db, c, w.id, phone), 'Cartão retirado'); }}>Tirar da tela</Button></div>
  </div></Sheet>;
}
function LinksEditor({ w, set }: { w: Widget; set: (p: Partial<Widget>) => void }) {
  const store = useStore();
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const list = w.links ?? [];
  const add = (e: FormEvent) => {
    e.preventDefault();
    const ok = W.safeUrl(url);
    if (!ok) return store.say('Esse endereço não parece um link. Copie do navegador e cole aqui.');
    set({ links: [...list, { name: name.trim() || new URL(ok).hostname.replace(/^www\./, ''), url: ok }] });
    setName(''); setUrl('');
  };
  return <div><ul className="rows">{list.map((l, n) => <li key={n} className="row"><Icon name="link" /><b className="grow">{l.name}</b><Button kind="text" className="mini" aria-label={`Tirar ${l.name}`} onClick={() => set({ links: list.filter((_, x) => x !== n) })}>×</Button></li>)}</ul>
    <form className="stack" onSubmit={add}><div className="two"><Field label="Nome">{(id) => <input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field><Field label="Endereço">{(id) => <input id={id} inputMode="url" placeholder="site.com" value={url} onChange={(e) => setUrl(e.target.value)} />}</Field></div><Button type="submit" className="start" disabled={!url.trim()}>Pôr link</Button></form></div>;
}
