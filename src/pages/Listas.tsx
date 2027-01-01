import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { makeCtx } from '../core/actions';
import { MONTHS, niceTime, relativeDay, weekday, WEEKDAYS } from '../core/dates';
import { lookOf, kpopItems, type Item as KpopItem } from '../core/kpop';
import * as R from '../core/lists';
import { all, get, type Media } from '../core/model';
import { photoOk } from '../core/photo';
import { plain } from '../core/search';
import { LISTS, web, type UsRow } from '../core/us';
import { useDb, useNow, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { useUs, useUsPhoto } from '../app/us';
import { Button, Card, Empty, Field, Icon, Pick, Sheet, Toggle, useNarrow } from '../ui/kit';
import { Doll, useWho } from '../ui/doll';
import { Pixel } from '../ui/pixel';
import { Jacket } from './Estante';
import { Details, shortWhen } from './Kpop';
import { Face, useMe } from './Us';
import { PlanSheet } from './UsJuntos';

/* ---------- na biblioteca e no kpop ---------- */
/** Pôr e tirar da lista dos dois, a partir da biblioteca. */
function useShare() {
  const { us, items } = useUs();
  const store = useStore();
  const me = useMe();
  return (m: Media) => {
    const row = R.mediaRow(me, m, items);
    if (row) { us.remove(row, 'Tirado da lista'); return; }
    const same = R.sameRow(m, items), photo = photoOk(m.image) ? m.image : undefined;
    if (same) {
      // Já estava escrito na lista: as duas coisas viram uma só.
      if (!same.data.card) us.edit(same, { card: R.mediaData(m).card, ...(photo && !same.data.photo ? { photo: us.addPhoto(photo) } : {}) });
      store.run((d) => { const r = get(d, 'media', m.id); return r ? [{ ...r, usItem: same.id }] : []; });
    } else {
      const made = R.rowFor(me, m);
      us.put('item', { ...made.data, ...(photo ? { photo: us.addPhoto(photo) } : {}) }, {}, made.id);
    }
    us.match();
    store.say('Está em listas, no us');
  };
}
export function MediaTogether({ m }: { m: Media }) {
  const { state, name, items } = useUs();
  const me = useMe();
  const share = useShare();
  if (state !== 'on') return null;
  const row = R.mediaRow(me, m, items);
  return <Toggle label={`${R.doWith(m.shelf)} com ${name}`} hint={row?.data.done ? R.doneName(row.data.list) : 'Entra em listas, no us, só com o nome, a capa e a ficha'} on={!!row} onChange={() => share(m)} />;
}
/** O rostinho na capa do que está na lista dos dois. */
export function WithThem({ m }: { m: Media }) {
  const { state, items, name } = useUs();
  const me = useMe();
  return state === 'on' && R.mediaRow(me, m, items) ? <span className="with-them"><Face mine={false} /><span className="sr">com {name}</span></span> : null;
}
export function KpopTogether({ item }: { item: KpopItem }) {
  const { state, name, items, us } = useUs();
  const store = useStore();
  const me = useMe();
  if (state !== 'on') return null;
  const { id, data } = R.kpopRow(me, item), row = items.find((i) => i.id === id);
  const flip = () => { if (row) us.remove(row, 'Tirado da lista'); else { us.put('item', data, {}, id); us.match(); store.say('Está em listas, no us'); } };
  return <><Toggle label={`Ver com ${name}`} hint="Entra em listas, no us, com a data" on={!!row} onChange={flip} />
    {row && <Toggle label="Já vimos" on={!!row.data.done} onChange={(done) => us.mark(row, done)} />}</>;
}

/* ---------- a página ---------- */
const LAST = 'juki2027:lista';
const lastList = () => { try { const v = localStorage.getItem(LAST); return v && LISTS.includes(v) && v !== 'K-pop' ? v : 'Filmes'; } catch { return 'Filmes'; } };
/** A ficha desta conta que é a mesma coisa da linha. */
const mineOf = (list: { row: UsRow; media: Media }[], row: UsRow) => list.find((x) => x.row.id === row.id)?.media;

function RowJacket({ row, media }: { row: UsRow; media?: Media }) {
  const got = useUsPhoto(media?.image ? undefined : row.data.photo), who = R.whoOf(row), date = R.dateOf(row), copy = row.data.card?.copy as Partial<Media> | undefined;
  if (row.data.card?.type === 'kpop' && !media?.image) return <span className={`jacket drawn t${lookOf(who).tone}`} aria-hidden="true"><Pixel name={date?.type ?? 'event'} /><b>{row.data.title}</b>{date && <small>{shortWhen(date)}</small>}</span>;
  return <Jacket m={{ shelf: R.shelfFrom(row.data.list), creator: copy?.creator, fandom: copy?.fandom, ...(copy?.shelf ? { shelf: copy.shelf } : {}), title: row.data.title ?? '', image: media?.image ?? got } as Media} />;
}

export function Listas() {
  const { items, us, name } = useUs();
  const db = useDb();
  const me = useMe();
  const { today } = useNow();
  const go = useNavigate();
  const [list, setList] = useState('');
  const [seen, setSeen] = useState<string>();
  const [picking, setPicking] = useState(false);
  const now = new Date().toISOString(), every = R.listRows(items), pairs = R.linked(db, items, me);
  const here = every.filter((i) => !list || i.data.list === list), open = here.filter((i) => !i.data.done).reverse(), done = here.filter((i) => i.data.done).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const dated = open.flatMap((row) => { const when = R.whenRow(row, items, now, today); return when ? [{ row, when }] : []; }).sort((a, b) => (a.when.day + (a.when.time ?? '99')).localeCompare(b.when.day + (b.when.time ?? '99')));
  const loose = open.filter((i) => !dated.some((d) => d.row.id === i.id)), count = (l: string) => every.filter((i) => i.data.list === l && !i.data.done).length;
  const shown = every.find((i) => i.id === seen);
  const tile = (row: UsRow) => <Tile key={row.id} row={row} media={mineOf(pairs, row)} open={() => setSeen(row.id)} mark={() => us.mark(row, !row.data.done)} />;
  return <div className="li-page">
    <div className="pick lib-pills" role="group" aria-label="Lista">
      <button type="button" aria-pressed={!list} onClick={() => setList('')}>Tudo</button>
      {LISTS.map((l) => <button type="button" key={l} aria-pressed={list === l} onClick={() => setList(l)}>{R.listName(l)}{count(l) > 0 && <small>{count(l)}</small>}</button>)}
    </div>
    <div className="li-top">
      <Card className="li-add"><Add key={list} list={list} /><div className="actions"><Button onClick={() => setPicking(true)}><Icon name="biblioteca" />Da biblioteca</Button><Button onClick={() => go('/kpop')}><Icon name="musica" />Do kpop</Button></div></Card>
      {loose.length > 1 && <Draw key={`d${list}`} pool={loose} media={(r) => mineOf(pairs, r)} open={setSeen} />}
    </div>
    {dated.length > 0 && <section><h2 className="part">Com data</h2><ul className="li-dates">{dated.map(({ row, when }) => <Dated key={row.id} row={row} when={when} media={mineOf(pairs, row)} open={() => setSeen(row.id)} />)}</ul></section>}
    {loose.length > 0 && <div className={`li-shelves ${list ? 'one' : ''}`}>{(list ? [list] : LISTS).map((l) => { const rows = loose.filter((i) => i.data.list === l); return rows.length > 0 && <Strip key={l} name={R.listName(l)} n={rows.length} all={!!list}>{rows.map(tile)}</Strip>; })}</div>}
    {!open.length && <Empty icon="lista">{list ? 'Nada por aqui ainda.' : `O que você e ${name} querem ver, jogar ou ouvir juntos fica aqui.`}</Empty>}
    {done.length > 0 && <details className="li-done"><summary>{list ? R.doneName(list) : 'Já fizemos'} ({done.length})</summary><ul className="lib-all">{done.map(tile)}</ul></details>}
    {shown && <RowSheet row={shown} media={mineOf(pairs, shown)} onClose={() => setSeen(undefined)} />}
    {picking && <FromLibrary start={list} onClose={() => setPicking(false)} />}
  </div>;
}
function Strip({ name, n, all: whole, children }: { name: string; n: number; all: boolean; children: ReactNode }) {
  const narrow = useNarrow();
  const [open, set] = useState(false), full = whole || open;
  return <section className="lib-row"><header><h2>{name} <small>{n}</small></h2>{!whole && n > (narrow ? 3 : 6) && <Button kind="text" aria-expanded={open} aria-label={`${open ? 'Ver menos' : 'Ver tudo'} em ${name}`} onClick={() => set(!open)}>{open ? 'ver menos' : 'ver tudo'}</Button>}</header><ul className={full ? 'lib-all' : 'lib-strip'}>{children}</ul></section>;
}
function Tile({ row, media, open, mark }: { row: UsRow; media?: Media; open: () => void; mark: () => void }) {
  const { name } = useUs(), { title, done } = row.data;
  return <li className={`li-tile ${done ? 'done' : ''}`}><button type="button" className="lib-item" onClick={open}><RowJacket row={row} media={media} /><b>{title}</b><small className="us-from"><Face mine={row.mine} /><span className="sr">quem pôs: </span>{row.mine ? 'você' : name}</small></button>
    <button type="button" className="li-check" aria-pressed={!!done} aria-label={`${R.doneName(row.data.list)}: ${title}`} title={R.doneName(row.data.list)} onClick={mark}><i aria-hidden="true">✓</i></button></li>;
}
function Dated({ row, when, media, open }: { row: UsRow; when: R.When; media?: Media; open: () => void }) {
  const { name } = useUs();
  const me = useMe();
  const { today } = useNow();
  const date = R.dateOf(row), kpop = row.data.card?.type === 'kpop', p = when.plan;
  const state = p ? (when.ok ? 'combinado' : p.data.by === me ? `esperando ${name}` : `${name} propôs`) : when.end ? `até ${Number(when.end.slice(8))} ${MONTHS[Number(when.end.slice(5, 7)) - 1].slice(0, 3)}` : '';
  return <li><button type="button" onClick={open}><span className={`li-day ${kpop ? `t${lookOf(R.whoOf(row)).tone}` : ''}`}><small>{WEEKDAYS[weekday(when.day)].slice(0, 3)}</small><b>{Number(when.day.slice(8))}</b><small>{MONTHS[Number(when.day.slice(5, 7)) - 1].slice(0, 3)}</small></span>
    <span className="li-what"><b>{row.data.title}</b><small>{[relativeDay(when.day, today), when.time && niceTime(when.time)].filter(Boolean).join(', ')}</small>{state && <small>{state}</small>}</span>
    {kpop ? <Pixel name={date?.type ?? 'event'} /> : <span className="li-thumb"><RowJacket row={row} media={media} /></span>}</button></li>;
}
/** Escrever algo novo. Se já existe na biblioteca, dá para usar a ficha de lá. */
function Add({ list }: { list: string }) {
  const { us, items } = useUs();
  const db = useDb();
  const store = useStore();
  const me = useMe();
  const share = useShare();
  const [text, set] = useState('');
  const [to, setTo] = useState(list || lastList());
  const find = plain(text.trim()), hits = find.length > 1 ? all(db, 'media').filter((m) => plain(m.title).includes(find) && !R.mediaRow(me, m, items)).slice(0, 3) : [];
  const choose = (l: string) => { setTo(l); try { localStorage.setItem(LAST, l); } catch { /* sem armazenamento */ } };
  const add = (e: FormEvent) => {
    e.preventDefault();
    const title = text.trim().slice(0, 200);
    if (!title) return;
    if (R.listRows(items).some((i) => !i.data.done && i.data.list === to && plain(i.data.title ?? '') === plain(title))) { store.say('Já está na lista'); set(''); return; }
    us.put('item', { list: to, title });
    set('');
  };
  return <form className="stack tight" onSubmit={add}><div className="quick solo"><span aria-hidden="true">+</span><input aria-label="Novo na lista" placeholder="O que vamos ver?" enterKeyHint="done" maxLength={200} value={text} onChange={(e) => set(e.target.value)} />
    <select aria-label="Em qual lista" value={to} onChange={(e) => choose(e.target.value)}>{LISTS.map((l) => <option key={l} value={l}>{R.listName(l)}</option>)}</select>{text.trim() && <Button kind="main" type="submit">Pôr</Button>}</div>
    {hits.length > 0 && <div className="li-hits"><small>Na sua biblioteca:</small>{hits.map((m) => <Button key={m.id} className="mini" onClick={() => { share(m); set(''); }}>{m.title}</Button>)}</div>}</form>;
}
/** Os dois bonequinhos escolhem por vocês. */
function Draw({ pool, media, open }: { pool: UsRow[]; media: (r: UsRow) => Media | undefined; open: (id: string) => void }) {
  const mine = useWho(), theirs = useWho(false);
  const [id, setId] = useState<string>();
  const [plan, setPlan] = useState(false);
  const won = pool.find((i) => i.id === id);
  const draw = () => { const left = pool.filter((i) => i.id !== id); setId(left[Math.floor(Math.random() * left.length)]?.id); };
  return <Card className="li-draw"><div className="li-dolls">{won ? <button type="button" className="li-thumb" aria-label={`Abrir ${won.data.title}`} onClick={() => open(won.id)}><RowJacket row={won} media={media(won)} /></button> : <><Doll who={mine} size={62} /><Doll who={theirs} size={62} /></>}</div>
    <div><p aria-live="polite">{won ? <>Saiu <b>{won.data.title}</b></> : <b>O que vai ser hoje?</b>}</p><div className="actions">{won && <Button kind="main" onClick={() => setPlan(true)}>Combinar</Button>}<Button onClick={draw}>{won ? 'Sortear outro' : 'Sortear'}</Button></div></div>
    {plan && won && <PlanSheet draft={{ title: won.data.title, row: { id: won.id, data: won.data } }} onClose={() => setPlan(false)} />}</Card>;
}
function RowSheet({ row, media, onClose }: { row: UsRow; media?: Media; onClose: () => void }) {
  const { us, items, name } = useUs();
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const go = useNavigate();
  const me = useMe();
  const { today } = useNow();
  const [plan, setPlan] = useState(false);
  const [date, setDate] = useState(false);
  const { data } = row, when = R.whenRow(row, items, new Date().toISOString(), today), copy = data.card?.copy as Partial<Media> | undefined, link = web(data.card?.link), event = R.eventRec(db, me, row), kpop = data.card?.type === 'kpop';
  const item = R.dateOf(row), own = item && kpopItems(db).find((i) => i.id === item.id), photo = data.photo;
  const save = async () => {
    const rec = R.keepRow(makeCtx(), row);
    store.run(() => [rec], 'Guardado na sua biblioteca');
    us.match();
    const image = photo && await us.photo(photo), r = store.db.get(rec.id);
    if (photoOk(image) && r?.kind === 'media' && !r.deletedAt && !r.image) store.run(() => [{ ...r, image }]);
  };
  const start = when && !when.plan && when.time && !when.end ? (copy as { at?: string } | undefined)?.at : undefined;
  if (date && item) return <Details item={own ?? item} onClose={onClose} />;
  return <Sheet title={R.listName(data.list ?? '')} onClose={onClose}><div className="stack">
    <div className="lib-top"><RowJacket row={row} media={media} /><div className="stack tight"><h3>{data.title}</h3>{copy?.creator && <small>{copy.creator}</small>}<small className="us-from"><Face mine={row.mine} />{row.mine ? 'você pôs' : `${name} pôs`}</small>
      {when && <p>{[relativeDay(when.day, today), when.time && niceTime(when.time)].filter(Boolean).join(', ')}{when.plan && <small> {when.ok ? 'combinado' : when.plan.data.by === me ? `esperando ${name}` : `${name} propôs`}</small>}</p>}</div></div>
    <Toggle label={R.doneName(data.list)} hint={media ? 'Marca também na sua biblioteca' : undefined} on={!!data.done} onChange={(v) => us.mark(row, v)} />
    <div className="actions">{when?.plan ? <Button onClick={() => go('/us/planos')}>Ver em planos</Button> : !data.done && <Button kind="main" onClick={() => setPlan(true)}>Combinar um horário</Button>}
      {media ? <Button onClick={() => { onClose(); ui.media(media.id); }}>Abrir na biblioteca</Button> : !kpop && <Button onClick={() => void save()}>Guardar na minha biblioteca</Button>}
      {item && <Button onClick={() => setDate(true)}>Ver a data</Button>}{event && <Button onClick={() => { onClose(); ui.event(event.id); }}>Abrir na agenda</Button>}
      {link && <a className="btn plain" href={link} target="_blank" rel="noreferrer noopener">Abrir o link</a>}</div>
    {!data.card && <Field label="Lista">{(x) => <select id={x} value={data.list} onChange={(e) => us.edit(row, { list: e.target.value })}>{LISTS.map((l) => <option key={l} value={l}>{R.listName(l)}</option>)}</select>}</Field>}
    <div className="actions quiet"><Button kind="text" onClick={() => { us.remove(row, 'Tirado da lista'); onClose(); }}>Tirar da lista</Button></div>
    {plan && <PlanSheet draft={{ title: data.title, start, day: when?.day, link, row: { id: row.id, data } }} onClose={() => setPlan(false)} />}
  </div></Sheet>;
}
/** Escolher da própria biblioteca. Só vai o que for tocado. */
function FromLibrary({ start, onClose }: { start: string; onClose: () => void }) {
  const { items, name } = useUs();
  const db = useDb();
  const me = useMe();
  const share = useShare();
  const [q, set] = useState('');
  const [list, setList] = useState(start);
  const find = plain(q.trim()), media = all(db, 'media').filter((m) => m.status !== 'dropped'), lists = LISTS.filter((l) => media.some((m) => R.listFor(m.shelf) === l));
  const rows = media.filter((m) => (!list || R.listFor(m.shelf) === list) && (!find || plain(`${m.title} ${m.creator ?? ''}`).includes(find))).sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || b.updatedAt.localeCompare(a.updatedAt));
  return <Sheet title="Da sua biblioteca" onClose={onClose}><div className="stack">
    <p className="fine">Toque no que quer dividir com {name}. O resto continua só seu.</p>
    <input type="search" aria-label="Buscar na biblioteca" placeholder="Buscar" value={q} onChange={(e) => set(e.target.value)} />
    {lists.length > 1 && <Pick label="Lista" clearable value={list || undefined} options={lists.map((l) => [l, R.listName(l)] as const)} onPick={(l) => setList(l ?? '')} />}
    {rows.length ? <ul className="lib-hits li-pick">{rows.slice(0, 60).map((m) => { const on = !!R.mediaRow(me, m, items); return <li key={m.id}><button type="button" className="lib-item" aria-pressed={on} onClick={() => share(m)}><span className="with-box"><Jacket m={m} />{on && <i className="li-on" aria-hidden="true">✓</i>}</span><b>{m.title}</b></button></li>; })}</ul> : <p className="fine">{media.length ? 'Nada com esse nome.' : 'Sua biblioteca ainda está vazia.'}</p>}
    {rows.length > 60 && <p className="fine">Busque pelo nome para ver o resto.</p>}
  </div></Sheet>;
}
