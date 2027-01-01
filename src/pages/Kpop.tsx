import { useState, type CSSProperties, type FormEvent } from 'react';
import { saveSettings } from '../core/actions';
import { addDays, addMonths, daysBetween, longDay, MONTHS, monthStart, niceTime, range, relativeDay, shortDay, weekday, weekStart, WEEKDAYS, type Day } from '../core/dates';
import { useSearchParams } from 'react-router-dom';
import { Colecao } from './Colecao';
import * as K from '../core/kpop';
import { settingsOf } from '../core/model';
import { eventCard, instant } from '../core/us';
import { Mandar } from './Mandar';
import { VerJunto } from './UsJuntos';
import { useUs } from '../app/us';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { AutoText, Button, DateInput, Empty, Field, Sheet, Toggle } from '../ui/kit';
import { PhotoPicker, usePhoto } from '../ui/photos';
import { Pixel } from '../ui/pixel';

type View = 'mural' | 'month' | 'artist' | 'both' | 'mine';
const VIEWS: [View, string][] = [['mural', 'Mural'], ['month', 'Mês'], ['artist', 'Por artista'], ['both', 'Em comum'], ['mine', 'Coleção']];
const KEY = 'juki2027:kpop';
const lastView = (): View => { try { const v = localStorage.getItem(KEY); return VIEWS.some(([x]) => x === v) ? (v as View) : 'mural'; } catch { return 'mural'; } };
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
function Details({ item: i, onClose }: { item: K.Item; onClose: () => void }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const { today } = useNow();
  const later = K.isLater(db, i), past = !i.month && (i.end ?? i.day) < today;
  return (
    <Sheet title={typeName(i.type)} onClose={onClose}>
      <div className="stack">
        <div className="kp-top"><Pixel name={i.type} /><div><h3>{i.title}</h3><p className="fine">{[whenOf(i, today), i.place].filter(Boolean).join(' · ')}</p></div></div>
        {i.who.length > 0 && <p className="kp-who">{i.who.map((w) => <span key={w}><Face name={w} />{K.nameOf(w)}</span>)}</p>}
        {!i.own && !i.month && !past && <Toggle label="Me lembrar" hint="Entra no resumo da manhã e nos avisos com horário, se eles estiverem ligados" on={!!i.event} onChange={() => store.run((d, c) => K.toggleFollow(d, c, i), i.event ? 'Lembrete tirado' : 'Vou lembrar você')} />}
        {!i.own && i.type !== 'bday' && <Toggle label="Ver depois" hint="Guarda na biblioteca, sem prazo" on={later} onChange={() => store.run((d, c) => K.toggleLater(d, c, i), later ? 'Tirado da biblioteca' : 'Guardado na biblioteca')} />}
        <div className="actions">{i.src && <a className="btn plain" href={i.src} target="_blank" rel="noopener noreferrer">{i.own ? 'Abrir o link' : 'Ver a fonte'}</a>}{!i.own && <Mandar card={() => eventCard({ title: i.title, date: i.day, endDate: i.end, time: i.time }, [whenOf(i, today), i.place].filter(Boolean).join(' · '), false, i.src, true)} />}{!past && !i.month && i.time && <VerJunto draft={{ title: i.title, start: instant(i.day, i.time), link: i.src }} />}{i.own && <Button onClick={() => { onClose(); ui.event(i.event!.id); }}>Mudar ou apagar</Button>}</div>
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
function Mural({ list, open }: { list: K.Item[]; open: (i: K.Item) => void }) {
  const { today } = useNow();
  const [many, setMany] = useState(14);
  const next = K.upcoming(list, today), week = addDays(today, 6);
  const soon = next.filter((i) => i.day <= week), rest = next.filter((i) => i.day > week), month = K.thisMonth(list, today), past = K.justPassed(list, today);
  const wall = (title: string, items: K.Item[]) => items.length > 0 && <section><h2>{title}</h2><ul className="posters">{items.map((i) => <Poster key={i.id} item={i} open={() => open(i)} />)}</ul></section>;
  return <>
    {wall('Próximos dias', soon)}
    {wall('Nas bancas', month)}
    {wall('Mais para a frente', rest.slice(0, many))}
    {rest.length > many && <Button kind="text" className="start" onClick={() => setMany(many + 14)}>ver mais</Button>}
    {!next.length && !month.length && <Empty icon="musica">Nenhuma data por aqui. Se vir um aviso, é só colar.</Empty>}
    {past.length > 0 && <details><summary>Passou há pouco</summary><ul className="rows">{past.map((i) => <KpopRow key={i.id} item={i} />)}</ul></details>}
  </>;
}
/** O que os dois acompanham, com o convite para ver junto em cada data. */
function Both({ list, open }: { list: K.Item[]; open: (i: K.Item) => void }) {
  const { other, name } = useUs();
  const { today } = useNow();
  const [many, setMany] = useState(15);
  const names = K.namesIn([other?.groups, other?.utts].filter(Boolean).join(',')), next = K.upcoming(K.shared(list, names), today);
  if (!names.length) return <Empty icon="musica">A lista de {name} ainda não chegou aqui. Ela vem quando {name} abrir o app.</Empty>;
  if (!next.length) return <Empty icon="musica">Nenhuma data em comum por enquanto.</Empty>;
  return <section><p className="fine">Artistas que você e {name} acompanham.</p><ul className="rows kp-both">{next.slice(0, many).map((i) => <li key={i.id} className="row kp-row"><Pixel name={i.type} /><button type="button" className="row-main" onClick={() => open(i)}><b>{K.labelOf(i)}</b><small>{whenOf(i, today)}</small></button>{i.type !== 'bday' && <VerJunto draft={{ title: K.labelOf(i), day: i.day >= today ? i.day : today, ...(i.time && !i.end ? { start: instant(i.day, i.time) } : {}), link: i.src }} />}</li>)}</ul>{next.length > many && <Button kind="text" className="start" onClick={() => setMany(many + 15)}>ver mais</Button>}</section>;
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
function ByArtist({ list, first, open }: { list: K.Item[]; first: Day; open: (i: K.Item) => void }) {
  const { today } = useNow();
  const last = addDays(addMonths(first, 1), -1), total = daysBetween(first, last) + 1;
  const rows = new Map<string, K.Item[]>();
  for (const i of list) if (!i.month && i.day <= last && (i.end ?? i.day) >= first) for (const w of i.type === 'event' && i.who.length ? i.who : [i.who[0] ?? 'Outros']) rows.set(w, [...(rows.get(w) ?? []), i]);
  if (!rows.size) return <Empty icon="musica">Nenhuma data neste mês.</Empty>;
  const room = (i: K.Item) => Math.ceil((Math.max(K.eventOf(i).length, i.city?.length ?? 0) * 6.6 + 34) / 28);
  // No celular, abre já na semana de hoje.
  const start = (el: HTMLDivElement | null) => { if (el && today >= first && today <= last && !el.dataset.set) { el.dataset.set = 'on'; el.scrollLeft = (el.scrollWidth - 120) * Math.max(0, daysBetween(first, today) - 1) / total; } };
  return (
    <div className="kp-lines" key={first} ref={start} tabIndex={0} role="group" aria-label="Datas por artista"><div style={{ '--days': total } as CSSProperties}>
      <div className="kp-line kp-axis" aria-hidden="true"><span />{[1, 8, 15, 22, 29].filter((n) => n <= total).map((n) => <small key={n} style={{ gridColumn: `${n + 1} / span 3` }}>{n}</small>)}</div>
      {[...rows].sort(([, a], [, b]) => a[0].day.localeCompare(b[0].day)).map(([name, items]) => { const list = K.bars(items, first, last, room); return <div className="kp-line" key={name}>
        <span className="kp-name"><Face name={name} /><b>{K.nameOf(name)}</b></span>
        {today >= first && today <= last && <i className="kp-now" aria-hidden="true" style={{ gridColumn: daysBetween(first, today) + 2, gridRow: `1 / span ${Math.max(...list.map((b) => b.lane)) + 1}` }} />}
        {list.map((b) => <button type="button" key={b.item.id} className={`kp-bar ${toneOf({ ...b.item, who: [name] })}`} style={{ gridColumn: `${b.from + 2} / span ${b.size}`, gridRow: b.lane + 1, justifySelf: b.from + room(b.item) > total ? 'end' : undefined }} title={b.item.title} aria-label={`${b.item.title}, ${shortDay(b.item.day)}`} onClick={() => open(b.item)}><Pixel name={b.item.type} /><span>{K.eventOf(b.item)}{b.item.city && <small>{b.item.city}</small>}</span></button>)}
      </div>; })}
    </div></div>
  );
}
export function Kpop({ topic }: { topic?: string }) {
  const db = useDb();
  const store = useStore();
  const s = useSettings();
  const [params] = useSearchParams();
  const { kpop } = s;
  const { today } = useNow();
  const [view, setView] = useState<View>(() => (params.has('peca') ? 'mine' : params.has('ver') ? 'mural' : lastView()));
  const [type, setType] = useState<K.KpopType>();
  const [who, setWho] = useState('');
  const [paste, setPaste] = useState(false);
  const [first, setFirst] = useState(monthStart(today < '2027-01-01' ? '2027-01-01' : today));
  const [seen, setSeen] = useState<string | undefined>(params.get('ver') ?? undefined);
  const off = kpop?.off ?? [], linked = useUs(), pair = !topic && linked.state === 'on', shownView = (topic && (view === 'artist' || view === 'mine')) || (view === 'both' && !pair) ? 'mural' : view;
  const items = topic ? K.topicItems(db, topic) : K.kpopItems(db), artists = topic ? [] : K.artistsOf(s), waiting = topic ? [] : K.withoutDates(s);
  const list = items.filter((i) => (!type || i.type === type) && (!who || i.who.includes(who)));
  const open = (i: K.Item) => setSeen(i.id);
  const shown = seen ? items.find((i) => i.id === seen) : undefined;
  // Primeiro quem tem data mais perto; quem ainda não tem nenhuma fica no fim.
  const near = new Map<string, Day>();
  for (const i of K.upcoming(items, today)) for (const w of i.who) if (!near.has(w)) near.set(w, i.day);
  const faces = artists.filter((a) => !off.includes(a)).sort((a, b) => (near.get(a) ?? '9').localeCompare(near.get(b) ?? '9'));
  return (
    <>
      <header className="kp-headline"><h1>{topic ?? 'K-pop'}</h1>
        <div className="kp-tabs" role="group" aria-label="Ver como">{VIEWS.filter(([v]) => (v === 'both' ? pair : !topic || (v !== 'artist' && v !== 'mine'))).map(([v, n]) => <button type="button" key={v} aria-pressed={v === shownView} onClick={() => { setView(v); try { localStorage.setItem(KEY, v); } catch { /* sem armazenamento */ } }}>{n}</button>)}</div>
        <Button kind="text" aria-expanded={paste} onClick={() => setPaste(!paste)}>+ Colar um aviso</Button></header>
      {paste && <Paste topic={topic} done={() => setPaste(false)} />}
      {shownView !== 'mine' && faces.length > 0 && <div className="faces" role="group" aria-label="Artistas">{faces.map((a) => <button type="button" key={a} aria-pressed={who === a} className={(near.get(a) ?? '9') <= addDays(today, 6) ? 'soon-face' : ''} onClick={() => setWho(who === a ? '' : a)}><Face name={a} /><small>{K.nameOf(a)}</small></button>)}</div>}
      {shownView !== 'mine' && who && <details className="kp-photo"><summary>Foto de {K.nameOf(who)}</summary><PhotoPicker key={who} slot={`k-${who}`} label={K.nameOf(who)} /></details>}
      {!topic && shownView !== 'mine' && <div className="pick kp-types" role="group" aria-label="Tipo">{K.KPOP_TYPES.map(([t, n]) => <button type="button" key={t} aria-pressed={type === t} onClick={() => setType(type === t ? undefined : t)}><Pixel name={t} />{n}</button>)}</div>}
      {shownView === 'mine' ? <Colecao first={params.get('peca') ?? undefined} /> : shownView === 'both' ? <Both list={list} open={open} /> : shownView === 'mural' ? <Mural key={`${type}${who}`} list={list} open={open} /> : <section><Months first={first} set={setFirst} />{shownView === 'month' ? <Month list={list} first={first} open={open} /> : <ByArtist list={list} first={first} open={open} />}</section>}
      {!topic && K.ownList(s) ? <details open={!artists.length}><summary>Meus grupos e utts</summary><KpopFields /></details> : !topic && <details><summary>Escolher artistas</summary><div className="pick" role="group" aria-label="Artistas que aparecem">{artists.map((a) => <button type="button" key={a} aria-pressed={!off.includes(a)} onClick={() => { if (who === a) setWho(''); store.run((d, c) => saveSettings(d, c, { kpop: { ...kpop, off: off.includes(a) ? off.filter((x) => x !== a) : [...off, a] } })); }}>{a}</button>)}</div></details>}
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
