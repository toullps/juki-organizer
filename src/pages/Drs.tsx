import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { TONE_NAMES } from '../core/category';
import { relativeDay } from '../core/dates';
import * as D from '../core/drs';
import { findLink, storeName, titleFromLink } from '../core/link';
import { GOTH_NAMES } from '../core/meter';
import { useNow, useSettings } from '../app/store';
import { useUs, useUsPhoto } from '../app/us';
import { AutoText, Button, Empty, Field, Icon, Pick, Sheet, type IconName } from '../ui/kit';
import { ImageButton } from '../ui/photos';
import { Linked, useMe } from './Us';

const ICONS: [IconName, string][] = [['lua', 'lua'], ['pena', 'pena'], ['coroa', 'coroa'], ['livro', 'livro'], ['conversa', 'conversa'], ['musica', 'música'], ['tulipa', 'tulipa'], ['laco', 'flor de lótus'], ['desejo', 'coração'], ['favorito', 'estrela'], ['pontos', 'brilho'], ['sol', 'sol'], ['casa', 'casa'], ['energia', 'raio'], ['agua', 'gota'], ['habitos', 'planta']];
const PIECE_ICON: Record<D.Piece, IconName> = { places: 'casa', packs: 'us', letters: 'pena', diary: 'livro', news: 'nota', rules: 'lista', moon: 'lua', songs: 'musica', ideas: 'pontos', links: 'link' };
const lookOf = (d: D.DrHead): IconName => ICONS.find(([id]) => id === (d.icon ?? D.KITS.find((k) => k.id === d.kit)?.icon))?.[0] ?? 'livro';
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Um campo só: escreve o nome e ele já nasce guardado. */
function Quick({ label, onAdd, button = 'Pôr' }: { label: string; onAdd: (t: string) => void; button?: string }) {
  const [text, set] = useState('');
  const add = (e: FormEvent) => { e.preventDefault(); if (!text.trim()) return; onAdd(text.trim().slice(0, 300)); set(''); };
  return <form className="quick solo" onSubmit={add}><span aria-hidden="true">+</span><input aria-label={label} placeholder={label} enterKeyHint="done" maxLength={300} value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <Button type="submit">{button}</Button>}</form>;
}

/* ---------- a estante ---------- */
export function Drs() {
  const { us, items, name } = useUs(), go = useNavigate(), list = D.drsOf(items);
  const add = (title: string) => go(`/us/drs/${us.put('item', D.drData({ name: title.slice(0, 120), tone: list.length % 10 })).id}`);
  return <div className="stack">
    {!list.length && <Empty icon="pena">As histórias que você e {name} criam. Comece só com o nome.</Empty>}
    {list.length > 0 && <ul className="dr-shelf">{list.map((d) => <Cover key={d.id} d={d} />)}</ul>}
    <Quick label="Nova dr" button="Criar" onAdd={add} />
  </div>;
}
function Cover({ d }: { d: D.Dr }) {
  const { items } = useUs(), { today } = useNow(), src = useUsPhoto(d.photo), bits = D.bitsIn(items, d.id);
  const people = bits.filter((b) => b.block === 'who').length, scenes = bits.filter((b) => b.block === 'scene').length;
  return <li><Link to={`/us/drs/${d.id}`} className={`dr-book m${d.tone ?? 4}`}>
    <span className="dr-cover" style={src ? { backgroundImage: `url("${src}")` } : undefined}>{!src && <Icon name={lookOf(d)} scale={5} />}</span>
    <b>{d.name}</b>{d.world && <span>{d.world}</span>}
    <small>{[people && count(people, 'personagem', 'personagens'), scenes && count(scenes, 'cena', 'cenas')].filter(Boolean).join(', ') || `começou ${relativeDay(d.updatedAt.slice(0, 10), today)}`}</small>
  </Link></li>;
}

