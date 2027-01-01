import { useRef, useState, type FormEvent } from 'react';
import * as A from '../core/actions';
import { relativeDay, shortDay } from '../core/dates';
import { SEARCH } from '../core/covers';
import { quotesOf } from '../core/extras';
import * as L from '../core/library';
import { all, get, type Media, type MediaStatus } from '../core/model';
import { photoOk } from '../core/photo';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { AutoText, Button, DateInput, Empty, Field, Icon, Pick, Sheet, Toggle, useNarrow, type IconName } from '../ui/kit';
import { shrink } from '../ui/photos';
import { mediaCard, quoteCard } from '../core/us';
import { plain } from '../core/search';
import { cloud } from '../data/cloud';
import { AddMedia, CoverPicker, FindCovers, Jacket, Numbers, Shelves, Stars } from './Estante';
import { Lombada } from './Lombada';
import { keepCard, Mandar, MusicPicker, songCard } from './Mandar';
import { MediaTogether, WithThem } from './Listas';
import { Bar } from './moneyparts';
import { NumberInput, PageTitle } from './parts';

const ICON: Record<string, IconName> = { game: 'jogo', show: 'tela', fic: 'pena', book: 'livro', kpop: 'musica', music: 'musica', make: 'criar' };
export const iconOf = (shelf: string): IconName => ICON[shelf] ?? 'biblioteca';
export const Cover = ({ m }: { m: Media }) => (photoOk(m.image) ? <img className="cover" src={m.image} alt="" /> : <span className="cover" aria-hidden="true"><Icon name={iconOf(m.shelf)} scale={2.6} /></span>);
export const shelfList = (extra: string[]) => [...L.SHELVES.map((s) => [s.id, s.name] as [string, string]), ...extra.map((x) => [x, x] as [string, string])];

type View = 'covers' | 'shelf' | 'numbers';
const VIEWS: [View, string][] = [['covers', 'Capas'], ['shelf', 'Estante'], ['numbers', 'Números']];
const VIEW = 'biblioteca-jeito';
const readView = (): View => { try { const v = localStorage.getItem(VIEW); return VIEWS.some(([k]) => k === v) ? (v as View) : 'covers'; } catch { return 'covers'; } };

