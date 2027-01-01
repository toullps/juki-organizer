import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as A from '../core/actions';
import { toneOf, categoryOf } from '../core/category';
import { parseCapture } from '../core/capture';
import { addDays, addMonths, daysBetween, longDay, MONTHS, monthStart, niceTime, range, relativeDay, weekday, WEEKDAYS, type Day } from '../core/dates';
import { goalProgress } from '../core/goals';
import { deadlinesOn, eventsOn, habitCounts, habitsOn, itemsOn, leaveAt, logOf, nextEvent, projectDeadlinesOn, projectProgress } from '../core/items';
import { kpopItems, upcoming } from '../core/kpop';
import { active, where } from '../core/library';
import { brl, nextDue, overview } from '../core/money';
import { all, type Energy, type Habit, type Mode, type Widget, type WidgetType } from '../core/model';
import { busyNow, overload, suggest, type Suggestion } from '../core/suggest';
import { phraseOf, safeUrl, setWidget as saveWidget } from '../core/widgets';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { AutoText, Button, Check, Icon, Pick, Ring, useNarrow, type IconName } from '../ui/kit';
import { usePhoto } from '../ui/photos';
import { Pixel } from '../ui/pixel';
import { Chooser, Cover } from './Biblioteca';
import { KpopRow } from './Kpop';
import { Water } from './Agua';
import { TaskList } from './parts';
import { WishPic } from './Wishlist';

export interface Now { energy: Energy; minutes?: number; mode: Mode }
interface Props { w: Widget; now: Now; /** Abre as opções deste cartão. */ setup: () => void; /** O calendário mostra o que vem aí só quando não há um cartão para isso. */ alone: boolean }
const Head = ({ title, children }: { title: string; children?: ReactNode }) => <header><h2>{title}</h2>{children}</header>;
const More = ({ to }: { to: string }) => <Link className="btn text more" to={to}>ver tudo</Link>;