/* ---------- uma dr ---------- */
interface Tale { d: D.Dr; bits: D.Bit[]; people: D.Bit[]; set: (f: Partial<D.Dr>) => void; add: (block: D.BitBlock, title: string, f?: Partial<D.Bit>) => string; edit: (id: string, f: Partial<D.Bit>) => void; drop: (id: string, m: string) => void; open: (id: string) => void }
function useTale(id: string, open: (id: string) => void): Tale | undefined {
  const { us, items, state } = useUs(), row = items.find((i) => i.id === id && i.data.list === D.DR && !i.parent);
  if (state !== 'on' || !row) return undefined;
  // Sempre a partir do que há de mais novo, para não desfazer o que a outra conta acabou de mudar.
  const fresh = (x: string) => us.snapshot().items.find((r) => r.id === x), bits = D.bitsIn(items, id);
  return {
    d: D.drOf(row), bits, people: bits.filter((b) => b.block === 'who'), open,
    set: (f) => { const r = fresh(id); if (r) us.edit(r, D.drData({ ...D.drOf(r), ...f })); },
    add: (block, title, f) => us.put('item', D.bitData({ ...f, block, title, pos: Date.now() }), { parent: id }).id,
    edit: (x, f) => { const r = fresh(x); if (r) us.edit(r, D.bitData({ ...D.bitOf(r), ...f })); },
    drop: (x, m) => { const r = fresh(x); if (r) us.remove(r, m); },
  };
}
export function DrPage() {
  const { id = '' } = useParams(), [query, setQuery] = useSearchParams(), { us, items, name } = useUs(), go = useNavigate();
  const [sure, setSure] = useState(false), [more, setMore] = useState(false);
  const open = (x?: string) => setQuery(x ? { ver: x } : {}, { replace: true });
  const t = useTale(id, open);
  if (!t) return <Empty icon="pena">Esta dr não está mais aqui. <Link to="/us/drs">Ver as drs</Link></Empty>;
  const pieces = t.d.pieces ?? [], long = pieces.filter((p) => D.LONG.includes(p)), short = pieces.filter((p) => !D.LONG.includes(p)), free = (Object.keys(D.PIECES) as D.Piece[]).filter((p) => !pieces.includes(p)), seen = t.bits.find((b) => b.id === query.get('ver'));
  const wipe = () => { const head = items.find((i) => i.id === id); for (const r of D.bitRows(items, id)) us.remove(r); if (head) us.remove(head); go('/us/drs'); };
  const show = (p: D.Piece) => <PieceBox key={p} t={t} p={p} />;
  return <div className="nook-page dr-page">
    <Top t={t} />
    {!t.d.pieces ? <div className="note stack tight"><p>Que mundo é este? As peças de começo dependem disso, e dá para trocar depois.</p><div className="pick" role="group" aria-label="Tipo de mundo">{D.KITS.map((k) => <button type="button" key={k.id} onClick={() => t.set({ kit: k.id, pieces: k.pieces })}>{k.name}</button>)}</div></div> : null}
    <People t={t} />
    <div className={`dr-two ${short.length ? '' : 'one'}`}>
      <div className="dr-col"><Scenes t={t} />{long.map(show)}</div>
      {short.length > 0 && <div className="dr-col">{short.map(show)}</div>}
    </div>
    {free.length > 0 && <div className="nook-bar"><Button onClick={() => setMore(true)}>+ Peça</Button></div>}
    <p className="fine">Você e {name} veem e mudam tudo daqui.</p>
    <div className="actions">{!sure && <Button kind="text" onClick={() => setSure(true)}>Apagar esta dr</Button>}</div>
    {sure && <div className="note stack tight"><p>Apaga para as duas contas, com tudo o que está dentro.</p><div className="actions"><Button onClick={wipe}>Apagar para os dois</Button><Button kind="text" onClick={() => setSure(false)}>Voltar</Button></div></div>}
    {more && <Sheet title="Pôr uma peça" onClose={() => setMore(false)}><div className="piece-pick">{free.map((p) => <button type="button" key={p} onClick={() => { t.set({ pieces: [...pieces, p] }); setMore(false); }}><span className={`piece-icon m${D.PIECES[p].tone} t${D.PIECES[p].tone}`}><Icon name={PIECE_ICON[p]} scale={1.9} /></span><span><b>{D.PIECES[p].name}</b><small>{D.PIECES[p].hint}</small></span></button>)}</div></Sheet>}
    {seen && <BitSheet key={seen.id} t={t} b={seen} onClose={() => open()} />}
  </div>;
}
function Top({ t }: { t: Tale }) {
  const { us } = useUs(), { d } = t, src = useUsPhoto(d.photo), goth = useSettings().palette === 'gotico', tone = d.tone ?? 4;
  const [edit, setEdit] = useState(false);
  return <div className={`nook-top m${tone}`}>
    <div className="note-bar"><Link to="/us/drs">‹ Nossas drs</Link><Button kind="text" aria-expanded={edit} onClick={() => setEdit(!edit)}>Capa e cor</Button></div>
    <div className={`note-band dr-band sticky t${tone}`} style={src ? { background: `url("${src}") 50% / cover` } : undefined}>{!src && <Icon name={lookOf(d)} scale={5} />}</div>
    {edit && <div className="stack note-more">
      <Field label="Cor">{() => <div className="paints start tones">{(goth ? GOTH_NAMES : TONE_NAMES).map((n, i) => <button type="button" key={i} className={`m${i}`} aria-label={n} aria-pressed={tone === i} onClick={() => t.set({ tone: i })} />)}</div>}</Field>
      <Field label="Desenho">{() => <div className={`habit-icons m${tone}`} role="group" aria-label="Desenho">{ICONS.map(([i, n]) => <button type="button" key={i} aria-label={n} title={n} aria-pressed={lookOf(d) === i} onClick={() => t.set({ icon: i })}><Icon name={i} /></button>)}</div>}</Field>
      <div className="actions"><ImageButton label={src ? 'Trocar a foto da capa' : 'Pôr uma foto na capa'} max={1400} onPick={(x) => t.set({ photo: us.addPhoto(x) })} />{d.photo && <Button kind="text" onClick={() => t.set({ photo: undefined })}>Tirar a foto</Button>}</div>
    </div>}
    <AutoText className="nook-name" aria-label="Nome da dr" required maxLength={120} value={d.name} onSave={(name) => t.set({ name })} />
    <AutoText className="bare dr-world" aria-label="O mundo em uma linha" placeholder="Esse mundo em uma linha" maxLength={200} value={d.world ?? ''} onSave={(v) => t.set({ world: v.trim() || undefined })} />
    <label className="parei"><Icon name="fixar" /><span>Paramos em</span><AutoText className="bare" aria-label="Onde paramos" maxLength={200} placeholder="uma linha para quando voltarem" value={d.left ?? ''} onSave={(v) => t.set({ left: v.trim() || undefined })} /></label>
  </div>;
}

