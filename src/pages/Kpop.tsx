import { useEffect, useState, type FormEvent } from 'react';
import { saveSettings } from '../core/actions';
import { addDays, addMonths, longDay, MONTHS, monthStart, niceTime, range, relativeDay, shortDay, weekday, weekStart, WEEKDAYS, type Day } from '../core/dates';
import { useSearchParams } from 'react-router-dom';
import { Colecao } from './Colecao';
import { shelves } from '../core/collection';
import { photoOk } from '../core/photo';
import * as K from '../core/kpop';
import { settingsOf } from '../core/model';
import { eventCard, instant } from '../core/us';
import { Mandar } from './Mandar';
import { useMe } from './Us';
import { VerJunto } from './UsJuntos';
import { KpopTogether } from './Listas';
import { kpopRow } from '../core/lists';
import { useUs } from '../app/us';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { AutoText, Button, DateInput, Empty, Field, Icon, Pick, Sheet, Toggle } from '../ui/kit';
import { PhotoPicker, usePhoto } from '../ui/photos';
import { Pixel } from '../ui/pixel';

type View = 'home' | 'mural' | 'month' | 'both' | 'mine';
const VIEWS: [View, string][] = [['home', 'Início'], ['mural', 'Mural'], ['month', 'Mês'], ['both', 'Em comum'], ['mine', 'Coleção']];
const KEY = 'juki2027:kpop';
const lastView = (): View => { try { const v = localStorage.getItem(KEY); return VIEWS.some(([x]) => x === v) ? (v as View) : 'home'; } catch { return 'home'; } };
const typeName = (t: K.KpopType) => ({ show: 'Show', release: 'Lançamento', tv: 'TV e YouTube', mag: 'Revista', event: 'Evento', bday: 'Aniversário' })[t];
const whenOf = (i: K.Item, today: Day) => i.month ? (i.type === 'mag' ? 'edição deste mês' : 'este mês, sem dia certo ainda') : [i.end ? `${shortDay(i.day)} a ${shortDay(i.end)}` : relativeDay(i.day, today), !i.end && i.time && niceTime(i.time)].filter(Boolean).join(' às ');
const toneOf = (i: K.Item) => `t${K.lookOf(i.who[0]).tone}`;
const headOf = (i: K.Item) => K.actOf(i) || typeName(i.type);

const Face = ({ name }: { name: string }) => { const l = K.lookOf(name); const photo = usePhoto(`k-${name}`); return <i className={`face t${l.tone}`} aria-hidden="true" {...photo}>{photo['data-photo'] ? '' : l.short}</i>; };