function Today({ now }: Props) {
  const db = useDb();
  const { today } = useNow();
  const [every, setEvery] = useState(false);
  const list = itemsOn(db, today);
  const light = list.filter((i) => !i.done && ((i.task.energy ?? 1) === 1 && (i.task.minutes ?? 15) <= 15 || i.task.priority === 1));
  const top = A.topThree(db, today).filter((i) => now.mode !== 'light' || light.some((l) => l.key === i.key));
  const shown = every ? list : top;
  return <>
    <Head title="Hoje">{list.length > 3 && now.mode !== 'light' ? <Button kind="text" onClick={() => setEvery(!every)}>{every ? 'ver só 3' : `ver as ${list.length}`}</Button> : <More to="/tarefas" />}</Head>
    {shown.length ? <TaskList items={shown} star={every} tag /> : list.length > 0 && <p className="fine">Nada leve marcado para hoje. Tudo bem parar por aqui.</p>}
    <QuickAdd today={today} />
    {overload(db, today) > 0 && now.mode === 'complete' && <p className="fine">Hoje parece cheio. Se quiser, <Link to="/tarefas">mude algo de dia</Link>.</p>}
  </>;
}
/** Um desenho pelo nome do cuidado, só para reconhecer de longe. */
const LOOKS: [RegExp, IconName][] = [[/água|agua|hidrat/i, 'agua'], [/dente|fio dental|boca/i, 'dente'], [/skin|rosto|pele|protetor/i, 'pontos'], [/remédio|remedio|vitamina|comprimido/i, 'remedio'], [/treino|academia|exerc|caminh|along/i, 'treino'], [/dormir|sono|cama|deitar/i, 'sono'], [/ler|leitura|livro|capítulo/i, 'livro'], [/estud/i, 'estudos'], [/casa|louça|arrumar/i, 'casa'], [/cabelo|unha|banho/i, 'laco'], [/escrever|diário/i, 'nota'], [/café|chá|comer|almoç/i, 'xicara']];
const lookOf = (name: string): IconName => LOOKS.find(([re]) => re.test(name))?.[1] ?? 'cuidado';
function Care({ w, now }: Props) {
  const db = useDb();
  const ui = useUi();
  const { today } = useNow();
  const care = habitsOn(db, today);
  const shown = now.mode === 'light' ? care.filter((h) => h.minimum || habitCounts(logOf(db, h.id, today))) : care;
  const habit = useHabit(today);
  const phone = useNarrow();
  return <>
    <Head title="Cuidados"><More to="/habitos" /></Head>
    {!care.length ? <p className="fine">Nenhum cuidado para hoje. <Button kind="text" onClick={() => ui.capture({ to: 'habit' })}>Criar um</Button></p>
      : !shown.length ? <p className="fine">Hoje pode ficar para depois.</p>
        : w.h > 1 ? <HabitWeek list={shown.slice(0, 8)} today={today} />
          : phone ? <ul className="rounds">{shown.slice(0, 8).map((h) => { const { on, amount, tap } = habit(h); return <li key={h.id} className={on ? 'on' : ''}>
            {h.target ? <button type="button" className="round" aria-label={`Mais ${h.unit ?? ''} em ${h.name}, ${amount} de ${h.target}`} onClick={tap}><Icon name={lookOf(h.name)} scale={2.6} /></button>
              : <button type="button" className="round" role="checkbox" aria-checked={on} aria-label={`${on ? 'Desmarcar' : 'Marcar'} ${h.name}`} onClick={tap}>{on ? <b aria-hidden="true">✓</b> : <Icon name={lookOf(h.name)} scale={2.6} />}</button>}
            <button type="button" className="round-name" onClick={() => ui.habit(h.id)}>{h.name}{h.target && <small>{amount} de {h.target}</small>}</button></li>; })}</ul>
          : <ul className="cares">{shown.slice(0, 8).map((h) => { const { on, amount, tap } = habit(h); return <li key={h.id} className={on ? 'on' : ''}>
            {h.target ? <button type="button" className="check on" aria-label={`Mais ${h.unit ?? ''} em ${h.name}`} onClick={tap}><span aria-hidden="true">+</span></button> : <Check on={on} label={`${on ? 'Desmarcar' : 'Marcar'} ${h.name}`} onClick={tap} />}
            <button type="button" className="row-main" onClick={() => ui.habit(h.id)}><b>{h.name}</b>{h.target ? <small>{amount} de {h.target} {h.unit}</small> : !on && h.minimum && <small>{h.minimum} já conta</small>}</button></li>; })}</ul>}
  </>;
}
/** Próximo compromisso, conta e prazos, do mais perto para o mais longe. */
function useSoon(): { key: string; title: string; when: string; open: () => void }[] {
  const db = useDb();
  const ui = useUi();
  const go = useNavigate();
  const s = useSettings();
  const { today, time } = useNow();
  const next = nextEvent(db, today, time), leave = next && leaveAt(next.event);
  const bill = s.hidden.includes('dinheiro') ? undefined : nextDue(db, today);
  const dues = all(db, 'task').filter((t) => (t.status === 'open' || t.status === 'doing') && t.deadline && t.deadline >= today && t.date !== today).sort((a, b) => a.deadline!.localeCompare(b.deadline!)).slice(0, 2);
  return [
    ...(next ? [{ key: 'e', title: next.event.title, when: `${relativeDay(next.day, today)}${next.event.time ? ` às ${niceTime(next.event.time)}` : ''}${leave ? `, sair às ${niceTime(leave)}` : ''}`, open: () => ui.event(next.event.id) }] : []),
    ...(bill ? [{ key: 'b', title: bill.title, when: `vence ${relativeDay(bill.date, today)}, ${brl(bill.cents)}`, open: () => go('/dinheiro') }] : []),
    ...dues.map((t) => ({ key: t.id, title: t.title, when: `prazo ${relativeDay(t.deadline!, today)}`, open: () => ui.task(t.id) })),
  ];
}
const Soon = ({ list }: { list: ReturnType<typeof useSoon> }) => <ul className="soons">{list.map((x) => <li key={x.key}><button type="button" className="soon" onClick={x.open}>{x.title}<small>{x.when}</small></button></li>)}</ul>;
function Next() {
  const list = useSoon();
  return <><Head title="Vem aí"><More to="/agenda" /></Head>{list.length ? <Soon list={list} /> : <p className="fine">Nada marcado por enquanto.</p>}</>;
}
function Calendar({ alone }: Props) {
  const db = useDb();
  const { today } = useNow();
  const go = useNavigate();
  const [first, setFirst] = useState(monthStart(today));
  const soon = useSoon();
  const days = range(first, addDays(addMonths(first, 1), -1));
  const name = MONTHS[Number(first.slice(5, 7)) - 1];
  const tones = (d: Day) => [...new Set([...eventsOn(db, d), ...itemsOn(db, d).filter((i) => !i.done).map((i) => i.task)].map((r) => toneOf(db, categoryOf(db, r))).concat(deadlinesOn(db, d).length + projectDeadlinesOn(db, d).length ? [0] : []))].slice(0, 3);
  return <>
    <Head title={`${name[0].toUpperCase()}${name.slice(1)} ${first.slice(0, 4)}`}><span><button type="button" className="icon-btn" aria-label="Mês anterior" onClick={() => setFirst(addMonths(first, -1))}>‹</button><button type="button" className="icon-btn" aria-label="Próximo mês" onClick={() => setFirst(addMonths(first, 1))}>›</button></span></Head>
    <div className="cal">{WEEKDAYS.map((d) => <small key={d} aria-hidden="true">{d[0].toUpperCase()}</small>)}
      {days.map((d, n) => { const t = tones(d); return <button type="button" key={d} style={n ? undefined : { gridColumnStart: weekday(d) + 1 }} className={d === today ? 'now' : ''} aria-label={`${longDay(d)}${t.length ? ', tem coisa marcada' : ''}`} onClick={() => go('/agenda', { state: { day: d } })}>{Number(d.slice(8))}<i aria-hidden="true">{t.map((x) => <i key={x} className={`t${x}`} />)}</i></button>; })}</div>
    {alone && soon.length > 0 && <div className="cal-next"><small>Vem aí</small><Soon list={soon.slice(0, 2)} /></div>}
  </>;
}
function Projects() {
  const db = useDb();
  const ui = useUi();
  const list = all(db, 'project').filter((p) => p.status === 'open').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3);
  return <><Head title="Projetos"><More to="/projetos" /></Head>{list.length ? <ul className="rows">{list.map((p) => { const n = projectProgress(db, p.id); return <li className="row" key={p.id}><Icon name="projetos" /><Link className="row-main flat" to={`/projetos/${p.id}`}><b>{p.name}</b><span><small>{n.total ? `${n.done} de ${n.total}` : 'sem partes ainda'}</small></span></Link></li>; })}</ul>
    : <p className="fine">Nenhum projeto aberto. <Button kind="text" onClick={() => ui.capture({ to: 'project' })}>Criar um</Button></p>}</>;
}
function Goals() {
  const db = useDb();
  const { today } = useNow();
  const list = all(db, 'goal').filter((g) => g.status === 'open').slice(0, 3);
  return <><Head title="Metas"><More to="/metas" /></Head>{list.length ? <ul className="rows">{list.map((g) => { const p = goalProgress(db, g, today); const show = (n: number) => (p?.money ? brl(n) : String(Math.floor(n))); return <li className="row" key={g.id}><Icon name="meta" /><Link className="row-main flat" to={`/metas/${g.id}`}><b>{g.name}</b>{p && <span><small>{show(p.now)}{p.total ? ` de ${show(p.total)}` : ''}{p.unit ? ` ${p.unit}` : ''}</small></span>}</Link></li>; })}</ul> : <p className="fine">Nenhuma meta aberta. Sem pressa.</p>}</>;
}
function Library() {
  const db = useDb();
  const ui = useUi();
  const list = all(db, 'media').filter(active).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3);
  return <><Head title="Em andamento"><More to="/biblioteca" /></Head>{list.length ? <ul className="rows">{list.map((m) => <li className="row going" key={m.id}><Cover m={m} /><button type="button" className="row-main" onClick={() => ui.media(m.id)}><b>{m.title}</b><small>{where(m)}</small></button></li>)}</ul> : <p className="fine">Nada começado na biblioteca.</p>}</>;
}
function Wishes() {
  const db = useDb();
  const ui = useUi();
  const list = all(db, 'wish').filter((w) => w.status === 'want').sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3);
  return <><Head title="Wishlist"><More to="/wishlist" /></Head>{list.length ? <ul className="wants">{list.map((w) => <li key={w.id}><button type="button" onClick={() => ui.wish(w.id)}><WishPic wish={w} /><span>{w.title}</span></button></li>)}</ul> : <p className="fine">Nenhum desejo guardado.</p>}</>;
}
function KpopNext() {
  const db = useDb();
  const { today } = useNow();
  const list = upcoming(kpopItems(db), today).slice(0, 3);
  return <><Head title="K-pop"><More to="/kpop" /></Head>{list.length ? <ul className="rows">{list.map((i) => <KpopRow key={i.id} item={i} />)}</ul> : <p className="fine">Nenhuma data por enquanto.</p>}</>;
}
function MoneyLeft() {
  const db = useDb();
  const { today } = useNow();
  return <Link to="/dinheiro" className="big-fact"><small>Deve sobrar este mês</small><b>{brl(overview(db, today).after)}</b></Link>;
}
function Memo({ w }: Props) {
  const store = useStore();
  return <AutoText key={w.id} multiline aria-label="Recado" placeholder="Escreva um recado" value={w.text ?? ''} onSave={(text) => store.run((d, c) => saveWidget(d, c, w.id, { text: text || undefined }))} />;
}
function Photo({ w, setup }: Props) {
  const photo = usePhoto(`w-${w.id}`);
  return photo['data-photo'] ? <figure className="w-pic" {...photo} role="img" aria-label={w.text || 'Foto'}>{w.text && <figcaption>{w.text}</figcaption>}</figure> : <button type="button" className="fill" onClick={setup}><Icon name="foto" scale={3} />Escolher foto</button>;
}
function Quote({ w }: Props) { const { today } = useNow(); return <p className="says">{phraseOf(w.text, today)}</p>; }
function Clock() { const { today, time } = useNow(); return <div className="big-fact"><b>{time}</b><small>{longDay(today)}</small></div>; }
function Count({ w, setup }: Props) {
  const { today } = useNow();
  if (!w.date) return <button type="button" className="fill" onClick={setup}><Icon name="falta" scale={3} />Escolher a data</button>;
  const n = daysBetween(today, w.date);
  return <button type="button" className="big-fact" onClick={setup}><small>{n > 0 ? 'Faltam' : n === 0 ? 'Chegou' : 'Já foi'}</small><b>{n === 0 ? 'Hoje!' : `${Math.abs(n)} ${Math.abs(n) === 1 ? 'dia' : 'dias'}`}</b>{w.text && <small>{n > 0 ? 'para ' : ''}{w.text}</small>}</button>;
}
function Links({ w, setup }: Props) {
  const list = (w.links ?? []).flatMap((l) => { const url = safeUrl(l.url); return url ? [{ ...l, url }] : []; });
  return list.length ? <ul className="jumps">{list.map((l, n) => <li key={n}><a href={l.url} target="_blank" rel="noopener noreferrer"><Icon name="link" />{l.name}</a></li>)}</ul> : <button type="button" className="fill" onClick={setup}><Icon name="link" scale={3} />Pôr um link</button>;
}