/* ---------- personagens ---------- */
/** A foto do personagem ou, sem foto, a primeira letra. */
function Head({ t, b }: { t: Tale; b: D.Bit }) {
  const src = useUsPhoto(b.photo), tone = Math.max(0, t.people.findIndex((p) => p.id === b.id)) % 10;
  return <i className={`face dr-face m${tone} t${tone}`} aria-hidden="true">{src ? <img src={src} alt="" /> : [...b.title][0]}</i>;
}
function People({ t }: { t: Tale }) {
  return <section className="dr-people" aria-label="Personagens"><h2>Personagens</h2>
    {t.people.length > 0 && <ul>{t.people.map((b) => <li key={b.id}><button type="button" onClick={() => t.open(b.id)}><Head t={t} b={b} /><b>{b.title}</b>{b.role && <small>{b.role}</small>}</button></li>)}</ul>}
    <Quick label="Nome de um personagem" onAdd={(x) => t.open(t.add('who', x))} />
  </section>;
}
const pick = (t: Tale, ids: string[] = []) => t.people.filter((p) => ids.includes(p.id));

/* ---------- a linha do tempo ---------- */
/** O desenho da lua em uma fase: 0 é nova, 0,5 é cheia. */
function Moon({ p, size }: { p: number; size: number }) {
  const r = 10, w = Math.abs(Math.cos(p * 2 * Math.PI)) * r, right = p < 0.5, bulge = p > 0.25 && p < 0.75;
  return <svg className="dr-moon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r={r} className="dark" /><path className="lit" d={`M12 2A10 10 0 0 ${right ? 1 : 0} 12 22A${w} ${r} 0 0 ${right === bulge ? 1 : 0} 12 2Z`} /><circle cx="12" cy="12" r={r} className="edge" /></svg>;
}
function Scenes({ t }: { t: Tale }) {
  const list = t.bits.filter((b) => b.block === 'scene'), moon = t.d.pieces?.includes('moon');
  return <section className={`meter piece dr-story m${t.d.tone ?? 4}`}><header><h2>Linha do tempo</h2>{list.length > 0 && <small>{count(list.length, 'cena', 'cenas')}</small>}</header>
    {list.length ? <ol>{list.map((b, i) => { const place = t.bits.find((x) => x.id === b.place), who = pick(t, b.people); return <li key={b.id}><span className="dr-node" aria-hidden="true">{moon ? <Moon p={((i + 1) % 8) / 8} size={20} /> : <i />}</span>
      <button type="button" onClick={() => t.open(b.id)}>{(b.when || place) && <small>{[b.when, place?.title].filter(Boolean).join(', ')}</small>}<b>{b.title}</b>{b.note && <span>{b.note.slice(0, 220)}</span>}{who.length > 0 && <span className="dr-who" aria-label={`Com ${who.map((p) => p.title).join(', ')}`}>{who.slice(0, 7).map((p) => <Head key={p.id} t={t} b={p} />)}</span>}</button></li>; })}</ol>
      : <p className="fine">Cada cena entra aqui, na ordem em que acontece.</p>}
    <Quick label="Nova cena" onAdd={(x) => t.open(t.add('scene', x))} />
  </section>;
}

