import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { pickCover } from '../core/capas';
import { coverTone, mixed, SEARCH, sure, type Hit } from '../core/covers';
import { addMonths, lastDayOfMonth, monthStart, weekday, type Day } from '../core/dates';
import { coverYears, yearCovers } from '../core/extras';
import { goalProgress, newGoal } from '../core/goals';
import * as L from '../core/library';
import { all, type Goal, type Media, type MediaStatus } from '../core/model';
import { photoOk } from '../core/photo';
import { useDb, useNow, useSettings, useStore, type Store } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card, Field, Icon, Pick, Ring, Sheet } from '../ui/kit';
import { MyDoll } from '../ui/doll';
import { iconOf, shelfList } from './Biblioteca';
import { fetchCover, findSongs } from './Mandar';

/* ---------- capas ---------- */
const square = (m: Media) => SEARCH[m.shelf] === 'music';
/** A capa de verdade ou uma desenhada com o nome, na cor de cada coisa. */
export const Jacket = ({ m }: { m: Media }) => photoOk(m.image)
  ? <img className={`jacket ${square(m) ? 'square' : ''}`} src={m.image} alt="" decoding="async" />
  : <span className={`jacket drawn ${square(m) ? 'square' : ''} m${coverTone(m.title)}`} aria-hidden="true"><Icon name={iconOf(m.shelf)} scale={1.8} /><b>{m.title}</b>{(m.creator || m.fandom) && <small>{m.creator || m.fandom}</small>}</span>;
export const Stars = ({ n }: { n: number }) => <span className="stars"><span className="sr">nota {n} de 5</span><span aria-hidden="true">{'★'.repeat(n)}<i>{'★'.repeat(5 - n)}</i></span></span>;

/* ---------- procurar capas ---------- */
async function look(shelf: string, q: string): Promise<Hit[]> {
  const of = SEARCH[shelf];
  if (!of) return [];
  if (of === 'music') return (await findSongs(q)).sort((a, b) => Number(b.type === 'album') - Number(a.type === 'album')).flatMap((s) => (s.image ? [{ title: s.title, by: s.artist, image: s.image }] : []));
  const r = await fetch(`/api/capas?${new URLSearchParams({ q, de: of })}`, { signal: AbortSignal.timeout(20_000) });
  if (!r.ok || !/json/.test(r.headers.get('content-type') ?? '')) throw new Error('busca');
  return ((await r.json()) as { list: Hit[] }).list;
}
/** Guarda a capa na ficha, e o autor se ainda não havia. */
async function wear(store: Store, id: string, h: Hit): Promise<boolean> {
  const image = await fetchCover(h.image, 480).catch(() => undefined), m = store.db.get(id);
  if (!photoOk(image) || m?.kind !== 'media' || m.deletedAt) return false;
  store.run((d) => [{ ...m, image, creator: m.creator ?? h.by }, ...L.twin(d, m, { image })]);
  return true;
}
/** Procura sozinho, e só fica com a capa quando o nome é o mesmo. */
async function dress(store: Store, m: Media): Promise<boolean> {
  const song = SEARCH[m.shelf] === 'music' && m.creator;
  const list = await look(m.shelf, song ? `${m.title} ${m.creator}` : m.title);
  const url = song ? pickCover({ kind: 'album', title: m.title, artist: m.creator! }, list.map((h) => ({ type: 'album', title: h.title, artist: h.by ?? '', image: h.image }))) : undefined;
  const got = url ? list.find((h) => h.image === url) : sure(m, list);
  return got ? wear(store, m.id, got) : false;
}
const TRIED = 'capas-tentadas';
const readTried = (): string[] => { try { const v = JSON.parse(localStorage.getItem(TRIED) ?? '[]') as unknown; return Array.isArray(v) ? v as string[] : []; } catch { return []; } };
/** Só aparece quando há capa faltando que ainda não foi procurada. */
export function FindCovers({ list }: { list: Media[] }) {
  const store = useStore();
  const [tried, setTried] = useState(readTried);
  const [at, setAt] = useState<number>();
  const left = list.filter((m) => !m.image && SEARCH[m.shelf] && !tried.includes(m.id));
  const go = async () => {
    const todo = left.slice(0, 40), seen: string[] = [];
    let found = 0, failed = 0;
    for (const [i, m] of todo.entries()) {
      setAt(i + 1);
      try { if (await dress(store, m)) found++; seen.push(m.id); } catch { if (++failed > 2) break; }
    }
    const next = [...tried, ...seen].slice(-2000);
    try { localStorage.setItem(TRIED, JSON.stringify(next)); } catch { /* sem armazenamento */ }
    setTried(next); setAt(undefined);
    store.say(found ? `${found === 1 ? '1 capa encontrada' : `${found} capas encontradas`}` : failed ? 'A busca de capas não respondeu agora' : 'Não achei capa com esses nomes');
  };
  if (at !== undefined) return <p className="fine lib-find" role="status">Procurando capas, {at} de {Math.min(40, Math.max(left.length, at))}</p>;
  return left.length && store.online ? <p className="fine lib-find">{left.length === 1 ? '1 coisa sem capa.' : `${left.length} coisas sem capa.`} <Button kind="text" onClick={() => void go()}>achar as capas</Button></p> : null;
}
/** Resultados da busca conforme se escreve. */
function useHits(shelf: string, q: string) {
  const [hits, setHits] = useState<Hit[]>();
  const [state, setState] = useState<'idle' | 'busy' | 'fail'>('idle');
  const turn = useRef(0);
  useEffect(() => {
    const text = q.trim(), mine = ++turn.current;
    setHits(undefined);
    if (text.length < 2 || !SEARCH[shelf]) { setState('idle'); return; }
    setState('busy');
    const t = window.setTimeout(() => void look(shelf, text).then((l) => { if (turn.current === mine) { setHits(l); setState('idle'); } }, () => { if (turn.current === mine) setState('fail'); }), 600);
    return () => window.clearTimeout(t);
  }, [shelf, q]);
  return { hits, state };
}
const Hits = ({ hits, state, onPick }: ReturnType<typeof useHits> & { onPick: (h: Hit) => void }) => <>
  <div aria-live="polite">{state === 'busy' && <p className="fine">Procurando capas</p>}{state === 'fail' && <p className="fine">A busca de capas não respondeu agora.</p>}{hits && !hits.length && state === 'idle' && <p className="fine">Nenhuma capa com esse nome.</p>}</div>
  {hits && hits.length > 0 && <div className="lib-hits">{hits.map((h) => <button type="button" key={h.image} className="lib-item" onClick={() => onPick(h)}><img className="jacket" src={h.thumb ?? h.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.closest('button')!.hidden = true; }} /><b>{h.title}</b>{h.by && <small>{h.by}</small>}</button>)}</div>}