/** Timer solto, sem tarefa. O tempo é medido pelo relógio, então continua certo se a tela apagar. */
interface Run { at: number; minutes: number; paused?: number; lost: number }
const KEY = 'juki2027:timer';
const load = (): Run | undefined => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? undefined; } catch { return undefined; } };
function Timer() {
  const store = useStore();
  const [run, set] = useState<Run | undefined>(load);
  const [minutes, setMinutes] = useState(25);
  const [now, tick] = useState(Date.now());
  useEffect(() => { try { if (run) localStorage.setItem(KEY, JSON.stringify(run)); else localStorage.removeItem(KEY); } catch { /* sem armazenamento */ } }, [run]);
  useEffect(() => { if (!run || run.paused) return; const t = window.setInterval(() => tick(Date.now()), 500); return () => window.clearInterval(t); }, [run]);
  const total = (run?.minutes ?? minutes) * 60_000;
  const spent = run ? Math.max(0, (run.paused ?? now) - run.at - run.lost) : 0;
  const left = Math.max(0, total - spent), sec = Math.ceil(left / 1000);
  const text = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  const stop = () => { const done = Math.min(run!.minutes, Math.round(spent / 60_000)); set(undefined); if (done) store.run((d, c) => A.logFocus(d, c, 'Timer', done), `${done} min de foco anotados`); };
  const pause = () => { const at = Date.now(); tick(at); set((r) => r && (r.paused ? { ...r, lost: r.lost + at - r.paused, paused: undefined } : { ...r, paused: at })); };
  return <div className="w-timer">
    <Ring left={left / total}><b role="timer" aria-label={run && !left ? 'Tempo terminou' : `${text} no timer`}>{run && !left ? 'Tempo!' : text}</b></Ring>
    {run ? <div className="actions">{left > 0 && <Button onClick={pause}>{run.paused ? 'Continuar' : 'Pausar'}</Button>}<Button kind={left ? 'text' : 'main'} onClick={stop}>{left ? 'Parar' : 'Pronto'}</Button></div>
      : <><Pick label="Minutos do timer" value={minutes} options={[[5, '5'], [15, '15'], [25, '25']]} onPick={(m) => setMinutes(m ?? 25)} /><Button kind="main" onClick={() => { const at = Date.now(); tick(at); set({ at, minutes, lost: 0 }); }}>Começar</Button></>}
  </div>;
}