/* ---------- as peças ---------- */
function PieceBox({ t, p }: { t: Tale; p: D.Piece }) {
  const { name, tone } = D.PIECES[p], list = t.bits.filter((b) => b.block === p);
  const hide = () => t.set({ pieces: t.d.pieces?.filter((x) => x !== p) });
  return <section className={`meter piece m${tone}`}><header><span className={`piece-icon t${tone}`}><Icon name={PIECE_ICON[p]} scale={1.9} /></span><h2>{name}</h2><Button kind="text" className="mini out" aria-label={`Guardar a peça ${name}`} title="Guardar a peça. O que está nela espera" onClick={hide}>×</Button></header><Inside t={t} p={p} list={list} /></section>;
}
function Inside({ t, p, list }: { t: Tale; p: D.Piece; list: D.Bit[] }): ReactNode {
  const make = (label: string) => <Quick label={label} onAdd={(x) => t.open(t.add(p as D.BitBlock, x))} />;
  const nameOf = (id?: string) => t.people.find((x) => x.id === id)?.title;
  const out = (b: D.Bit) => <Button kind="text" className="mini out" aria-label={`Tirar ${b.title}`} onClick={() => t.drop(b.id, 'Tirado')}>×</Button>;
  switch (p) {
    case 'packs': { const packs = D.packsOf(t.people); return packs.length ? <div className="stack tight">{packs.map((g) => <div key={g.name} className="dr-pack"><b>{g.name}</b><ul>{g.people.map((b) => <li key={b.id}><button type="button" onClick={() => t.open(b.id)}><Head t={t} b={b} /><span><span>{b.title}</span>{b.role && <small>{b.role}</small>}</span></button></li>)}</ul></div>)}</div> : <p className="fine">Abra um personagem e escreva o grupo dele. Quem tem o mesmo grupo aparece junto aqui.</p>; }
    case 'moon': return <MoonToday />;
    case 'places': return <>{list.length > 0 && <ul className="dr-places">{list.map((b) => <Place key={b.id} t={t} b={b} />)}</ul>}{make('Novo lugar')}</>;
    case 'rules': return <>{list.length > 0 && <ul className="dr-rules">{list.map((b) => <li key={b.id}><button type="button" onClick={() => t.open(b.id)}><b>{b.title}</b>{b.note && <span>{b.note}</span>}</button></li>)}</ul>}{make('Nova regra')}</>;
    case 'letters': case 'diary': case 'news': return <>{list.length > 0 && <ul className={`dr-papers ${p}`}>{list.map((b) => { const to = [nameOf(b.from) && (p === 'diary' ? nameOf(b.from) : `de ${nameOf(b.from)}`), p === 'letters' && nameOf(b.to) && `para ${nameOf(b.to)}`].filter(Boolean).join(' '); return <li key={b.id}><button type="button" onClick={() => t.open(b.id)}><small>{[to, b.when].filter(Boolean).join(', ') || 'sem data'}</small><b>{b.title}</b>{b.note && <span>{b.note.slice(0, 260)}</span>}</button></li>; })}</ul>}{make(p === 'letters' ? 'Nova carta' : p === 'diary' ? 'Nova página' : 'Nova manchete')}</>;
    case 'ideas': return <>{list.length > 0 && <ul className="lines">{[...list].sort((a, b) => Number(!!a.done) - Number(!!b.done)).map((b) => <li key={b.id} className={b.done ? 'ok' : ''}><button type="button" className="area-check" role="checkbox" aria-checked={!!b.done} aria-label={`Usamos: ${b.title}`} onClick={() => t.edit(b.id, { done: !b.done })}><span aria-hidden="true">{b.done ? '✓' : ''}</span></button><span className="grow">{b.title}</span>{out(b)}</li>)}</ul>}<Quick label="E se..." onAdd={(x) => t.add('ideas', x)} /></>;
    default: { const add = (x: string) => { const link = findLink(x), named = x.replace(/https?:\/\/\S+/i, '').trim(); t.add(p, named || (link && (titleFromLink(link) ?? storeName(link))) || x, { link }); };
      return <>{list.length > 0 && <ul className="lines">{list.map((b) => <li key={b.id}><Icon name={PIECE_ICON[p]} /><span className="grow">{b.link ? <a href={b.link} target="_blank" rel="noreferrer">{b.title}</a> : b.title}</span>{out(b)}</li>)}</ul>}<Quick label={p === 'songs' ? 'Nome ou link da música' : 'Cole um link ou escreva'} onAdd={add} /></>; }
  }
}
function Place({ t, b }: { t: Tale; b: D.Bit }) {
  const src = useUsPhoto(b.photo), n = t.bits.filter((x) => x.block === 'scene' && x.place === b.id).length;
  return <li><button type="button" onClick={() => t.open(b.id)}><span className="dr-pic">{src ? <img src={src} alt="" /> : <Icon name="casa" />}</span><span><b>{b.title}</b>{(b.note || n > 0) && <small>{b.note?.split('\n')[0].slice(0, 90) || count(n, 'cena aqui', 'cenas aqui')}</small>}</span></button></li>;
}
function MoonToday() {
  const { today } = useNow(), p = D.moonAt(today), full = D.nextFull(today);
  return <div className="dr-sky"><Moon p={p} size={58} /><div><b>{D.moonName(p)}</b><small>{full.in === 0 ? 'cheia por volta de hoje' : `cheia por volta de ${full.day.slice(8)}/${full.day.slice(5, 7)}, ${full.in === 1 ? 'amanhã' : `em ${full.in} dias`}`}</small></div></div>;
}