export function Biblioteca() {
  const db = useDb();
  const store = useStore();
  const s = useSettings();
  const [view, setView] = useState(readView);
  const [shelf, setShelf] = useState('');
  const [choose, setChoose] = useState(false);
  const [adding, setAdding] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [music, setMusic] = useState(false);
  const [finding, setFinding] = useState(false);
  const [q, setQ] = useState('');
  const [pub, setPub] = useState<'all' | 'on' | 'end'>('all');
  const everything = all(db, 'media');
  const find = plain(q.trim());
  const list = everything.filter((m) => (!shelf || m.shelf === shelf) && (!find || [m.title, m.creator, m.fandom, m.ship, m.tags].some((x) => x && plain(x).includes(find))) && (shelf !== 'fic' || pub === 'all' || !!m.ongoing === (pub === 'on')))
    .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || b.updatedAt.localeCompare(a.updatedAt));
  const by = (...st: MediaStatus[]) => list.filter((m) => st.includes(m.status));
  const rows: [string, Media[]][] = [['Em andamento', by('doing', 'again')], ['Quero conhecer', by('want')], ['Aguardando lançamento', by('waiting')], ['Em pausa', by('paused')], ['Terminados', by('done')], ['Deixei de lado', by('dropped')]];
  const see = (v?: View) => { if (!v) return; setView(v); try { localStorage.setItem(VIEW, v); } catch { /* sem armazenamento */ } };
  const count = (id: string) => everything.filter((m) => m.shelf === id).length;
  return (
    <>
      <PageTitle icon="biblioteca" title="Biblioteca">
        {everything.length > 8 && <button type="button" className="icon-btn" aria-label="Buscar na biblioteca" aria-expanded={finding} onClick={() => { setFinding(!finding); setQ(''); }}><Icon name="busca" /></button>}
        {everything.length > 0 && <Button onClick={() => setChoose(true)}>O que fazer agora?</Button>}
        <Button kind="main" onClick={() => setFresh(true)}>+ item</Button>
      </PageTitle>
      {everything.length > 0 && <Pick className="lib-views" label="Jeito de ver" value={view} options={VIEWS} onPick={see} />}
      <div className="pick lib-pills" role="group" aria-label="Prateleira">
        <button type="button" aria-pressed={!shelf} onClick={() => setShelf('')}>Tudo</button>
        {shelfList(s.shelves).map(([id, name]) => <button type="button" key={id} aria-pressed={shelf === id} onClick={() => { setShelf(id); setPub('all'); }}>{name}{count(id) > 0 && <small>{count(id)}</small>}</button>)}
        <button type="button" className="ghost" onClick={() => setAdding(!adding)}>+ coleção</button>
      </div>
      {adding && <NewShelf onDone={(name) => { setAdding(false); if (name) setShelf(name); }} />}
      {finding && <input type="search" autoFocus aria-label="Buscar na biblioteca" placeholder="Nome, autor, fandom ou tag" value={q} onChange={(e) => setQ(e.target.value)} />}
      {shelf === 'music' && cloud && store.online && <div className="actions"><Button onClick={() => setMusic(true)}>Procurar no Spotify</Button></div>}
      {shelf === 'fic' && everything.some((m) => m.shelf === 'fic' && m.ongoing) && <Pick label="Publicação" value={pub} options={[['all', 'Todas'], ['on', 'Em publicação'], ['end', 'Completas']]} onPick={(v) => setPub(v ?? 'all')} />}
      {!list.length && (view !== 'numbers' || !everything.length) && <Empty icon={shelf ? iconOf(shelf) : 'biblioteca'}>{find ? 'Nada com essas palavras.' : 'Guarde aqui o que você gosta ou quer conhecer. Só o nome já basta.'}</Empty>}
      {view !== 'numbers' && !find && <FindCovers list={list} />}
      {view === 'covers' && rows.map(([name, items]) => items.length > 0 && <Row key={name} name={name} items={items} />)}
      {view === 'covers' && (!shelf || shelf === 'book' || shelf === 'fic') && !find && <Quotes shelf={shelf} />}
      {view === 'shelf' && list.length > 0 && <Shelves list={list} extra={s.shelves} />}
      {view === 'numbers' && everything.length > 0 && <Numbers list={list} shelf={shelf} />}
      {fresh && <AddMedia start={shelf || L.lastShelf(db)} onClose={() => setFresh(false)} onDone={(to) => { setFresh(false); if (shelf && shelf !== to) setShelf(to); }} />}
      {music && <MusicPicker onClose={() => setMusic(false)} onPick={(x) => { setMusic(false); keepCard(store, crypto.randomUUID(), songCard(x)); }} />}
      {choose && <Chooser onClose={() => setChoose(false)} />}
    </>
  );
}
/** Uma fileira de capas que desliza. "Ver tudo" abre a fileira inteira. */
function Row({ name, items }: { name: string; items: Media[] }) {
  const narrow = useNarrow();
  const [open, set] = useState(false);
  const more = items.length > (narrow ? 3 : 7);
  return <section className="lib-row"><header><h2>{name} <small>{items.length}</small></h2>{more && <Button kind="text" aria-expanded={open} aria-label={`${open ? 'Ver menos' : 'Ver tudo'} em ${name}`} onClick={() => set(!open)}>{open ? 'ver menos' : 'ver tudo'}</Button>}</header>
    <ul className={open ? 'lib-all' : 'lib-strip'}>{items.map((m) => <Item key={m.id} m={m} />)}</ul></section>;
}
function Item({ m }: { m: Media }) {
  const store = useStore();
  const ui = useUi();
  const going = L.active(m), u = L.unitOf(m), p = L.progress(m), total = L.totalOf(m);
  const end = total !== undefined && m.at === total, step = u === '%' || u === 'páginas' ? 10 : 1;
  return <li><button type="button" className="lib-item" onClick={() => ui.media(m.id)}><span className="with-box"><Jacket m={m} /><WithThem m={m} /></span><b>{m.favorite && <><Icon name="favorito" scale={1.2} full /><span className="sr">Favorito: </span></>}{m.title}</b>
    {m.status === 'done' && m.rating ? <Stars n={m.rating} /> : going && <small>{L.where(m) || L.statusName(m)}</small>}{going && p !== undefined && <Bar value={p} total={1} label={`${Math.round(p * 100)}% de ${m.title}`} />}</button>
    {going && (end ? <Button className="mini" kind="main" onClick={() => store.run((d, c) => L.finish(d, c, m), 'Terminado!')}>Terminei</Button>
      : m.shelf !== 'make' && <Button className="mini" aria-label={`Mais ${step} ${u === '%' ? 'por cento' : u} em ${m.title}`} onClick={() => store.run((d, c) => L.setAt(d, c, m, (m.at ?? 0) + step), 'Anotado')}>+{step}{u === '%' ? '%' : ` ${step === 1 ? u.replace(/s$/, '') : u}`}</Button>)}</li>;
}
function Quotes({ shelf }: { shelf: string }) {
  const ui = useUi();
  const list = quotesOf(useDb()).filter((x) => !shelf || x.media.shelf === shelf);
  return list.length ? <details className="card"><summary>Trechos ({list.length})</summary><ul className="quotes">{list.map((x) => <li key={x.id}><p className="pre">{x.text}</p><button type="button" className="linkish" onClick={() => ui.media(x.media.id)}>{[x.media.title, x.at].filter(Boolean).join(', ')}</button> <Mandar small label="mandar no us" image={x.media.image} card={() => quoteCard(x.media, L.shelfOf(x.media.shelf).one, x)} /></li>)}</ul></details> : null;
}
function QuoteBox({ m, save }: { m: Media; save: (f: Partial<Media>, msg?: string) => void }) {
  const { today } = useNow();
  const [text, set] = useState('');
  const [at, setAt] = useState('');
  const list = m.quotes ?? [];
  const add = (e: FormEvent) => { e.preventDefault(); if (!text.trim()) return; const where = at.trim(); save({ quotes: [...list, { id: crypto.randomUUID(), text: text.trim(), at: where ? (/^\d+$/.test(where) ? `${L.unitOf(m) === 'capítulos' ? 'capítulo' : 'página'} ${where}` : where) : undefined, on: today }] }, 'Trecho guardado'); set(''); setAt(''); };
  return <div className="stack tight"><b>Trechos</b>
    {list.length > 0 && <ul className="quotes">{list.map((x) => <li key={x.id}><p className="pre">{x.text}</p><span><small>{x.at}</small><Mandar small label="mandar no us" image={m.image} card={() => quoteCard(m, L.shelfOf(m.shelf).one, x)} /><Button kind="text" className="mini" aria-label={`Tirar trecho ${x.text.slice(0, 30)}`} onClick={() => save({ quotes: list.filter((k) => k.id !== x.id) }, 'Trecho retirado')}>tirar</Button></span></li>)}</ul>}
    <form className="stack tight" onSubmit={add}><textarea aria-label="Novo trecho" rows={2} maxLength={2000} placeholder="Uma frase que você quer lembrar" value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <div className="inline"><input aria-label="Onde está" placeholder={L.unitOf(m) === 'capítulos' ? 'Capítulo' : 'Página'} maxLength={60} value={at} onChange={(e) => setAt(e.target.value)} /><Button type="submit">Guardar</Button></div>}</form></div>;
}
function NewShelf({ onDone }: { onDone: (name?: string) => void }) {
  const store = useStore();
  const [name, set] = useState('');
  return <form className="inline" onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (!n) return; store.run((d, c) => A.saveSettings(d, c, { shelves: [...new Set([...(get(d, 'settings', 'settings')?.shelves ?? []), n])] }), 'Coleção criada'); onDone(n); }}><input autoFocus aria-label="Nome da coleção" placeholder="Ex.: mangás, podcasts" value={name} onChange={(e) => set(e.target.value)} /><Button kind="main" type="submit" disabled={!name.trim()}>Criar</Button></form>;
}