const VIEWS: Record<WidgetType, (p: Props) => ReactNode> = {
  start: ({ now }) => <Spot key={now.minutes ?? 0} {...now} />, today: Today, care: Care, water: () => <Water home />, calendar: Calendar, next: Next, projects: Projects, goals: Goals, media: Library, wish: Wishes, money: MoneyLeft, kpop: KpopNext,
  memo: Memo, photo: Photo, quote: Quote, clock: Clock, count: Count, links: Links, timer: Timer, sticker: ({ w }) => <Pixel name={w.sticker} />,
};
export function Body(p: Props) { const View = VIEWS[p.w.type]; return <View {...p} />; }

function useHabit(today: Day) {
  const db = useDb();
  const store = useStore();
  return (h: Habit) => {
    const log = logOf(db, h.id, today), on = habitCounts(log), amount = log?.amount ?? 0;
    return { on, amount, tap: () => (h.target
      ? store.run((d, c) => A.setHabitAmount(d, c, h, today, amount + 1), 'Anotado, já conta')
      : store.run((d, c) => A.setHabit(d, c, h, today, on ? 'none' : 'full'), on ? 'Desmarcado' : 'Feito! Conta igual')) };
  };
}
/** A semana dos cuidados. Só hoje é tocável aqui; dias passados ficam na página de hábitos. */
function HabitWeek({ list, today }: { list: Habit[]; today: Day }) {
  const db = useDb();
  const habit = useHabit(today);
  const ui = useUi();
  const days = Array.from({ length: 7 }, (_, n) => addDays(today, n - weekday(today)));
  return (
    <div className="hweek">
      <div className="hrow hhead" aria-hidden="true"><span />{days.map((d) => <small key={d} className={d === today ? 'now' : ''}>{WEEKDAYS[weekday(d)][0]}</small>)}</div>
      {list.map((h) => {
        const { on, amount, tap } = habit(h);
        return (
          <div className="hrow" key={h.id}>
            <button type="button" className="row-main" onClick={() => ui.habit(h.id)}><b>{h.name}</b>{h.target ? <small>{amount} de {h.target} {h.unit}</small> : h.minimum && <small>{h.minimum}</small>}</button>
            {days.map((d) => d === today
              ? h.target ? <button type="button" key={d} className={`hday now ${on ? 'on' : ''}`} aria-label={`Mais ${h.unit ?? ''} em ${h.name}`} onClick={tap}><i>{on ? amount : '+'}</i></button>
                : <button type="button" key={d} className={`hday now ${on ? 'on' : ''}`} role="checkbox" aria-checked={on} aria-label={`${on ? 'Desmarcar' : 'Marcar'} ${h.name}`} onClick={tap}><i>{on ? '✓' : ''}</i></button>
              : <span key={d} className={`hday ${habitCounts(logOf(db, h.id, d)) ? 'on' : ''}`} aria-hidden="true"><i /></span>)}
          </div>);
      })}
    </div>
  );
}
export function QuickAdd({ today, day = today }: { today: Day; day?: Day }) {
  const store = useStore();
  const [text, set] = useState('');
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const p = parseCapture(text, today);
    const date = p.date ?? day;
    store.run((_, c) => [A.newTask(c, p.title, { date, endDate: p.endDate, time: p.time })], date === today ? 'Tarefa criada' : `Tarefa criada para ${relativeDay(date, today)}`);
    set('');
  };
  return <form className="quick" onSubmit={add}><span aria-hidden="true">+</span><input aria-label="Nova tarefa" placeholder="Nova tarefa" enterKeyHint="done" value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <Button kind="main" type="submit">Pôr</Button>}</form>;
}

