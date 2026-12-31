import { useState, type FormEvent } from 'react';
import { saveSettings } from '../core/actions';
import { niceTime, relativeDay, shortDay, type Day } from '../core/dates';
import * as K from '../core/kpop';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card, DateInput, Empty, Field, Icon, Toggle, type IconName } from '../ui/kit';
import { PageTitle } from './parts';

const ICON: Record<K.KpopType, IconName> = { show: 'favorito', release: 'musica', tv: 'tela', mag: 'livro', event: 'coroa', bday: 'desejo' };
const whenOf = (i: K.Item, today: Day) => [i.end ? `${shortDay(i.day)} a ${shortDay(i.end)}` : relativeDay(i.day, today), !i.end && i.time && niceTime(i.time)].filter(Boolean).join(' às ');

export function KpopRow({ item: i, later, bare }: { item: K.Item; later?: boolean; bare?: boolean }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const { today } = useNow();
  const saved = K.isLater(db, i);
  const facts = [i.month ? 'edição deste mês' : whenOf(i, today), i.place, !i.own && i.type !== 'bday' && !i.who.some((w) => i.title.includes(w.replace(/ \(.*/, ''))) && i.who.join(', ')].filter(Boolean).join(' · ');
  return (
    <li className="row kp">
      <Icon name={ICON[i.type]} />
      {i.event ? <button type="button" className="row-main" onClick={() => ui.event(i.event!.id)}><b>{i.title}</b><small>{facts}</small></button> : <div className="row-main"><b>{i.title}</b><small>{facts}</small></div>}
      {!bare && i.src && <a className="btn text mini" href={i.src} target="_blank" rel="noopener noreferrer" aria-label={`Fonte de ${i.title}`}>{i.own ? 'link' : 'fonte'}</a>}
      {bare || i.own ? null : later
        ? <Button className="mini" aria-pressed={saved} aria-label={`Ver depois: ${i.title}`} onClick={() => store.run((d, c) => K.toggleLater(d, c, i), saved ? 'Tirado da biblioteca' : 'Guardado na biblioteca')}>{saved ? 'guardado' : 'ver depois'}</Button>
        : <Button className="mini" aria-pressed={!!i.event} aria-label={`Acompanhar ${i.title}`} onClick={() => store.run((d, c) => K.toggleFollow(d, c, i), i.event ? 'Saiu da agenda' : 'Está na sua agenda')}>{i.event ? '✓ na agenda' : 'acompanhar'}</Button>}
    </li>
  );
}
export function Kpop() {
  const db = useDb();
  const store = useStore();
  const { kpop } = useSettings();
  const { today } = useNow();
  const [type, setType] = useState<K.KpopType>();
  const [who, setWho] = useState('');
  const [many, setMany] = useState(8);
  const off = kpop?.off ?? [];
  const list = K.kpopItems(db).filter((i) => (!type || i.type === type) && (!who || i.who.includes(who)));
  const next = K.upcoming(list, today), month = K.thisMonth(list, today), past = K.justPassed(list, today);
  const filter = (f: () => void) => { f(); setMany(8); };
  return (
    <>
      <PageTitle icon="musica" title="K-pop" />
      <Paste />
      <div className="kp-filter">
        <select aria-label="Artista" value={who} onChange={(e) => filter(() => setWho(e.target.value))}><option value="">Todos os artistas</option>{K.ARTISTS.filter((a) => !off.includes(a)).map((a) => <option key={a}>{a}</option>)}</select>
        <div className="pick" role="group" aria-label="Tipo">{K.KPOP_TYPES.map(([t, n]) => <button type="button" key={t} aria-pressed={type === t} onClick={() => filter(() => setType(type === t ? undefined : t))}>{n}</button>)}</div>
      </div>
      {next.length ? <Card title="Vem aí"><ul className="rows">{next.slice(0, many).map((i) => <KpopRow key={i.id} item={i} />)}</ul>{next.length > many && <Button kind="text" onClick={() => setMany(many + 15)}>ver mais</Button>}</Card>
        : !month.length && <Empty icon="musica">Nenhuma data por enquanto. Se vir um aviso, cole ali em cima.</Empty>}
      {month.length > 0 && <Card title="Nas revistas"><ul className="rows">{month.map((i) => <KpopRow key={i.id} item={i} later />)}</ul></Card>}
      {past.length > 0 && <details><summary>Passou há pouco</summary><ul className="rows">{past.map((i) => <KpopRow key={i.id} item={i} later />)}</ul></details>}
      <details><summary>Escolher artistas</summary><div className="pick" role="group" aria-label="Artistas que aparecem">{K.ARTISTS.map((a) => <button type="button" key={a} aria-pressed={!off.includes(a)} onClick={() => { if (who === a) setWho(''); store.run((d, c) => saveSettings(d, c, { kpop: { ...kpop, off: off.includes(a) ? off.filter((x) => x !== a) : [...off, a] } })); }}>{a}</button>)}</div></details>
      <p className="fine">Datas pesquisadas em {shortDay(K.CHECKED)}. Os horários já estão no seu fuso; sem horário, vale o dia no local do evento. Podem mudar, então confira na fonte.</p>
    </>
  );
}
/** Colar um aviso como ele veio. O app acha a data e converte o horário. */
function Paste() {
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
    store.run((_, c) => K.addNotice(c, { ...n, date }, text), 'Está na sua agenda');
    set(''); setDay(''); setKorea(false);
  };
  return (
    <form className="stack tight" onSubmit={add}>
      <div className="quick solo"><span aria-hidden="true">+</span><input aria-label="Colar um aviso" placeholder="Viu um aviso? Cole aqui" enterKeyHint="done" value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <Button kind="main" type="submit" disabled={!date}>Pôr</Button>}</div>
      {text.trim() && <div className="note stack tight">
        <p aria-live="polite"><b>{n.title}</b>{date && <>, {relativeDay(date, today)}{n.endDate ? ` até ${relativeDay(n.endDate, today)}` : ''}{n.time ? ` às ${niceTime(n.time)}` : ''}</>}{n.there && ` (${niceTime(n.there)} na Coreia)`}</p>
        {!n.date && <Field label="Que dia?">{(id) => <DateInput id={id} value={day} onPick={setDay} />}</Field>}
        {n.date && n.time && (korea || !n.there) && <Toggle label="Esse horário é da Coreia" on={korea} onChange={setKorea} />}
      </div>}
    </form>
  );
}
