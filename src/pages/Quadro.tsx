import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { TONE_NAMES } from '../core/category';
import type { Widget, WidgetType } from '../core/model';
import * as W from '../core/widgets';
import { useSettings, useStore } from '../app/store';
import { AutoText, Button, DateInput, Field, Icon, Pick, Sheet, type IconName } from '../ui/kit';
import { PhotoPicker } from '../ui/photos';
import { Pixel, STICKERS } from '../ui/pixel';
import { Body, type Now } from './Cartoes';

const ICON: Record<WidgetType, IconName> = { start: 'seta', today: 'tarefas', care: 'habitos', water: 'agua', house: 'casa', calendar: 'agenda', next: 'relogio', projects: 'projetos', memo: 'nota', timer: 'timer', photo: 'foto', quote: 'frase', clock: 'relogio', count: 'falta', sticker: 'enfeite', media: 'biblioteca', goals: 'meta', wish: 'desejo', kpop: 'musica', money: 'moeda', links: 'link' };
/** Estes precisam de alguma coisa da pessoa: ao chegar, já abrem as opções. */
const ASKS: WidgetType[] = ['photo', 'quote', 'count', 'links', 'sticker'];
/** Quanto segurar o dedo em um cartão até ele soltar da página. */
const HOLD = 260;
interface Grab {
  id: string; what: 'move' | 'size'; el: HTMLElement;
  /** Posição de onde o dedo ou o mouse saiu: na janela e dentro do quadro. */
  px: number; py: number; bx: number; by: number;
  left: number; top: number;
  /** Retrato do começo. Tudo é medido nele, nunca na tela já mexida, para os cartões não ficarem trocando sozinhos. */
  base: W.Placed[]; rects: Map<string, { l: number; t: number; w: number; h: number }>;
  on: boolean; x: number; y: number; timer?: number; frame?: number;
}