function Spot({ energy, minutes }: Now) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const go = useNavigate();
  const { today, time } = useNow();
  const [skipped, skip] = useState<string[]>([]);
  const [fun, setFun] = useState(false);
  const [anyway, setAnyway] = useState(false);
  const busy = busyNow(db, { today, time });
  const options = suggest(db, { today, time, energy, minutes });
  // Depois de passar por todas, a volta recomeça.
  const left = options.filter((o) => !skipped.includes(o.key));
  const s: Suggestion | undefined = left[0] ?? options[0];
  if (busy && !anyway) return <div className="spot" aria-live="polite"><Icon name="relogio" /><div className="grow"><h3>Agora é hora de {busy.toLowerCase()}</h3></div><Button kind="text" onClick={() => setAnyway(true)}>Ver sugestões mesmo assim</Button></div>;
  return (
    <div className="spot" aria-live="polite">
      {s ? <>
        <div className="grow"><p>Comece por</p><h3>{s.title}</h3>{(s.step || s.minutes) && <p>{!s.step ? `Leva uns ${s.minutes} minutos` : s.type === 'habit' ? `${s.step} já conta` : `Primeiro, ${s.step}`}</p>}</div>
        <div className="actions">
          {options.length > 1 && <Button kind="text" onClick={() => skip(left.length > 1 ? [...skipped, s.key] : [])}>Ver outra</Button>}
          {s.type === 'task'
            ? <Button kind="main" onClick={() => go(`/foco/${encodeURIComponent(s.item.key)}`)}>Começar</Button>
            : <Button kind="main" onClick={() => store.run((d, c) => A.setHabit(d, c, s.habit, today, s.habit.target ? 'minimum' : 'full', s.habit.target ? (logOf(d, s.habit.id, today)?.amount ?? 0) + 1 : undefined), 'Feito! Conta igual')}>Já fiz</Button>}
        </div>
      </> : <>
        <Icon name="xicara" />
        <div className="grow"><h3>{all(db, 'task').length ? 'Pode descansar' : 'O que está na sua cabeça?'}</h3><p>{minutes || energy < 3 ? 'Nada combina com esse momento.' : 'Tudo tranquilo por aqui.'}</p></div>
        <div className="actions">{all(db, 'media').some((m) => m.status !== 'done') && <Button kind="text" onClick={() => setFun(true)}>Algo para relaxar</Button>}<Button kind="main" onClick={() => ui.capture()}>Anotar algo</Button></div>{fun && <Chooser onClose={() => setFun(false)} />}
      </>}
    </div>
  );
}