const MOODS: [L.Mood, string][] = [['play', 'Jogar'], ['watch', 'Assistir'], ['read', 'Ler'], ['make', 'Criar algo'], ['any', 'Não sei']];
/** Sugere e sorteia. Nada aqui vira tarefa. */
export function Chooser({ onClose }: { onClose: () => void }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const { today } = useNow();
  const [o, setO] = useState<L.Choice>({ mood: 'any' });
  const [seen, setSeen] = useState<string[]>([]);
  const list = L.eligible(db, o, today);
  const [id, setId] = useState(() => L.draw(list, [])?.id);
  const m = list.find((x) => x.id === id);
  const genres = [...new Set(all(db, 'media').map((x) => x.genre).filter((g): g is string => !!g))].sort();
  const change = (f: Partial<L.Choice>) => { const next = { ...o, ...f }; setO(next); setSeen([]); setId(L.draw(L.eligible(db, next, today), [])?.id); };
  const again = () => { const all = [...seen, ...(m ? [m.id] : [])]; const done = list.every((x) => all.includes(x.id)); const next = L.draw(list, done && m ? [m.id] : all); setSeen(done ? [] : all); setId(next?.id); };
  return (
    <Sheet title="O que fazer agora?" onClose={onClose}>
      <div className="stack">
        <Pick label="Vontade" value={o.mood} options={MOODS} onPick={(mood) => change({ mood: mood ?? 'any', genre: undefined })} />
        <div className="choice" aria-live="polite">{m ? <><Cover m={m} /><div><h3>{m.title}</h3><p className="fine">{[L.shelfOf(m.shelf).one, L.where(m) || L.statusName(m)].join(' · ')}</p></div></> : <p>Nada combina com isso. Tente tirar um filtro.</p>}</div>
        {m && <div className="actions"><Button kind="main" onClick={() => { if (!L.active(m)) store.run((d, c) => L.setStatus(d, c, m, 'doing'), 'Bom proveito'); ui.media(m.id); onClose(); }}>É esse</Button>{list.length > 1 && <Button onClick={again}>Sortear outro</Button>}</div>}
        <details><summary>Filtros</summary><div className="stack">
          <Field label="Tenho">{() => <Pick label="Tempo" clearable value={o.minutes} options={[[15, '15 min'], [30, '30 min'], [60, '1 h'], [120, '2 h']]} onPick={(minutes) => change({ minutes })} />}</Field>
          <Field label="Energia">{() => <Pick label="Energia para isso" clearable value={o.energy} options={[[1, 'Baixa'], [2, 'Média'], [3, 'Alta']]} onPick={(energy) => change({ energy })} />}</Field>
          <Field label="Só">{() => <Pick label="Quais" clearable value={o.pick} options={[['started', 'Já comecei'], ['fresh', 'Coisa nova'], ['favorite', 'Favoritos']]} onPick={(pick) => change({ pick })} />}</Field>
          {genres.length > 0 && <Field label="Gênero">{(x) => <select id={x} value={o.genre ?? ''} onChange={(e) => change({ genre: e.target.value || undefined })}><option value="">Qualquer um</option>{genres.map((g) => <option key={g}>{g}</option>)}</select>}</Field>}
        </div></details>
      </div>
    </Sheet>
  );
}