/** Os cartões da tela Hoje. Em "arrumar", cada um pode ser arrastado, esticado pelo canto ou aberto para mudar. */
export function Board({ now, phone, editing, done }: { now: Now; phone: boolean; editing: boolean; done: () => void }) {
  const store = useStore();
  const s = useSettings();
  const board = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [held, hold] = useState<string>();
  const [draft, setDraft] = useState<W.Placed[]>();
  const grab = useRef<Grab>(undefined);
  const spots = useRef(new Map<string, { l: number; t: number }>());
  const cols = W.colsOf(phone);
  const saved = W.homeOf(s, phone);
  const list = W.pack(W.shownIn(saved, editing ? 'complete' : now.mode, s), cols);
  const placed = draft ?? list;
  // Enquanto arrasta, a ordem na página fica parada: mover o próprio cartão ali faria o celular soltar o dedo.
  const order = grab.current && draft ? grab.current.base.flatMap((b) => draft.filter((w) => w.id === b.id)) : placed;
  const alone = !list.some((w) => w.type === 'next');

  /** Com o app diminuído, a janela e o quadro medem em escalas diferentes. Tudo aqui é na escala do quadro. */
  const inside = (x: number, y: number) => { const r = board.current!.getBoundingClientRect(), z = r.width / board.current!.offsetWidth || 1; return { x: (x - r.left) / z, y: (y - r.top) / z }; };
  const follow = (g: Grab) => { const p = inside(g.x, g.y), l = g.left + p.x - g.bx, t = g.top + p.y - g.by; g.el.style.transform = `translate(${l - g.el.offsetLeft}px, ${t - g.el.offsetTop}px)`; return { l, t, p }; };
  const aim = (g: Grab) => {
    const style = getComputedStyle(board.current!), gap = parseFloat(style.columnGap) || 0, unit = (board.current!.offsetWidth + gap) / cols;
    const me = g.base.find((w) => w.id === g.id)!;
    let next: W.Placed[];
    if (g.what === 'size') {
      const p = inside(g.x, g.y), row = parseFloat(style.gridAutoRows.replace(/^minmax\(/, '')) + gap;
      const w = Math.min(cols, W.clamp(me.w + (p.x - g.bx) / unit)), h = W.clamp(me.h + (p.y - g.by) / row);
      next = W.pack(g.base.map((i) => (i.id === g.id ? { ...i, w, h, x: Math.min(i.x, cols - w) } : i)), cols);
    } else {
      const { l, p } = follow(g), mid = (w: W.Placed) => { const r = g.rects.get(w.id)!; return r.t + r.h / 2; };
      const under = g.base.find((w) => { const r = g.rects.get(w.id)!; return p.x >= r.l && p.x <= r.l + r.w && p.y >= r.t && p.y <= r.t + r.h; });
      next = W.moveTo(g.base, g.id, Math.round(l / unit), (w) => mid(w) <= p.y, cols, under?.id);
    }
    const key = (a: W.Placed[]) => a.map((w) => [w.id, w.x, w.y, w.w, w.h].join()).join(';');
    setDraft((old) => (old && key(old) === key(next) ? old : next));
  };
  const lift = (g: Grab) => {
    g.on = true;
    hold(g.id);
    setDraft(g.base);
    // Perto da borda a página rola sozinha, mesmo com o dedo parado.
    const roll = () => {
      const from = window.scrollY, top = phone ? 110 : 80, bottom = window.innerHeight - (phone ? 110 : 70);
      if (g.what === 'move' && g.y < top) window.scrollBy(0, -Math.min(14, (top - g.y) / 5)); else if (g.what === 'move' && g.y > bottom && board.current!.getBoundingClientRect().bottom > bottom) window.scrollBy(0, Math.min(14, (g.y - bottom) / 5));
      if (window.scrollY !== from) aim(g);
      g.frame = requestAnimationFrame(roll);
    };
    g.frame = requestAnimationFrame(roll);
  };
  const drop = (g?: Grab) => { if (!g) return; window.clearTimeout(g.timer); if (g.frame) cancelAnimationFrame(g.frame); };
  const down = (id: string, from: 'card' | 'handle' | 'corner') => (e: PointerEvent<HTMLElement>) => {
    if (e.button || !e.isPrimary || grab.current?.on) return;
    drop(grab.current);
    const el = e.currentTarget.closest<HTMLElement>('[data-w]')!, p = inside(e.clientX, e.clientY);
    const rects = new Map([...board.current!.querySelectorAll<HTMLElement>('[data-w]')].map((n) => [n.dataset.w!, { l: n.offsetLeft, t: n.offsetTop, w: n.offsetWidth, h: n.offsetHeight }]));
    const g: Grab = { id, what: from === 'corner' ? 'size' : 'move', el, px: e.clientX, py: e.clientY, x: e.clientX, y: e.clientY, bx: p.x, by: p.y, left: el.offsetLeft, top: el.offsetTop, base: list, rects, on: false };
    grab.current = g;
    e.currentTarget.setPointerCapture(e.pointerId);
    // Com o dedo no meio do cartão a página rola normalmente; segurando um instante, o cartão vem junto.
    if (from === 'card' && e.pointerType !== 'mouse') g.timer = window.setTimeout(() => lift(g), HOLD);
  };
  const move = (e: PointerEvent) => {
    const g = grab.current;
    if (!g) return;
    g.x = e.clientX; g.y = e.clientY;
    if (!g.on) {
      if (Math.hypot(g.x - g.px, g.y - g.py) < (g.timer ? 10 : 5)) return;
      if (g.timer) { drop(g); grab.current = undefined; return; }
      lift(g);
    }
    aim(g);
  };
  const end = (keep: boolean) => () => {
    const g = grab.current;
    drop(g);
    if (!g?.on) { grab.current = undefined; return; }
    if (g.what === 'move') { const { l, t } = follow(g); spots.current.set(g.id, { l, t }); g.el.style.transform = ''; }
    const was = (a: W.Placed[]) => a.map((w) => `${w.id},${w.x},${w.w},${w.h}`).join(';');
    if (keep && draft && was(draft) !== was(g.base)) store.run((db, c) => W.placeWidgets(db, c, draft, phone), g.what === 'size' ? 'Tamanho mudado' : 'Cartão mudou de lugar');
    setDraft(undefined); hold(undefined);
    g.on = false;
    // O toque que termina o arrasto não pode abrir as opções.
    window.setTimeout(() => { if (grab.current === g) grab.current = undefined; }, 0);
  };
  const press = (id: string) => { if (!held && !draft && !grab.current?.frame) setOpen(id); };
  useEffect(() => {
    const el = board.current;
    if (!editing || !el) return;
    // Só assim o iPhone não rola a página enquanto um cartão está na mão.
    const still = (e: Event) => { if (grab.current?.on) e.preventDefault(); };
    const menu = (e: Event) => e.preventDefault();
    el.addEventListener('touchmove', still, { passive: false });
    el.addEventListener('contextmenu', menu);
    return () => { el.removeEventListener('touchmove', still); el.removeEventListener('contextmenu', menu); drop(grab.current); grab.current = undefined; setDraft(undefined); hold(undefined); };
  }, [editing, phone]);
  // Quem mudou de lugar desliza até o lugar novo.
  useLayoutEffect(() => {
    if (!editing) { spots.current.clear(); return; }
    const calm = !s.motion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const g = grab.current;
    board.current?.querySelectorAll<HTMLElement>('[data-w]').forEach((el) => {
      const id = el.dataset.w!, at = { l: el.offsetLeft, t: el.offsetTop }, old = spots.current.get(id);
      spots.current.set(id, at);
      if (g?.on && g.id === id && g.what === 'move') return void follow(g);
      if (!calm && old && (old.l !== at.l || old.t !== at.t)) el.animate([{ transform: `translate(${old.l - at.l}px, ${old.t - at.t}px)` }, { transform: 'none' }], { duration: 170, easing: 'ease-out' });
    });
  });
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
      {editing && <div className="edit-bar" role="toolbar" aria-label="Arrumar os cartões"><p>{phone ? 'Segure um cartão e arraste.' : 'Arraste para mudar de lugar.'} Toque para ver as opções.</p><div className="actions"><Button onClick={() => setAdding(true)}>+ Cartão</Button><Button kind="main" onClick={done}>Pronto</Button></div></div>}
      <div ref={board} className={`home ${editing ? 'editing' : ''}`}>
        {order.map((w) => {
          const name = W.infoOf(w.type).name, hands = { onPointerMove: move, onPointerUp: end(true), onPointerCancel: end(false) };
          return <section key={w.id} data-w={w.id} aria-label={name} className={`tile w-${w.type} ${phone && w.w === 1 ? 'slim' : ''} ${w.tone !== undefined ? `t${w.tone}` : ''} ${held === w.id ? 'held' : ''}`} style={spot(w)}>
            <div className="tile-in" inert={editing}><Body w={w} now={now} alone={alone} setup={() => setOpen(w.id)} /></div>
            {editing && <>
              <button type="button" className="tile-edit" aria-label={`Mudar o cartão ${name}`} onPointerDown={down(w.id, 'card')} {...hands} onClick={() => press(w.id)} />
              <span className="tile-grab" aria-hidden="true" onPointerDown={down(w.id, 'handle')} {...hands}><Icon name="pegar" /></span>
              <button type="button" className="tile-out" aria-label={`Tirar ${name} da tela`} onClick={() => store.run((db, c) => W.removeWidget(db, c, w.id, phone), 'Cartão retirado')}>×</button>
              <span className="tile-grip" aria-hidden="true" onPointerDown={down(w.id, 'corner')} {...hands} />
            </>}
          </section>;
        })}
        {held && grab.current?.what === 'move' && placed.filter((w) => w.id === held).map((w) => <div key="slot" className="tile-slot" style={spot(w)} />)}
      </div>
      {!list.length && !editing && <p className="fine center">Sua tela está vazia. Toque em Arrumar, ali em cima, para pôr cartões.</p>}
      {adding && <Add have={saved} onAdd={add} onClose={() => setAdding(false)} />}
      {current && <Options key={current.id} w={current} list={list} phone={phone} onClose={() => setOpen(undefined)} />}
    </>
  );
}
const spot = (w: W.Placed) => ({ gridColumn: `${w.x + 1} / span ${w.w}`, gridRow: `${w.y + 1} / span ${w.h}` });
const WAYS: [W.Way, string][] = [['left', '← Esquerda'], ['right', 'Direita →'], ['up', '↑ Subir'], ['down', '↓ Descer']];
function Add({ have, onAdd, onClose }: { have: Widget[]; onAdd: (t: WidgetType) => void; onClose: () => void }) {
  const s = useSettings();
  return <Sheet title="Pôr um cartão" onClose={onClose}><div className="stack">{W.GROUPS.map(([group, items]) => <div key={group}><h3>{group}</h3><div className="shelf">{items.filter((i) => !s.hidden.includes(i.needs ?? '')).map((i) => {
    const there = !i.many && have.some((w) => w.type === i.type);
    return <button type="button" key={i.type} disabled={there} onClick={() => onAdd(i.type)}><Icon name={ICON[i.type]} scale={2.6} /><span><b>{i.name}</b><small>{there ? 'já está na tela' : i.hint}</small></span></button>; })}</div></div>)}</div></Sheet>;
}
function Options({ w, list, phone, onClose }: { w: Widget; list: W.Placed[]; phone: boolean; onClose: () => void }) {
  const store = useStore();
  const set = (patch: Partial<Widget>) => store.run((db, c) => W.setWidget(db, c, w.id, patch, phone));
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
    <Field label="Lugar">{() => <div className="actions" role="group" aria-label="Lugar">{WAYS.map(([way, name]) => { const next = W.nudge(list, w.id, way, W.colsOf(phone)); return <Button key={way} disabled={!next} onClick={() => next && store.run((db, c) => W.placeWidgets(db, c, next, phone))}>{name}</Button>; })}</div>}</Field>
    <div className="actions"><Button kind="text" onClick={() => { onClose(); store.run((db, c) => W.removeWidget(db, c, w.id, phone), 'Cartão retirado'); }}>Tirar da tela</Button></div>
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