/** Linha simples, usada na tela Hoje, no dia tocado e no que já passou. */
export function KpopRow({ item: i }: { item: K.Item }) {
  const { today } = useNow();
  const [open, set] = useState(false);
  return <li className="row kp-row"><Pixel name={i.type} /><button type="button" className="row-main" onClick={() => set(true)}><b>{i.title}</b><small>{[whenOf(i, today), i.place].filter(Boolean).join(' · ')}</small></button>{open && <Details item={i} onClose={() => set(false)} />}</li>;
}
export function Details({ item, onClose }: { item: K.Item; onClose: () => void }) {
  const db = useDb();
  const [cur, go] = useState(item.id);
  const store = useStore();
  const ui = useUi();
  const { today } = useNow();
  const me = useMe(), all = K.kpopItems(db), i = (item.id === cur ? undefined : all.find((x) => x.id === cur)) ?? item, others = K.stopsOf(all, i, today).filter((x) => x.id !== i.id);
  const later = K.isLater(db, i), past = !i.month && (i.end ?? i.day) < today;
  return (
    <Sheet title={typeName(i.type)} onClose={onClose}>
      <div className="stack">
        <div className="kp-top"><Pixel name={i.type} /><div><h3>{i.title}</h3><p className="fine">{[whenOf(i, today), i.place].filter(Boolean).join(' · ')}</p></div></div>
        {i.who.length > 0 && <p className="kp-who">{i.who.map((w) => <span key={w}><Face name={w} />{K.nameOf(w)}</span>)}</p>}
        {!i.own && !i.month && !past && <Toggle label="Me lembrar" hint="Entra no resumo da manhã e nos avisos com horário, se eles estiverem ligados" on={!!i.event} onChange={() => store.run((d, c) => K.toggleFollow(d, c, i), i.event ? 'Lembrete tirado' : 'Vou lembrar você')} />}
        {!i.own && i.type !== 'bday' && <Toggle label="Ver depois" hint="Guarda na biblioteca, sem prazo" on={later} onChange={() => store.run((d, c) => K.toggleLater(d, c, i), later ? 'Tirado da biblioteca' : 'Guardado na biblioteca')} />}
        {i.type !== 'bday' && <KpopTogether item={i} />}
        <div className="actions">{i.src && <a className="btn plain" href={i.src} target="_blank" rel="noopener noreferrer">{i.own ? 'Abrir o link' : 'Ver a fonte'}</a>}{!i.own && <Mandar card={() => eventCard({ title: i.title, date: i.day, endDate: i.end, time: i.time }, [whenOf(i, today), i.place].filter(Boolean).join(' · '), false, i.src, true)} />}{!past && !i.month && i.time && <VerJunto draft={{ title: i.title, start: instant(i.day, i.time), link: i.src, ...(i.type !== 'bday' ? { row: kpopRow(me, i) } : {}) }} />}{i.own && <Button onClick={() => { onClose(); ui.event(i.event!.id); }}>Mudar ou apagar</Button>}</div>
        {others.length > 0 && <section><h3>Outras datas</h3><Stops list={others} open={(x) => go(x.id)} /></section>}
      </div>
    </Sheet>
  );
}
function Poster({ item: i, open }: { item: K.Item; open: () => void }) {
  const { today } = useNow();
  const photo = usePhoto(`k-${i.who[0] ?? ''}`);
  const store = useStore();
  return (
    <li className="poster">
      <button type="button" className="poster-main" onClick={open} aria-label={`${typeName(i.type)}: ${i.title}, ${whenOf(i, today)}`} title={i.title}>
        <span className={`poster-top ${toneOf(i)}`} {...photo}><Pixel name={i.type} /><b className={/\S{11}/.test(headOf(i)) ? 'long' : undefined}>{headOf(i)}</b></span>
        <span className="poster-text"><strong>{i.month ? 'Este mês' : i.end ? `${Number(i.day.slice(8))} a ${Number(i.end.slice(8))}` : Number(i.day.slice(8))}{!i.month && <small> {MONTHS[Number((i.end ?? i.day).slice(5, 7)) - 1].slice(0, 3)}</small>}</strong>
          <span>{K.eventOf(i)}</span><small>{[i.city, !i.end && i.time && niceTime(i.time)].filter(Boolean).join(' · ')}</small></span>
      </button>
      {!i.own && !i.month && <button type="button" className="poster-pin" aria-pressed={!!i.event} aria-label={`Me lembrar: ${i.title}, ${shortDay(i.day)}`} title="Me lembrar" onClick={() => store.run((d, c) => K.toggleFollow(d, c, i), i.event ? 'Lembrete tirado' : 'Vou lembrar você')}><i aria-hidden="true">{i.event ? '✓' : '+'}</i></button>}
    </li>
  );
}
/** Só nas páginas de outros interesses. */
function Mural({ list, open }: { list: K.Item[]; open: (i: K.Item) => void }) {
  const { today } = useNow();
  const [many, setMany] = useState(14);
  const next = K.upcoming(list, today), week = addDays(today, 6);
  const soon = next.filter((i) => i.day <= week), rest = next.filter((i) => i.day > week), past = K.justPassed(list, today);
  const wall = (title: string, items: K.Item[]) => items.length > 0 && <section><h2>{title}</h2><ul className="posters">{items.map((i) => <Poster key={i.id} item={i} open={() => open(i)} />)}</ul></section>;
  return <>
    {wall('Próximos dias', soon)}
    {wall('Mais para a frente', rest.slice(0, many))}
    {rest.length > many && <Button kind="text" className="start" onClick={() => setMany(many + 14)}>ver mais</Button>}
    {!next.length && <Empty icon="musica">Nenhuma data por aqui. Se vir um aviso, é só colar.</Empty>}
    {past.length > 0 && <details><summary>Passou há pouco</summary><ul className="rows">{past.map((i) => <KpopRow key={i.id} item={i} />)}</ul></details>}
  </>;
}
/** O que os dois acompanham, com o convite para ver junto em cada data. */
function Both({ list, open }: { list: K.Item[]; open: (i: K.Item) => void }) {
  const me = useMe();
  const { other, name } = useUs();
  const { today } = useNow();
  const [many, setMany] = useState(15);
  const names = K.namesIn([other?.groups, other?.utts].filter(Boolean).join(',')), next = K.upcoming(K.shared(list, names), today);
  if (!names.length) return <Empty icon="musica">A lista de {name} ainda não chegou aqui. Ela vem quando {name} abrir o app.</Empty>;
  if (!next.length) return <Empty icon="musica">Nenhuma data em comum por enquanto.</Empty>;
  return <section><p className="fine">Artistas que você e {name} acompanham.</p><ul className="rows kp-both">{next.slice(0, many).map((i) => <li key={i.id} className="row kp-row"><Pixel name={i.type} /><button type="button" className="row-main" onClick={() => open(i)}><b>{K.labelOf(i)}</b><small>{whenOf(i, today)}</small></button>{i.type !== 'bday' && <VerJunto draft={{ title: K.labelOf(i), day: i.day >= today ? i.day : today, ...(i.time && !i.end ? { start: instant(i.day, i.time) } : {}), link: i.src, row: kpopRow(me, i) }} />}</li>)}</ul>{next.length > many && <Button kind="text" className="start" onClick={() => setMany(many + 15)}>ver mais</Button>}</section>;
}
const Months = ({ first, set }: { first: Day; set: (d: Day) => void }) => <div className="agenda-nav kp-nav"><button type="button" className="icon-btn" aria-label="Mês anterior" onClick={() => set(addMonths(first, -1))}>‹</button><button type="button" className="icon-btn" aria-label="Próximo mês" onClick={() => set(addMonths(first, 1))}>›</button><h2 aria-live="polite">{MONTHS[Number(first.slice(5, 7)) - 1]} de {first.slice(0, 4)}</h2></div>;
function Month({ list, first, open }: { list: K.Item[]; first: Day; open: (i: K.Item) => void }) {
  const { today } = useNow();
  const last = addDays(addMonths(first, 1), -1);
  const [picked, pick] = useState<Day>();
  const day = picked && picked >= first && picked <= last ? picked : today >= first && today <= last ? today : first;
  const at = list.filter((i) => !i.month && i.day <= day && (i.end ?? i.day) >= day);
  return <>
    <div className="kp-month">
      <div className="kp-week kp-head" aria-hidden="true">{WEEKDAYS.map((w) => <small key={w}>{w.slice(0, 3)}</small>)}</div>
      {range(weekStart(first), last).filter((d) => weekday(d) === 0).map((w) => { const days = range(w, addDays(w, 6)); const inside = days.filter((d) => d >= first && d <= last); return (
        <div className="kp-week" key={w}>
          {days.map((d, n) => <button type="button" key={d} className={`kp-day ${d === today ? 'now' : ''} ${d === day ? 'picked' : ''}`} style={{ gridColumn: n + 1 }} disabled={!inside.includes(d)} aria-label={longDay(d)} aria-pressed={d === day} onClick={() => pick(d)}>{inside.includes(d) && <b>{Number(d.slice(8))}</b>}</button>)}
          {K.bars(list, inside[0], inside[inside.length - 1]).map((b) => <button type="button" key={b.item.id} className={`kp-bar ${toneOf(b.item)} ${b.came ? 'came' : ''} ${b.goes ? 'goes' : ''} ${b.size === 1 ? 'one' : ''}`} style={{ gridColumn: `${weekday(inside[0]) + b.from + 1} / span ${b.size}`, gridRow: b.lane + 2 }} title={b.item.title} aria-label={b.item.title} onClick={() => open(b.item)}><Pixel name={b.item.type} />{b.size === 1 && !b.item.own ? <span>{K.actOf(b.item)}<small>{K.eventOf(b.item)}</small></span> : <span>{K.labelOf(b.item)}</span>}</button>)}
        </div>); })}
    </div>
    <section className="kp-picked"><h2>{relativeDay(day, today) === 'hoje' ? 'Hoje' : longDay(day)}</h2>{at.length ? <ul className="rows">{at.map((i) => <KpopRow key={i.id} item={i} />)}</ul> : <p className="fine">Nada neste dia.</p>}</section>
  </>;
}
/** Bonequinho da pessoa, quando já foi desenhado: um PNG em assets/utts com o nome da pessoa. */
const DOLLS = new Map(Object.entries(import.meta.glob<string>('../assets/utts/*.png', { eager: true, query: '?url', import: 'default' })).map(([path, url]) => [path.replace(/.*\/|\.png$/g, ''), url]));
const dollOf = (a: string) => DOLLS.get(K.nameOf(a).normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, ''));
const BODY = ['....kkkkkk....', '...kkkkkkkk...', '..kkkkkkkkkk..', '..kkkkkkkkkk..', '..kkkkkkkkkk..', '..kkkkkkkkkk..', '..kkkkkkkkkk..', '...kkkkkkkk...', '.....kkkk.....', '...kkkkkkkk...', '..kkkkkkkkkk..', '..kkkkkkkkkk..', '..kk.kkkk.kk..', '..kk.kkkk.kk..', '..kk.kkkk.kk..', '.....kkkk.....', '....kkkkkk....', '....kk..kk....', '....kk..kk....', '....kk..kk....', '...kkk..kkk...'];
const SHADE = BODY.map((r, y) => r.replace(/k+/g, (run, x: number) => `M${x} ${y}h${run.length}v1h-${run.length}z`).replace(/\./g, '')).join('');
/** A pessoa: o bonequinho, a foto escolhida ou uma silhueta na cor do grupo. */
function Body({ name }: { name: string }) {
  const photo = usePhoto(`k-${name}`), doll = dollOf(name);
  return doll ? <img className="kp-body" src={doll} alt="" /> : photo['data-photo'] ? <i className="kp-body" aria-hidden="true" {...photo} /> : <svg className={`kp-body m${K.lookOf(name).tone}`} viewBox="0 0 14 21" shapeRendering="crispEdges" aria-hidden="true"><path d={SHADE} /></svg>;
}
const Tag = ({ name }: { name: string }) => { const g = K.groupOf(name); return g ? <span className={`kp-tag t${K.lookOf(name).tone}`}>{g}</span> : null; };
export const shortWhen = (i: K.Item) => { const day = (d: Day) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)}`; return i.month ? 'este mês' : !i.end ? day(i.day) : i.end.slice(0, 7) === i.day.slice(0, 7) ? `${Number(i.day.slice(8))} a ${day(i.end)}` : `${day(i.day)} a ${day(i.end)}`; };
const Stops = ({ list, open }: { list: K.Item[]; open: (i: K.Item) => void }) => {
  const [all, setAll] = useState(false), shown = all || list.length < 10 ? list : list.slice(0, 7);
  return <><ol className={`kp-stops m${K.lookOf(list[0]?.who[0]).tone}`}>{shown.map((i) => <li key={i.id}><button type="button" onClick={() => open(i)}><b>{shortWhen(i)}</b><span>{i.city ?? i.place ?? K.eventOf(i)}</span>{i.event && <small>vou lembrar</small>}</button></li>)}</ol>{shown.length < list.length && <Button kind="text" className="start" onClick={() => setAll(true)}>Ver as outras {list.length - shown.length}</Button>}</>;
};
/** Quem é cada um: os utts em cartões e os grupos em lista, sempre com a data mais perto. */
function Home({ list, groups, utts, go, open }: { list: K.Item[]; groups: string[]; utts: string[]; go: (a: string) => void; open: (i: K.Item) => void }) {
  const { today } = useNow();
  const [side, setSide] = useState<'utts' | 'groups'>(utts.length ? 'utts' : 'groups');
  const order = (names: string[]) => names.map((a) => ({ a, i: K.nearest(list, a, today) })).sort((x, y) => key(x.i).localeCompare(key(y.i)));
  const key = (i?: K.Item) => (!i ? '9' : i.month || i.day < today ? today : i.day);
  const week = K.upcoming(list, today).filter((i) => i.day <= addDays(today, 6));
  return <>
    {week.length > 0 && <section><h2>Esta semana</h2><ul className="kp-soon">{week.map((i) => <li key={i.id}><button type="button" className={toneOf(i)} onClick={() => open(i)}><Pixel name={i.type} /><span><b>{i.own ? i.title : headOf(i)}{K.sideOf(i) && <em> · {K.sideOf(i)}</em>}</b><small>{[shortWhen(i), i.own ? undefined : i.city ?? K.eventOf(i)].filter(Boolean).join(' · ')}</small></span></button></li>)}</ul></section>}
    {utts.length > 0 && groups.length > 0 && <div className="kp-tabs kp-side" role="group" aria-label="Mostrar"><button type="button" aria-pressed={side === 'utts'} onClick={() => setSide('utts')}>Utts</button><button type="button" aria-pressed={side === 'groups'} onClick={() => setSide('groups')}>Grupos</button></div>}
    <div className={`kp-home ${side} ${utts.length && groups.length ? '' : 'one'}`}>
      {utts.length > 0 && <section className="kp-u"><h2>Utts</h2><ul className="kp-utts">{order(utts).map(({ a, i }) => <li key={a}><button type="button" onClick={() => go(a)}><Body name={a} /><span><span className="kp-who-is"><b>{K.nameOf(a)}</b><Tag name={a} /></span>{i ? <><strong>{shortWhen(i)}</strong><span>{[K.eventOf(i), i.city].filter(Boolean).join(', ')}</span>{K.withGroup(i, a) && <small>com o grupo</small>}</> : <small>sem data por agora</small>}</span></button></li>)}</ul></section>}
      {groups.length > 0 && <section className="kp-g"><h2>Grupos</h2><ul className="kp-groups">{order(groups).map(({ a, i }) => <li key={a}><button type="button" onClick={() => go(a)}><Face name={a} /><span><b>{K.nameOf(a)}</b><small>{i ? [shortWhen(i), K.actOf(i) !== a && !K.actOf(i).includes(a) && K.actOf(i), K.eventOf(i)].filter(Boolean).join(' · ') : 'sem data por agora'}</small></span><span className="kp-minis">{utts.filter((u) => K.groupOf(u) === a).map((u) => <Face key={u} name={u} />)}</span></button></li>)}</ul></section>}
    </div></>;
}
/** A pastinha de um grupo, com os utts dentro, ou de um utt. */
function Folder({ name, list, groups, utts, go, open, piece, collection }: { name: string; list: K.Item[]; groups: string[]; utts: string[]; go: (a?: string) => void; open: (i: K.Item) => void; piece: (id: string) => void; collection: () => void }) {
  const db = useDb();
  const { today } = useNow();
  useEffect(() => { window.scrollTo(0, 0); }, [name]);
  const group = K.groupOf(name), isUtt = utts.includes(name), inside = isUtt ? [name] : utts.filter((u) => K.groupOf(u) === name), loose = utts.filter((u) => !groups.includes(K.groupOf(u) ?? ''));
  const mine = [...K.thisMonth(list, today), ...K.upcoming(list, today)].filter((i) => K.isOf(i, name)), next = K.nearest(list, name, today);
  const all = K.tours(mine), trips = all.filter((t) => t.item.type === 'show' && t.stops.length > 1), rest = all.filter((t) => !trips.includes(t)).map((t) => t.item);
  const shelf = shelves(db, undefined, isUtt && group && group !== 'solo' ? group : name)[0], pieces = (shelf?.members ?? []).filter((m) => !isUtt || !group || m.name === K.nameOf(name)).flatMap((m) => m.items);
  const leaf = (u: string) => <button type="button" key={u} className="leaf" aria-current={u === name ? 'page' : undefined} onClick={() => go(u)}><i className={`m${K.lookOf(u).tone}`} aria-hidden="true" />{K.nameOf(u)}</button>;
  return <div className="kp-desk">
    <nav className="kp-tree" aria-label="Grupos e utts">{[...groups].sort((a, b) => Number(utts.some((u) => K.groupOf(u) === b)) - Number(utts.some((u) => K.groupOf(u) === a)) || a.localeCompare(b, 'pt-BR')).map((g) => <div key={g}><button type="button" aria-current={g === name ? 'page' : undefined} onClick={() => go(g)}><Face name={g} /><b>{K.nameOf(g)}</b></button>{utts.filter((u) => K.groupOf(u) === g).map(leaf)}</div>)}{loose.length > 0 && <div><small>outros utts</small>{loose.map(leaf)}</div>}</nav>
    <div className="kp-folder">
      <div><Button kind="text" className="start" onClick={() => go()}>‹ Todos</Button></div>
      <header className={`kp-cover t${K.lookOf(name).tone}`}><div><h2>{K.nameOf(name)}</h2>{isUtt && group && (groups.includes(group) ? <button type="button" className="linkish" onClick={() => go(group)}>{group}</button> : <small>{group}</small>)}<small>{next ? (next.month ? `este mês: ${K.eventOf(next)}` : `próxima data: ${shortWhen(next)}`) : 'sem data por agora'}</small></div>
        {inside.length > 0 && <div className="kp-stage">{inside.map((u) => isUtt ? <span key={u}><Body name={u} /></span> : <button type="button" key={u} onClick={() => go(u)}><Body name={u} /><b>{K.nameOf(u)}</b></button>)}</div>}</header>
      <div className="kp-cols">
        {trips.map(({ item: i, stops }) => <section key={i.id} className="card"><h3><Pixel name="show" /><span>{K.actOf(i) === name ? '' : `${K.actOf(i)} · `}{K.eventOf(i)}</span><small>{stops.length} datas</small></h3><Stops list={stops} open={open} /></section>)}
        {rest.length > 0 && <section className="card"><h3><Pixel name="release" /><span>{trips.length ? 'Lançamentos e datas' : 'Datas'}</span></h3><ul className="kp-dates">{rest.map((i) => <li key={i.id}><button type="button" onClick={() => open(i)}><Pixel name={i.type} /><span><b>{i.own ? i.title : [K.actOf(i) !== name && K.actOf(i), K.eventOf(i)].filter(Boolean).join(' · ')}</b><small>{[shortWhen(i), i.city].filter(Boolean).join(' · ')}</small></span></button></li>)}</ul></section>}
        {!all.length && <section className="card"><Empty icon="musica">Nenhuma data por agora. Entra aqui quando houver alguma.</Empty></section>}
        <section className="card"><h3><Icon name="foto" /><span>Sua coleção</span>{pieces.length > 0 && <small>{pieces.length} {pieces.length === 1 ? 'item' : 'itens'}</small>}</h3>{pieces.length > 0 ? <ul className="kc-grid">{pieces.slice(0, 8).map((p) => <li key={p.id}><button type="button" className={`kc-item ${p.type} ${p.have ? '' : 'want'}`} onClick={() => piece(p.id)}>{photoOk(p.image) ? <img src={p.image} alt="" /> : <span><Icon name="musica" /></span>}<b>{p.title}</b></button></li>)}</ul> : <p className="fine">Álbuns e photocards de {K.nameOf(name)} aparecem aqui.</p>}<Button kind="text" className="start" onClick={collection}>Abrir a coleção</Button></section>
      </div>
      <details className="kp-photo"><summary>Foto de {K.nameOf(name)}</summary><PhotoPicker key={name} slot={`k-${name}`} label={K.nameOf(name)} /></details>
    </div></div>;
}
export function Kpop({ topic }: { topic?: string }) {
  const db = useDb();
  const store = useStore();
  const s = useSettings();
  const [params, setParams] = useSearchParams();
  const { kpop } = s;
  const { today } = useNow();
  const [view, setView] = useState<View>(() => (params.has('peca') ? 'mine' : params.has('ver') ? 'home' : lastView()));
  const [type, setType] = useState<K.KpopType>();
  const [side, setSide] = useState<'utts' | 'groups'>();
  const [paste, setPaste] = useState(false);
  const [first, setFirst] = useState(monthStart(today < '2027-01-01' ? '2027-01-01' : today));
  const [seen, setSeen] = useState<string | undefined>(params.get('ver') ?? undefined);
  const off = kpop?.off ?? [], linked = useUs(), pair = !topic && linked.state === 'on', shownView: View = topic && view !== 'month' ? 'mural' : !topic && (view === 'mural' || (view === 'both' && !pair)) ? 'home' : view;
  const { groups, utts } = K.following(s), asked = params.get('quem'), name = !topic && asked && [...groups, ...utts].includes(asked) ? asked : undefined;
  const pick = (v: View) => { setView(v); try { localStorage.setItem(KEY, v); } catch { /* sem armazenamento */ } };
  const go = (a?: string) => { pick('home'); setParams(a ? { quem: a } : {}); };
  const items = topic ? K.topicItems(db, topic) : K.kpopItems(db), artists = topic ? [] : K.artistsOf(s), waiting = topic ? [] : K.withoutDates(s);
  const list = items.filter((i) => (!type || i.type === type) && (!side || (side === 'utts' ? i.who.some((w) => utts.includes(w)) : i.who.some((w) => groups.includes(w)) && !utts.includes(i.who[0]))));
  const open = (i: K.Item) => setSeen(i.id);
  const shown = seen ? items.find((i) => i.id === seen) : undefined;
  return (
    <>
      <header className="kp-headline"><h1>{topic ?? 'K-pop'}</h1>
        <div className="kp-tabs" role="group" aria-label="Ver como">{VIEWS.filter(([v]) => (v === 'both' ? pair : v === 'mural' ? !!topic : !topic || v === 'month')).map(([v, n]) => <button type="button" key={v} aria-pressed={name ? v === 'home' : v === shownView} onClick={() => { pick(v); setParams({}); }}>{n}</button>)}</div>
        <Button kind="text" aria-expanded={paste} onClick={() => setPaste(!paste)}>+ Colar um aviso</Button></header>
      {paste && <Paste topic={topic} done={() => setPaste(false)} />}
      {!topic && !name && shownView !== 'mine' && shownView !== 'home' && <div className="kp-filters">{shownView !== 'both' && groups.length > 0 && utts.length > 0 && <Pick label="De quem" value={side ?? 'all'} options={[['all', 'Tudo'], ['utts', 'Utts'], ['groups', 'Grupos']]} onPick={(v) => setSide(v === 'utts' || v === 'groups' ? v : undefined)} />}<div className="pick kp-types" role="group" aria-label="Tipo">{K.KPOP_TYPES.map(([t, n]) => <button type="button" key={t} aria-pressed={type === t} onClick={() => setType(type === t ? undefined : t)}><Pixel name={t} />{n}</button>)}</div></div>}
      {name ? <Folder name={name} list={items} groups={groups} utts={utts} go={go} open={open} piece={(id) => { pick('mine'); setParams({ peca: id }); }} collection={() => { pick('mine'); setParams({}); }} /> : shownView === 'home' ? <Home list={items} groups={groups} utts={utts} go={go} open={open} /> : shownView === 'mine' ? <Colecao first={params.get('peca') ?? undefined} /> : shownView === 'both' ? <Both list={list} open={open} /> : shownView === 'mural' ? <Mural key={`${type}${side}`} list={list} open={open} /> : <section><Months first={first} set={setFirst} /><Month list={list} first={first} open={open} /></section>}
      {!topic && K.ownList(s) ? <details open={!artists.length}><summary>Meus grupos e utts</summary><KpopFields /></details> : !topic && <details><summary>Escolher quem aparece</summary><div className="stack">{([['Utts', artists.filter((a) => K.groupOf(a))], ['Grupos', artists.filter((a) => !K.groupOf(a))]] as const).map(([n, names]) => <div key={n}><h3>{n}</h3><div className="pick" role="group" aria-label={n}>{names.map((a) => <button type="button" key={a} aria-pressed={!off.includes(a)} onClick={() => store.run((d, c) => saveSettings(d, c, { kpop: { ...kpop, off: off.includes(a) ? off.filter((x) => x !== a) : [...off, a] } }))}>{a}</button>)}</div></div>)}</div></details>}
      {shownView !== 'mine' && waiting.length > 0 && <p className="fine">Ainda sem datas: {waiting.map(K.nameOf).join(', ')}. Entram aqui quando houver alguma.</p>}
      {!topic && shownView !== 'mine' && items.some((i) => !i.own) && <p className="fine">Datas pesquisadas em {shortDay(K.CHECKED)}. Os horários já estão no seu fuso; sem horário, vale o dia no local do evento. Podem mudar, então confira na fonte.</p>}
      {shown && <Details item={shown} onClose={() => setSeen(undefined)} />}
    </>
  );
}
/** Dois campos livres, sem lista pronta. Uma vírgula separa os nomes. */
export function KpopFields() {
  const store = useStore();
  const { kpop } = useSettings();
  const save = (f: { groups?: string; utts?: string }) => store.run((d, c) => saveSettings(d, c, { kpop: { ...settingsOf(d).kpop, ...f } }));
  return <div className="stack">
    <Field label="Grupos" hint="Separe por vírgula">{(x) => <AutoText id={x} placeholder="Escreva os grupos" value={kpop?.groups ?? ''} onSave={(groups) => save({ groups })} />}</Field>
    <Field label="Utts" hint="Separe por vírgula">{(x) => <AutoText id={x} placeholder="Escreva os seus utts" value={kpop?.utts ?? ''} onSave={(utts) => save({ utts })} />}</Field>
  </div>;
}
/** Colar um aviso como ele veio. O app acha a data e converte o horário. */
function Paste({ done, topic }: { done: () => void; topic?: string }) {
  const store = useStore();
  const { today } = useNow();
  const [text, set] = useState('');
  const [korea, setKorea] = useState(false);
  const [day, setDay] = useState('');
  const n = K.readNotice(text, today, korea);
  const date = n.date ?? (day || undefined);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !date) return;
    store.run((_, c) => K.addNotice(c, { ...n, date, title: topic && n.title === 'Compromisso de K-pop' ? topic : n.title }, text, topic), `Está no calendário de ${topic ?? 'K-pop'}`);
    done();
  };
  return (
    <form className="stack tight" onSubmit={add}>
      <div className="quick solo"><span aria-hidden="true">+</span><input autoFocus aria-label="Colar um aviso" placeholder="Cole ou escreva o aviso" enterKeyHint="done" value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <Button kind="main" type="submit" disabled={!date}>Pôr</Button>}</div>
      {text.trim() && <div className="note stack tight">
        <p aria-live="polite"><b>{n.title}</b>{date && <>, {relativeDay(date, today)}{n.endDate ? ` até ${relativeDay(n.endDate, today)}` : ''}{n.time ? ` às ${niceTime(n.time)}` : ''}</>}{n.there && ` (${niceTime(n.there)} na Coreia)`}</p>
        {!n.date && <Field label="Que dia?">{(id) => <DateInput id={id} value={day} onPick={setDay} />}</Field>}
        {n.date && n.time && (korea || !n.there) && <Toggle label="Esse horário é da Coreia" on={korea} onChange={setKorea} />}
      </div>}
    </form>
  );
}