type TextKey = 'creator' | 'genre' | 'platform' | 'format' | 'link' | 'awards' | 'fandom' | 'ship' | 'tags';
const FIELDS: Record<string, [TextKey, string][]> = {
  game: [['platform', 'Plataforma'], ['genre', 'Gênero'], ['awards', 'Conquistas'], ['link', 'Link']],
  show: [['platform', 'Onde ver'], ['genre', 'Gênero'], ['link', 'Link']],
  fic: [['creator', 'Autor'], ['fandom', 'Fandom'], ['ship', 'Ship'], ['platform', 'Plataforma'], ['tags', 'Tags'], ['link', 'Link']],
  book: [['creator', 'Autor'], ['genre', 'Gênero'], ['format', 'Formato'], ['link', 'Link']],
  kpop: [['creator', 'Grupo ou artista'], ['format', 'Versão'], ['link', 'Link']],
  music: [['creator', 'Artista'], ['link', 'Link']],
  make: [['genre', 'Tipo'], ['link', 'Referência']],
};
export function MediaSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const s = useSettings();
  const { today } = useNow();
  const file = useRef<HTMLInputElement>(null);
  const [covers, setCovers] = useState(false);
  const m = get(db, 'media', id);
  if (!m) return null;
  const shelf = L.shelfOf(m.shelf);
  const save = (f: Partial<Media>, msg?: string) => store.run((d) => { const r = get(d, 'media', id); return r ? [{ ...r, ...f }, ...('title' in f || 'image' in f ? L.twin(d, r, 'title' in f ? { title: f.title } : { image: f.image }) : [])] : []; }, msg);
  const status = (st: MediaStatus) => store.run((d, c) => L.setStatus(d, c, get(d, 'media', id)!, st), shelf.status[st]);
  const wish = L.wishOf(db, m);
  const u = L.unitOf(m);
  const simple: MediaStatus[] = ['want', 'doing', 'paused', 'done'];
  const every: MediaStatus[] = [...simple, 'again', 'waiting', 'dropped'];
  const image = async (f?: File) => { if (!f) return; try { save({ image: await shrink(f, 640) }, 'Capa guardada'); } catch { store.say('Não consegui abrir essa imagem. Tente uma em JPG ou PNG.'); } };
  const link = m.link && /^https?:\/\//i.test(m.link) ? m.link : undefined;
  return (
    <Sheet title={shelf.one} onClose={onClose}>
      <div className="stack">
        <div className="lib-top"><Jacket m={m} /><Lombada m={m} book={11.5} /><div className="stack tight"><AutoText className="big" aria-label="Nome" required value={m.title} onSave={(title) => save({ title })} />{(m.creator || m.fandom) && <small>{m.creator || m.fandom}</small>}
          <div className="actions quiet">{SEARCH[m.shelf] && store.online && <Button className="mini" onClick={() => setCovers(true)}>{m.image ? 'trocar capa' : 'procurar capa'}</Button>}<Button kind="text" className="mini" onClick={() => file.current?.click()}>usar foto minha</Button>{m.image && <Button kind="text" className="mini" onClick={() => save({ image: undefined }, 'Capa retirada')}>tirar</Button>}<Button kind="text" className="mini" onClick={() => save({ spine: (m.spine ?? 0) + 1 })}>outra lombada</Button></div></div>
          <input ref={file} type="file" accept="image/*" hidden data-slot="media" onChange={(e) => { void image(e.target.files?.[0]); e.target.value = ''; }} /></div>
        {covers && <CoverPicker m={m} onClose={() => setCovers(false)} />}
        <Pick label="Situação" value={m.status} options={(simple.includes(m.status) ? [...simple, ...(m.status === 'done' ? ['again' as const] : [])] : [...simple, m.status]).map((k) => [k, shelf.status[k]] as const)} onPick={(v) => v && status(v)} />
        <MediaTogether m={m} />
        {m.shelf !== 'make' && <div className="two">
          {(m.shelf === 'show') && <Field label="Temporada">{(x) => <NumberInput id={x} max={99} value={m.season} onSave={(season) => save({ season })} />}</Field>}
          <Field label={u === '%' ? 'Quanto já jogou (%)' : `Parei em (${u})`}>{(x) => <NumberInput id={x} max={u === '%' ? 100 : 99999} value={m.at} onSave={(v) => (v === undefined ? save({ at: undefined }) : store.run((d, c) => L.setAt(d, c, get(d, 'media', id)!, v), 'Anotado'))} />}</Field>
          {u !== '%' && <Field label={m.shelf === 'show' ? 'Episódios da temporada' : 'Total'}>{(x) => <NumberInput id={x} max={99999} value={m.total} onSave={(total) => save({ total: total || undefined })} />}</Field>}
          {m.shelf === 'game' && <Field label="Horas jogadas">{(x) => <NumberInput id={x} max={99999} value={m.hours} onSave={(hours) => save({ hours })} />}</Field>}
        </div>}
        {m.shelf === 'show' && m.seasons !== undefined && (m.season ?? 1) < m.seasons && m.total !== undefined && m.at === m.total && <Button onClick={() => save({ season: (m.season ?? 1) + 1, at: 0 }, 'Nova temporada')}>Ir para a temporada {(m.season ?? 1) + 1}</Button>}
        {m.ongoing && m.total !== undefined && <Button onClick={() => save({ total: m.total! + 1 }, 'Total atualizado')}>Saiu mais um</Button>}
        {m.status === 'done' && <Field label="O que achou?">{() => <Pick label="Nota" clearable value={m.rating} options={[[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']]} onPick={(rating) => save({ rating })} />}</Field>}
        {link && <p><a href={link} target="_blank" rel="noreferrer noopener">Abrir a página</a></p>}
        <Field label="Anotações">{(x) => <AutoText id={x} multiline value={m.note ?? ''} onSave={(note) => save({ note: note || undefined })} />}</Field>
        {(m.shelf === 'book' || m.shelf === 'fic') && <QuoteBox m={m} save={save} />}
        <details>
          <summary>Mais opções</summary>
          <div className="stack">
            <Toggle label="Favorito" on={!!m.favorite} onChange={(favorite) => save({ favorite })} />
            <Toggle label="Já é meu" on={!!m.owned} onChange={(owned) => save({ owned })} />
            {(m.shelf === 'fic' || m.shelf === 'show') && <Toggle label="Ainda está saindo" hint="Você anota quando sair algo novo" on={!!m.ongoing} onChange={(ongoing) => save({ ongoing })} />}
            <Field label="Situação">{(x) => <select id={x} value={m.status} onChange={(e) => status(e.target.value as MediaStatus)}>{every.map((k) => <option key={k} value={k}>{shelf.status[k]}</option>)}</select>}</Field>
            <Field label="Prateleira">{(x) => <select id={x} value={m.shelf} onChange={(e) => save({ shelf: e.target.value, unit: undefined })}>{shelfList([...new Set([...s.shelves, ...(L.SHELVES.some((k) => k.id === m.shelf) ? [] : [m.shelf])])]).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>}</Field>
            {shelf.units.length > 1 && <Field label="Contar por">{() => <Pick label="Contar por" value={u} options={shelf.units.map((k) => [k, k] as const)} onPick={(unit) => save({ unit })} />}</Field>}
            {m.shelf === 'show' && <Field label="Quantas temporadas">{(x) => <NumberInput id={x} max={99} value={m.seasons} onSave={(seasons) => save({ seasons: seasons || undefined, season: m.season ?? 1 })} />}</Field>}
            <div className="two">{(FIELDS[m.shelf] ?? [['creator', 'Autor'], ['genre', 'Gênero'], ['link', 'Link']] as [TextKey, string][]).map(([k, n]) => <Field key={k} label={n}>{(x) => <AutoText id={x} value={m[k] ?? ''} onSave={(v) => { const t = v.trim(); save({ [k]: t ? (k === 'link' && !/^[a-z]+:/i.test(t) ? `https://${t}` : t) : undefined }); }} />}</Field>)}</div>
            <Field label="Costuma levar">{() => <Pick label="Costuma levar" clearable value={m.minutes} options={[[15, '15 min'], [30, '30 min'], [60, '1 h'], [120, '2 h']]} onPick={(minutes) => save({ minutes })} />}</Field>
            <Field label="Energia que pede">{() => <Pick label="Energia que pede" clearable value={m.energy} options={[[1, 'Baixa'], [2, 'Média'], [3, 'Alta']]} onPick={(energy) => save({ energy })} />}</Field>
            <Field label="Lançamento ou estreia">{(x) => <DateInput id={x} value={m.release ?? ''} onPick={(d) => save({ release: d || undefined, follow: d ? m.follow ?? true : undefined, ...(d > today && m.status === 'want' ? { status: 'waiting' as const } : {}) })} />}</Field>
            {m.release && <Toggle label="Mostrar na agenda" on={!!m.follow} onChange={(follow) => save({ follow })} />}
            {(m.startedOn || m.finishes.length > 0) && <p className="fine">{[m.startedOn && `Começou em ${shortDay(m.startedOn)}`, m.finishes.length > 0 && `terminou em ${m.finishes.map((d) => relativeDay(d, today)).join(', ')}`].filter(Boolean).join('. ')}</p>}
          </div>
        </details>
        <div className="actions quiet">
          {wish ? <Button kind="text" onClick={() => ui.wish(wish.id)}>ver na wishlist</Button> : !m.owned && <Button kind="text" onClick={() => store.run((_, c) => [L.toWish(c, m)], 'Também está na wishlist')}>pôr na wishlist</Button>}
          <Mandar card={(note) => mediaCard(m, m.format && m.shelf === 'music' ? m.format : shelf.one, note)} image={m.image} note={m.note ? 'minha anotação' : undefined} />
          <Button kind="text" onClick={() => { store.run((_, c) => A.remove(c, m), 'Apagado da biblioteca'); onClose(); }}>Apagar</Button>
        </div>
      </div>
    </Sheet>
  );
}