</>;
export function CoverPicker({ m, onClose }: { m: Media; onClose: () => void }) {
  const store = useStore();
  const [q, set] = useState(m.title);
  const [busy, setBusy] = useState(false);
  const found = useHits(m.shelf, q);
  const take = async (h: Hit) => { setBusy(true); const ok = await wear(store, m.id, h); setBusy(false); store.say(ok ? 'Capa guardada' : 'Não consegui guardar essa capa. Tente outra.'); if (ok) onClose(); };
  return <Sheet title="Escolher a capa" onClose={onClose}><div className="stack">
    <input type="search" aria-label="Nome para procurar" value={q} onChange={(e) => set(e.target.value)} />
    {busy ? <p className="fine" role="status">Guardando a capa</p> : <Hits {...found} onPick={(h) => void take(h)} />}
  </div></Sheet>;
}
/** Pôr algo novo: escreve o nome, toca na capa e pronto. Sem capa também vale. */
export function AddMedia({ start, onClose, onDone }: { start: string; onClose: () => void; onDone: (shelf: string) => void }) {
  const store = useStore();
  const s = useSettings();
  const [shelf, setShelf] = useState(start);
  const [text, set] = useState('');
  const [status, setStatus] = useState<MediaStatus>('want');
  const found = useHits(shelf, text);
  const words = L.shelfOf(shelf).status;
  const add = (title: string, h?: Hit) => {
    if (!title.trim()) return;
    const [m] = store.run((_, c) => [{ ...L.newMedia(c, shelf, title, { status, creator: h?.by }), ...(status === 'doing' ? { startedOn: c.today } : {}) }], `Guardado em ${L.shelfOf(shelf).name}`);
    if (m?.kind === 'media') void (h ? wear(store, m.id, h) : store.online ? dress(store, m) : Promise.resolve(false)).catch(() => false);
    onDone(shelf);
  };
  return <Sheet title="Pôr na biblioteca" onClose={onClose}><form className="stack" onSubmit={(e: FormEvent) => { e.preventDefault(); add(text); }}>
    <div className="inline"><input autoFocus className="big" aria-label="Nome" placeholder="Nome" enterKeyHint="done" value={text} onChange={(e) => set(e.target.value)} /><Button kind="main" type="submit" disabled={!text.trim()}>Pôr</Button></div>
    <Field label="Onde fica">{(x) => <select id={x} value={shelf} onChange={(e) => setShelf(e.target.value)}>{shelfList(s.shelves).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>}</Field>
    <Pick label="Situação" value={status} options={(['want', 'doing', 'done'] as const).map((k) => [k, words[k]] as const)} onPick={(v) => setStatus(v ?? 'want')} />
    {found.hits && found.hits.length > 0 && <p className="fine">Toque na capa certa para guardar com ela.</p>}
    <Hits {...found} onPick={(h) => add(h.title, h)} />
  </form></Sheet>;
}

/* ---------- estante ---------- */
/** Quem está em uso ou é favorito fica de frente; os outros se revezam entre capa e lombada, como numa estante de verdade. */
const facing = (m: Media, i: number) => L.active(m) || !!m.favorite || i % 3 === 0;
export function Shelves({ list, extra }: { list: Media[]; extra: string[] }) {
  const ui = useUi();
  const known = shelfList(extra), ids = [...known.map(([id]) => id), ...new Set(list.map((m) => m.shelf).filter((s) => !known.some(([id]) => id === s)))];
  const order = (a: Media, b: Media) => Number(L.active(b)) - Number(L.active(a)) || Number(!!b.favorite) - Number(!!a.favorite) || a.createdAt.localeCompare(b.createdAt);
  const groups = ids.map((id) => ({ id, name: L.shelfOf(id).name, items: list.filter((m) => m.shelf === id).sort(order) })).filter((g) => g.items.length);
  return <div className="lib-case">{groups.map((g, n) => <section key={g.id} style={{ '--need': `${4 + g.items.reduce((w, m, i) => w + (facing(m, i) ? 8 : 2.6), 0) + (n ? 0 : 6)}rem` } as CSSProperties}><h2><span>{g.name}</span> <small>{g.items.length}</small></h2>
    <ul className="plank">{g.items.map((m, i) => <li key={m.id}>{facing(m, i)
      ? <button type="button" aria-label={m.title} title={m.title} onClick={() => ui.media(m.id)}><Jacket m={m} /></button>
      : <button type="button" className={`spine m${coverTone(m.title)}`} style={{ '--tall': `${(88 + (mixed(`${m.title}.`) % 5) * 3) * (square(m) ? 0.7 : 1)}%` } as CSSProperties} title={m.title} onClick={() => ui.media(m.id)}><span>{m.title}</span></button>}</li>)}
      {n === 0 && <li className="lib-doll"><MyDoll /></li>}</ul></section>)}</div>;
}

/* ---------- números ---------- */
const READ = ['book', 'fic', 'game', 'show', 'pages', 'chapters', 'sessions'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export function Numbers({ list, shelf }: { list: Media[]; shelf: string }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const go = useNavigate();
  const { today } = useNow();
  const ids = new Set(list.map((m) => m.id));
  const years = [...new Set([today.slice(0, 4), ...coverYears(db)])].sort().reverse();
  const [year, setYear] = useState(years[0]);
  const ended = yearCovers(db, year).filter((m) => ids.has(m.id));
  const kinds = [...new Set(ended.map((m) => m.shelf))].map((s) => [L.shelfOf(s).name, ended.filter((m) => m.shelf === s).length] as const);
  const goals = all(db, 'goal').filter((g) => g.status === 'open' && g.type === 'number' && READ.includes(g.source ?? '') && (!shelf || g.source === shelf || ((shelf === 'book' || shelf === 'fic') && ['pages', 'chapters', 'sessions'].includes(g.source!))));
  const loved = list.filter((m) => (m.rating ?? 0) >= 4 || m.favorite).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || Number(!!b.favorite) - Number(!!a.favorite)).slice(0, 8);
  const create = () => { const [g] = store.run((_, c) => [{ ...newGoal(c, `Ler mais em ${today.slice(0, 4)}`), type: 'number', source: 'book', target: 12 }], 'Meta criada. O número é só uma sugestão'); if (g) go(`/metas/${g.id}`); };
  return <div className="lib-numbers"><div>
    <Card title={`Meu ${year}`} icon="biblioteca" action={years.length > 1 ? <Pick label="Ano" value={year} options={years.slice(0, 4).map((y) => [y, y] as const)} onPick={(y) => y && setYear(y)} /> : undefined}>
      {ended.length ? <><p className="lib-big"><b>{ended.length}</b> {ended.length === 1 ? 'coisa terminada' : 'coisas terminadas'}</p>{kinds.length > 1 && <p className="fine">{kinds.map(([n, c]) => `${n} ${c}`).join(' · ')}</p>}
        <div className="lib-wall">{ended.map((m) => <button type="button" key={m.id} aria-label={m.title} title={m.title} onClick={() => ui.media(m.id)}><Jacket m={m} /></button>)}</div></> : <p className="fine">Quando você terminar alguma coisa, a capa aparece aqui.</p>}
    </Card>
    {goals.map((g) => <GoalCard key={g.id} g={g} today={today} />)}
    {!goals.length && (!shelf || shelf === 'book') && <Card title="Meta de leitura" icon="meta"><p className="fine">Só se você quiser. Dá para mudar ou apagar quando for.</p><div className="actions"><Button onClick={create}>criar uma meta</Button></div></Card>}
    {loved.length > 0 && <Card title="Os que eu mais amei" icon="favorito"><div className="lib-loved">{loved.map((m) => <button type="button" key={m.id} className="lib-item" onClick={() => ui.media(m.id)}><Jacket m={m} /><b>{m.title}</b>{m.rating && <Stars n={m.rating} />}</button>)}</div></Card>}
    </div><div><Month list={list} today={today} /></div>
  </div>;
}
function GoalCard({ g, today }: { g: Goal; today: Day }) {
  const db = useDb();
  const go = useNavigate();
  const p = goalProgress(db, g, today);
  if (!p?.total) return null;
  const now = Math.min(p.now, p.total);
  return <Card title={g.name} icon="meta" action={<Button kind="text" onClick={() => go(`/metas/${g.id}`)}>mudar</Button>}><div className="lib-goal"><Ring left={now / p.total}><b>{p.now}</b></Ring><div><b>{p.now} de {p.total} {p.unit}</b>
    {p.total <= 100 && <div className="lib-dots" aria-hidden="true">{Array.from({ length: p.total }, (_, i) => <i key={i} className={i < now ? 'on' : ''} />)}</div>}</div></div></Card>;
}
/** O mês com a capa do que foi lido, visto ou jogado em cada dia. Dia vazio é só um dia. */
function Month({ list, today }: { list: Media[]; today: Day }) {
  const db = useDb();
  const ui = useUi();
  const [from, set] = useState(monthStart(today));
  const by = new Map(list.map((m) => [m.id, m]));
  const days = new Map<Day, Media>();
  for (const l of [...all(db, 'mediaLog')].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) { const m = by.get(l.mediaId); if (m && l.amount > 0) days.set(l.date, m); }
  for (const m of list) for (const d of m.finishes) days.set(d, m);
  const month = from.slice(0, 7), count = [...days.keys()].filter((d) => d.startsWith(month)).length;
  return <Card title={`${MONTHS[Number(from.slice(5, 7)) - 1]} de ${from.slice(0, 4)}`} icon="agenda" action={<span className="day-nav"><button type="button" className="icon-btn" aria-label="Mês anterior" onClick={() => set(addMonths(from, -1))}><Icon name="antes" /></button><button type="button" className="icon-btn" aria-label="Próximo mês" disabled={month >= today.slice(0, 7)} onClick={() => set(addMonths(from, 1))}><Icon name="depois" /></button></span>}>
    <div className="lib-month">{['d', 's', 't', 'q', 'q', 's', 's'].map((d, i) => <small key={i} aria-hidden="true">{d}</small>)}
      {Array.from({ length: weekday(from) }, (_, i) => <span key={`v${i}`} />)}
      {Array.from({ length: lastDayOfMonth(Number(from.slice(0, 4)), Number(from.slice(5, 7))) }, (_, i) => { const d = `${month}-${String(i + 1).padStart(2, '0')}`, m = days.get(d); return m ? <button type="button" key={d} aria-label={`Dia ${i + 1}: ${m.title}`} title={m.title} className={d === today ? 'now' : ''} onClick={() => ui.media(m.id)}><Jacket m={m} /><i>{i + 1}</i></button> : <span key={d} className={`day ${d === today ? 'now' : ''}`}>{i + 1}</span>; })}</div>
    {count > 0 && <p className="fine">{count === 1 ? '1 dia' : `${count} dias`} com alguma coisa daqui.</p>}
  </Card>;
}