/* ---------- abrir, ler e mudar ---------- */
const KIND: Record<D.BitBlock, [string, string, string]> = { who: ['Personagem', 'Como é', 'Jeito, aparência, passado, o que quer'], scene: ['Cena', 'O que acontece', 'Escreva a cena ou só um resumo'], places: ['Lugar', 'Como é', 'O que tem lá, quem mora, que cheiro tem'], letters: ['Carta', 'Texto', 'Querido...'], diary: ['Página do diário', 'Texto', 'Hoje...'], news: ['Jornal', 'Notícia', 'O que aconteceu'], rules: ['Regra do mundo', 'Explicação', 'Quando vale e o que muda'], ideas: ['Ideia', 'Detalhes', ''], songs: ['Música', 'Detalhes', ''], links: ['Guardado', 'Detalhes', ''] };
const READ: D.BitBlock[] = ['scene', 'letters', 'diary', 'news'];
function BitSheet({ t, b, onClose }: { t: Tale; b: D.Bit; onClose: () => void }) {
  const { us, name, other } = useUs(), me = useMe(), src = useUsPhoto(b.photo), [kind, label, hint] = KIND[b.block];
  const [read, setRead] = useState(READ.includes(b.block) && !!b.note);
  const set = (f: Partial<D.Bit>) => t.edit(b.id, f), text = (v: string) => v.trim() || undefined;
  const scenes = t.bits.filter((x) => x.block === 'scene'), places = t.bits.filter((x) => x.block === 'places'), at = scenes.findIndex((x) => x.id === b.id);
  const move = (by: 1 | -1) => D.swap(scenes, b.id, by).forEach((x) => t.edit(x.id, { pos: x.pos }));
  const who = (l: string, key: 'from' | 'to') => t.people.length > 0 && <Field label={l}>{(x) => <select id={x} value={b[key] ?? ''} onChange={(e) => set({ [key]: e.target.value || undefined })}><option value="">Ninguém ainda</option>{t.people.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select>}</Field>;
  const drop = <Button kind="text" onClick={() => { t.drop(b.id, `${kind}: tirado para os dois`); onClose(); }}>Tirar</Button>;
  const names = (ids: (string | undefined)[]) => pick(t, ids.filter(Boolean) as string[]).map((p) => p.title);
  if (read) return <Sheet title={b.title} onClose={onClose}><article className={`dr-read ${b.block}`}>
    <small>{[b.when, t.bits.find((x) => x.id === b.place)?.title, b.block === 'letters' ? [names([b.from])[0] && `de ${names([b.from])[0]}`, names([b.to])[0] && `para ${names([b.to])[0]}`].filter(Boolean).join(' ') : names(b.block === 'scene' ? b.people ?? [] : [b.from]).join(', ')].filter(Boolean).join(' · ')}</small>
    <Linked text={b.note ?? ''} /><div className="actions"><Button onClick={() => setRead(false)}>Mudar</Button></div></article></Sheet>;
  return <Sheet title={kind} onClose={onClose}><div className="stack">
    {(b.block === 'who' || b.block === 'places') && <div className="us-pick">{b.block === 'who' ? <Head t={t} b={b} /> : src && <span className="dr-pic"><img src={src} alt="" /></span>}<ImageButton label={src ? 'Trocar a foto' : 'Pôr uma foto'} max={700} onPick={(x) => set({ photo: us.addPhoto(x) })} />{b.photo && <Button kind="text" onClick={() => set({ photo: undefined })}>Tirar a foto</Button>}</div>}
    <Field label={b.block === 'who' ? 'Nome' : b.block === 'news' ? 'Manchete' : 'Título'}>{(x) => <AutoText id={x} required maxLength={300} value={b.title} onSave={(title) => set({ title: title.trim() })} />}</Field>
    {b.block === 'who' && <>
      <div className="dr-fields"><Field label="Papel na história">{(x) => <AutoText id={x} maxLength={80} placeholder="alfa, rainha, vizinho" value={b.role ?? ''} onSave={(v) => set({ role: text(v) })} />}</Field>
        <Field label="Matilha, família ou grupo">{(x) => <AutoText id={x} maxLength={80} value={b.group ?? ''} onSave={(v) => set({ group: text(v) })} />}</Field></div>
      <Field label="De quem é">{() => <Pick label="De quem é" clearable value={b.by} options={[[me, 'Meu'], ...(other ? [[other.id, `De ${name}`] as const] : []), ['both', 'Dos dois']]} onPick={(by) => set({ by })} />}</Field></>}
    {['scene', 'letters', 'diary', 'news'].includes(b.block) && <Field label="Quando">{(x) => <AutoText id={x} maxLength={80} placeholder="primeiro inverno, ano 3" value={b.when ?? ''} onSave={(v) => set({ when: text(v) })} />}</Field>}
    {b.block === 'scene' && places.length > 0 && <Field label="Onde">{(x) => <select id={x} value={b.place ?? ''} onChange={(e) => set({ place: e.target.value || undefined })}><option value="">Sem lugar</option>{places.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select>}</Field>}
    {b.block === 'scene' && t.people.length > 0 && <Field label="Quem aparece">{() => <div className="pick" role="group" aria-label="Quem aparece">{t.people.map((p) => { const on = !!b.people?.includes(p.id); return <button type="button" key={p.id} aria-pressed={on} onClick={() => set({ people: on ? b.people!.filter((x) => x !== p.id) : [...(b.people ?? []), p.id] })}>{p.title}</button>; })}</div>}</Field>}
    {b.block === 'letters' && <div className="dr-fields">{who('De', 'from')}{who('Para', 'to')}</div>}
    {b.block === 'diary' && who('Quem escreve', 'from')}
    <div className="dr-write"><Field label={label} hint={(b.note?.length ?? 0) > D.TEXT_MAX - 1000 ? `${b.note!.length} de ${D.TEXT_MAX} letras. Para continuar, abra outra` : undefined}>{(x) => <AutoText id={x} multiline maxLength={D.TEXT_MAX} placeholder={hint} value={b.note ?? ''} onSave={(v) => set({ note: text(v) })} />}</Field></div>
    <div className="actions">{at > 0 && <Button onClick={() => move(-1)}>↑ Mais cedo</Button>}{at >= 0 && at < scenes.length - 1 && <Button onClick={() => move(1)}>↓ Mais tarde</Button>}{drop}</div>
  </div></Sheet>;
}
