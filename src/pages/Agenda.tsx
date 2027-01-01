import { Fragment, useState, type CSSProperties } from 'react';
import * as A from '../core/actions';
import { addDays, addMonths, daysBetween, isDay, longDay, MONTHS, monthStart, niceTime, range, weekday, shortDay, toDay, weekStart, WEEKDAYS, type Day } from '../core/dates';
import { offOn, worksOn } from '../core/folgas';
import { categoryOf, MONEY, NONE, PROJECTS, toneOf, TONE_NAMES } from '../core/category';
import { deadlinesOn, eventsOn, frequent, habitsOn, isLive, itemsOn, lastDay, leaveAt, missedOn, nextItem, projectDeadlinesOn, usual, type TaskItem } from '../core/items';
import { releasesOn } from '../core/library';
import { nextOccurrence, rhythm } from '../core/recurrence';
import { brl, duesOn } from '../core/money';
import { all, get, isApart, type CalEvent, type Db, type Task } from '../core/model';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AutoText, Button, Card, Check, Icon, useNarrow, type IconName } from '../ui/kit';
import { HabitRow, useTaskActions } from './parts';

type View = 'day' | 'week' | 'month' | 'year';
type Type = 'event' | 'task' | 'deadline' | 'bill' | 'media';
interface Entry { id: string; type: Type; title: string; time?: string; /** Hora de sair. */ leave?: string; end?: string; done?: boolean; block?: boolean; item?: TaskItem; open: () => void; cat: string; /** Período de vários dias. */ from?: Day; to?: Day; /** Repetição frequente, igual às outras: no mês fica só na linha de cima. */ often?: boolean; /** Dia em que a repetição não acontece. */ off?: string }
const ICON: Record<Type, IconName> = { event: 'agenda', task: 'tarefas', deadline: 'meta', bill: 'moeda', media: 'biblioteca' };
const NAME: Record<Type, string> = { event: 'compromisso', task: 'tarefa', deadline: 'prazo', bill: 'conta', media: 'lançamento' };

/** Lê os registros originais; a agenda não guarda nada próprio. */
function entries(db: Db, day: Day, types: Type[], ui: ReturnType<typeof useUi>, go: (to: string) => void, today: Day): Entry[] {
  const out: Entry[] = [];
  const long = (r: Parameters<typeof lastDay>[0]) => (lastDay(r) !== r.date ? { from: r.date, to: lastDay(r) } : {});
  if (types.includes('event')) for (const e of eventsOn(db, day)) out.push({ id: e.id, type: 'event', title: e.title, time: e.time, leave: leaveAt(e), end: e.endTime, block: e.block, open: () => ui.event(e.id), cat: categoryOf(db, e), often: frequent(e), ...long(e) });
  if (types.includes('task')) for (const i of itemsOn(db, day)) out.push({ id: i.key, type: 'task', title: i.task.title, time: i.time, done: i.done, item: i, open: () => ui.task(i.key), cat: categoryOf(db, i.task), often: frequent(i.task) && usual(i), ...long(i.task) });
  if (types.includes('deadline')) {
    for (const t of deadlinesOn(db, day)) out.push({ id: `d${t.id}`, type: 'deadline', title: t.title, open: () => ui.task(t.id), cat: categoryOf(db, t) });
    for (const p of projectDeadlinesOn(db, day)) out.push({ id: `p${p.id}`, type: 'deadline', title: p.name, open: () => go(`/projetos/${p.id}`), cat: PROJECTS });
  }
  if (types.includes('media')) for (const m of releasesOn(db, day)) out.push({ id: `m${m.id}`, type: 'media', title: m.title, open: () => ui.media(m.id), cat: 'Lazer' });
  if (types.includes('deadline')) for (const g of all(db, 'goal')) if (g.status === 'open' && g.deadline === day) out.push({ id: `g${g.id}`, type: 'deadline', title: g.name, open: () => go(`/metas/${g.id}`), cat: g.area ?? NONE });
  if (types.includes('bill')) {
    const { lines, bills } = duesOn(db, day, today);
    for (const l of lines) out.push({ id: l.key, type: 'bill', title: `${l.money.title}, ${brl(l.cents)}`, done: l.paid, open: () => ui.money(l.money.id), cat: MONEY });
    for (const b of bills) out.push({ id: b.key, type: 'bill', title: `Fatura ${b.card.name}, ${brl(b.total)}`, done: b.left === 0, open: () => go('/dinheiro'), cat: MONEY });
  }
  return out.sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
}
const VIEWS: [View, string][] = [['year', 'Ano'], ['month', 'Mês'], ['week', 'Semana'], ['day', 'Dia']];
const TYPES: [Type, string][] = [['event', 'Compromissos'], ['task', 'Tarefas'], ['deadline', 'Prazos'], ['bill', 'Contas'], ['media', 'Estreias']];
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
export function Agenda() {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const go = useNavigate();
  const s = useSettings();
  const phone = useNarrow();
  const act = useTaskActions();
  const { today } = useNow();
  // O calendário da tela Hoje abre direto no dia tocado.
  const asked = (useLocation().state as { day?: unknown } | null)?.day;
  const [view, setView] = useState<View>(isDay(asked) ? 'day' : window.matchMedia('(max-width: 700px)').matches ? 'week' : 'month');
  const [day, setDay] = useState(isDay(asked) ? asked : today);
  const types = TYPES.map(([t]) => t).filter((t) => !s.agendaOff?.includes(t));
  const flip = (t: Type) => store.run((d, c) => A.saveSettings(d, c, { agendaOff: types.includes(t) ? [...(s.agendaOff ?? []), t] : s.agendaOff?.filter((x) => x !== t) }));
  const [past, showPast] = useState(false);
  const [picking, setPicking] = useState(false);
  const [painting, paint] = useState<string>();
  const at = (d: Day) => entries(db, d, types, ui, go, today);
  /** No mês, o que é igual quase todo dia sai dos quadradinhos. Daqui para a frente, fica só o que fugiu do padrão. */
  const inMonth = (d: Day): Entry[] => [...at(d).filter((e) => !e.often), ...(types.includes('task') && d >= today ? missedOn(db, d).map(({ task, occ }): Entry => ({ id: `x${occ.id}`, type: 'task', title: `sem ${task.title}`, off: occ.status === 'skipped' ? 'pulada' : `foi para ${shortDay(occ.movedTo!)}`, open: () => ui.task(`${task.id}@${occ.date}`), cat: categoryOf(db, task) })) : [])];
  const cell = (d: Day) => (view === 'month' ? inMonth(d) : at(d));
  const move = (n: number) => setDay(view === 'day' ? addDays(day, n) : view === 'week' ? addDays(day, 7 * n) : addMonths(day, view === 'month' ? n : 12 * n));
  const [y, m] = day.split('-').map(Number);
  const sunday = weekStart(day), saturday = addDays(sunday, 6);
  const first = monthStart(day), last = addDays(addMonths(first, 1), -1);
  const title = view === 'day' ? cap(longDay(day)) : view === 'year' ? String(y) : view === 'month' ? `${cap(MONTHS[m - 1])} de ${y}` : phone ? `${Number(sunday.slice(8))}${sunday.slice(0, 7) === saturday.slice(0, 7) ? '' : ` de ${MONTHS[Number(sunday.slice(5, 7)) - 1].slice(0, 3)}`} a ${Number(saturday.slice(8))} de ${MONTHS[Number(saturday.slice(5, 7)) - 1]}` : `${shortDay(sunday)} a ${shortDay(saturday)}`;
  const open = (d: Day) => { setDay(d); setView('day'); };
  const line = (e: Entry) => <li key={e.id} className={`row ${e.done ? 'done' : ''}`}>{e.item ? <Check on={!!e.done} label={`${e.done ? 'Reabrir' : 'Concluir'} ${e.title}`} onClick={() => act.toggle(e.item!)} /> : !e.off && <Icon name={ICON[e.type]} />}<button type="button" className="row-main flat" onClick={e.open}><b>{e.title}</b><span><i className={`dot t${toneOf(db, e.cat)}`} aria-hidden="true" /><small>{[e.off, e.to && `${shortDay(e.from!)} a ${shortDay(e.to)}`, e.time && `${niceTime(e.time)}${e.end ? ` às ${niceTime(e.end)}` : ''}`, e.leave && `sair às ${niceTime(e.leave)}`, e.block ? 'período reservado' : !e.item && !e.off && !(phone && e.type === 'event' && e.time) && NAME[e.type]].filter(Boolean).join(' · ')}</small></span></button></li>;
  /** Vários dias seguidos: uma faixa só, desenhada no primeiro dia da semana em que aparece e larga o bastante para cobrir os outros. */
  const bar = (e: Entry, d: Day, w: Day) => {
    const head = d === e.from || d === w;
    const end = e.to! < addDays(w, 6) ? e.to! : addDays(w, 6);
    return slip(e, `band ${head ? '' : 'rest'} ${d === e.from ? '' : 'came'} ${e.to! > addDays(w, 6) ? 'goes' : ''}`, { '--n': daysBetween(d, end) + 1 } as CSSProperties);
  };
  /** Altura fixa para cada faixa da semana, para ela não pular de linha no meio. */
  const lanes = (w: Day) => {
    const rows: Day[] = [], place = new Map<string, number>();
    for (const d of range(w, addDays(w, 6))) for (const e of cell(d)) {
      if (!e.to || place.has(e.id)) continue;
      const free = rows.findIndex((until) => until < d), n = free < 0 ? rows.length : free;
      rows[n] = e.to; place.set(e.id, n);
    }
    return place;
  };
  const slip = (e: Entry, more = '', style?: CSSProperties) => <div key={e.id} style={style} className={`slip ${e.off ? 'off' : `t${toneOf(db, e.cat)}`} ${more} ${e.done ? 'done' : ''}`}>
    {e.item ? <button type="button" className="slip-box" role="checkbox" aria-checked={!!e.done} aria-label={`${e.done ? 'Reabrir' : 'Concluir'} ${e.title}`} onClick={() => act.toggle(e.item!)}><i>{e.done ? '✓' : ''}</i></button> : e.type !== 'event' && !e.off && <Icon name={ICON[e.type]} scale={1.4} />}
    <button type="button" className="slip-name" title={e.off ? `${e.title}, ${e.off}` : e.title} onClick={e.open}>{e.time && <small>{niceTime(e.time)}</small>} {e.title}</button></div>;
  const works = (d: Day) => worksOn(s, d);
  const work = (d: Day) => works(d) ? <p className="fine">Trabalho das {niceTime(s.work!.start)} às {niceTime(s.work!.end)}</p> : s.work?.days.includes(weekday(d)) && offOn(s, d) ? <p className="fine">Sem trabalho: {offOn(s, d)}</p> : null;
  const memo = (w: Day) => <AutoText key={w} multiline aria-label={`Recados da semana de ${shortDay(w)}`} placeholder={w === weekStart(today) ? 'Anote aqui' : ''} value={get(db, 'day', A.dayId(w))?.memo ?? ''} onSave={(v) => store.run((d, c) => A.setMemo(d, c, w, v))} />;
  /** Uma semana ou o mês, no mesmo desenho: recados à esquerda e sete colunas. */
  const grid = (weeks: Day[], most: number) => (
    <div className={`plan ${weeks.length === 1 ? 'one' : ''}`} style={{ '--weeks': weeks.length } as CSSProperties}>
      <div className="plan-week plan-head"><span>Recados</span>{WEEKDAYS.map((w) => <span key={w} aria-label={w}>{w.slice(0, 3)}</span>)}</div>
      {weeks.map((w) => { const place = lanes(w); return <div key={w} className="plan-week"><div className="plan-memo">{memo(w)}</div>
        {range(w, addDays(w, 6)).map((d) => {
          const list = cell(d), count = view === 'month' ? at(d).length : list.length;
          const rows: (Entry | undefined)[] = [];
          for (const e of list) if (e.to) rows[place.get(e.id)!] = e;
          const long = Array.from(rows), single = list.filter((e) => !e.to);
          const room = Math.max(0, most - long.length), more = single.length - room, shown = more > 0 ? Math.max(0, room - 1) : room;
          return (
          <div key={d} className={`plan-day ${view === 'month' && d.slice(0, 7) !== day.slice(0, 7) ? 'out' : ''} ${d === today ? 'today' : ''}`}>
            <button type="button" className="plan-num" onClick={() => open(d)} aria-label={`${longDay(d)}, ${count ? `${count} registros` : 'livre'}`}><small>{WEEKDAYS[weekday(d)].slice(0, 3)}</small><b>{Number(d.slice(8))}</b>{d === today && <span>hoje</span>}{single.length > 0 && <i aria-hidden="true">{[...new Set(single.map((e) => toneOf(db, e.cat)))].slice(0, 3).map((t) => <i key={t} className={`t${t}`} />)}</i>}</button>
            <div className="slips">{long.map((e, n) => (e ? bar(e, d, w) : <div key={n} className="slip gap" aria-hidden="true" />))}{single.slice(0, shown).map((e) => slip(e))}{more > 0 && <button type="button" className="slip-more" onClick={() => open(d)}>mais {single.length - shown}</button>}</div>
          </div>); })}</div>; })}
    </div>);
  /** No celular: um cartão por dia. O que dura vários dias vem antes, em uma faixa só. */
  const cards = (days: Day[], all = false) => {
    const gone = days.filter((d) => d < today && days.includes(today)), list = past ? days : days.filter((d) => !gone.includes(d));
    const long = [...new Map(list.flatMap((d) => cell(d).filter((e) => e.to)).map((e) => [e.id, e])).values()];
    const short = (d: Day) => `${WEEKDAYS[weekday(d)].slice(0, 3)}${days.length > 7 || d < days[0] || d > days[days.length - 1] ? `, ${Number(d.slice(8))}/${d.slice(5, 7)}` : ''}`;
    const full = list.map((d) => [d, (d === today && !all ? [...at(d), ...cell(d).filter((e) => e.off)] : cell(d)).filter((e) => !e.to)] as const).filter(([d, l]) => all || l.length || d === today);
    const strip = (e: Entry) => <div key={e.id} className={`long-strip t${toneOf(db, e.cat)} ${e.done ? 'done' : ''}`}>{e.item && <Check on={!!e.done} label={`${e.done ? 'Reabrir' : 'Concluir'} ${e.title}`} onClick={() => act.toggle(e.item!)} />}<button type="button" onClick={e.open}><b>{e.title}</b><small>{short(e.from!)} a {short(e.to!)}</small></button></div>;
    return <div className="day-cards">
      {gone.length > 0 && gone.some((d) => cell(d).length) && <button type="button" className="linkish" aria-expanded={past} onClick={() => showPast(!past)}>{past ? 'esconder os dias que passaram' : 'ver os dias que passaram'}</button>}
      {full.map(([d, l], n) => <Fragment key={d}>{long.filter((e) => (n === 0 || e.from! > full[n - 1][0]) && e.from! <= d).map(strip)}<section className={`tile day-card ${d === today ? 'today' : ''}`}><button type="button" className="week-day" onClick={() => open(d)} aria-label={longDay(d)}><small>{WEEKDAYS[weekday(d)].slice(0, 3)}</small><b>{Number(d.slice(8))}</b></button><div>{days.length <= 7 && work(d)}{l.length ? <ul className="rows">{l.map(line)}</ul> : <p className="fine">livre</p>}</div></section></Fragment>)}
      {long.filter((e) => !full.length || e.from! > full[full.length - 1][0]).map(strip)}
      {!full.length && !long.length && <p className="fine center">Nada marcado neste mês.</p>}
    </div>;
  };
  const agenda = (days: Day[], empty: string) => { const full = days.map((d) => [d, cell(d).filter((e) => !e.to || d === e.from || d === days[0])] as const).filter(([, l]) => l.length); return full.length ? <ul className="week">{full.map(([d, l]) => (
    <li key={d} className={d === today ? 'today' : ''}><button type="button" className="week-day" onClick={() => open(d)} aria-label={longDay(d)}><small>{WEEKDAYS[weekday(d)].slice(0, 3)}</small><b>{Number(d.slice(8))}</b></button><ul className="rows">{l.map(line)}</ul></li>))}</ul> : <p className="fine">{empty}</p>; };
  /** As repetições frequentes do mês, uma vez cada, juntas pelo ritmo. */
  const often = () => {
    const from = today > first && today <= last ? today : first;
    const rows = new Map<string, { r: Task | CalEvent; open: () => void }[]>();
    const add = (r: Task | CalEvent, open: () => void) => {
      const start = r.date && r.rule && nextOccurrence(r.rule, r.date, first, 31);
      if (!start || start > last) return;
      const name = [rhythm(r.rule!), r.date! > first && r.date! > today && `a partir de ${shortDay(r.date!)}`, r.rule!.until && r.rule!.until < last && `até ${shortDay(r.rule!.until)}`].filter(Boolean).join(', ');
      rows.set(name, [...(rows.get(name) ?? []), { r, open }]);
    };
    if (types.includes('event')) for (const e of all(db, 'event')) if (frequent(e) && !isApart(e.area)) add(e, () => ui.event(e.id));
    if (types.includes('task')) for (const t of all(db, 'task')) if (frequent(t) && isLive(t)) add(t, () => ui.task(nextItem(db, t, from)?.key ?? t.id));
    return rows.size > 0 && <div className="often">{[...rows].map(([name, list]) => <div key={name}><small>{name}</small>{list.sort((a, b) => (a.r.time ?? '99').localeCompare(b.r.time ?? '99')).map(({ r, open }) => <button type="button" key={r.id} className={`t${toneOf(db, categoryOf(db, r))}`} onClick={open}>{r.time && <small>{niceTime(r.time)}</small>} {r.title}</button>)}</div>)}</div>;
  };
  /** O que cada cor quer dizer. Tocar em um nome deixa trocar a cor. */
  const legend = (days: Day[]) => {
    const names = [...new Set(days.flatMap((d) => at(d).map((e) => e.cat)))].sort((a, b) => toneOf(db, a) - toneOf(db, b));
    return names.length > 0 && <div className="legend">{names.map((n) => <button type="button" key={n} aria-expanded={painting === n} aria-label={`Cor de ${n}`} onClick={() => paint(painting === n ? undefined : n)}><i className={`dot t${toneOf(db, n)}`} aria-hidden="true" />{n}</button>)}
      {painting && names.includes(painting) && <div className="paints" role="group" aria-label={`Escolher a cor de ${painting}`}>{TONE_NAMES.map((name, t) => <button type="button" key={t} className={`t${t}`} aria-label={name} aria-pressed={toneOf(db, painting) === t} onClick={() => { store.run((d, c) => A.saveSettings(d, c, { tones: { ...s.tones, [painting]: t } })); paint(undefined); }} />)}</div>}</div>;
  };
  const size = daysBetween(first, last) + 1;
  const spans = view !== 'month' || s.hidden.includes('projetos') ? [] : all(db, 'project').filter((p) => p.status === 'open' && p.deadline && p.deadline >= first && toDay(new Date(p.createdAt)) <= last).sort((a, b) => a.deadline!.localeCompare(b.deadline!)).slice(0, 3);
  const spot = (d: Day) => (Math.min(size, Math.max(0, daysBetween(first, d))) / size) * 100;
  const focus = all(db, 'focus').filter((f) => f.date === day);
  const care = habitsOn(db, day);
  return (
    <>
      <header className="agenda-bar">
        <div className="agenda-nav"><button type="button" className="icon-btn" aria-label="Anterior" onClick={() => move(-1)}>‹</button><button type="button" className="icon-btn" aria-label="Próximo" onClick={() => move(1)}>›</button><h1 aria-live="polite"><span className="sr">Agenda, </span>{title}</h1>{day !== today && <Button onClick={() => setDay(today)}>Hoje</Button>}</div>
        <div className="actions quiet"><button type="button" className="icon-btn" aria-label="Escolher o que aparece" aria-expanded={picking} onClick={() => setPicking(!picking)}><Icon name="olho" /></button><Button kind="main" aria-label="+ Compromisso" onClick={() => ui.capture({ to: 'event', date: day })}><span>+<span className="wide-only"> Compromisso</span></span></Button></div>
        {picking && <div className="pick" role="group" aria-label="Mostrar na agenda">{TYPES.map(([t, n]) => <button type="button" key={t} aria-pressed={types.includes(t)} onClick={() => flip(t)}>{n}</button>)}{types.length < TYPES.length && <p className="fine">O que você esconder continua escondido da próxima vez.</p>}</div>}
        {picking && phone && legend(view === 'month' ? range(first, last) : view === 'week' ? range(sunday, saturday) : [day])}
      </header>
      <div className="binder" data-view={view}>
        <div className="binder-tabs" role="group" aria-label="Ver por">{VIEWS.map(([v, n]) => <button type="button" key={v} aria-pressed={v === view} onClick={() => setView(v)}>{n}</button>)}</div>
        {phone && view === 'week' && cards(range(sunday, saturday), true)}
        <section className="leaf">
          <div className="holes" aria-hidden="true">{Array.from({ length: 6 }, (_, n) => <i key={n} />)}</div>
          <div className="leaf-in">
            {view !== 'year' && <div className="leaf-top">
              <p className="big-date"><small>{view === 'month' ? y : view === 'week' ? 'semana' : MONTHS[m - 1]}</small><b>{view === 'month' ? m : view === 'week' ? `${Number(sunday.slice(8))}–${Number(saturday.slice(8))}` : Number(day.slice(8))}</b></p>
              {spans.length > 0 && <div className="spans"><small>Projetos</small>{[7, 14, 21, 28].map((n) => <i key={n} className="mark" style={{ left: `${((n - 1) / size) * 100}%` }}><small>{n}</small></i>)}{today >= first && today <= last && <i className="mark now" style={{ left: `${spot(today)}%` }} />}
                {spans.map((p) => { const from = toDay(new Date(p.createdAt)); const l = Math.min(spot(from), 55); return <Link key={p.id} to={`/projetos/${p.id}`} className={`span ${p.deadline! > last ? 'goes' : ''}`} style={{ '--l': `${l}%`, '--w': `${Math.max(12, spot(addDays(p.deadline!, 1)) - l)}%` } as CSSProperties}><b>{p.name}</b><small>até {shortDay(p.deadline!)}</small><i aria-hidden="true" /></Link>; })}</div>}
            </div>}
            {!phone && (view === 'month' || view === 'week') && legend(view === 'month' ? range(first, last) : range(sunday, saturday))}
            {view === 'month' && <>{often()}{grid(range(weekStart(first), last).filter((d) => weekday(d) === 0), 3)}{!phone && <div className="narrow-only">{agenda(range(first, last), 'Nada marcado neste mês.')}</div>}</>}
            {view === 'week' && <>{!phone && grid([sunday], 14)}<div className="narrow-only"><h3>Recados da semana</h3><div className="plan-memo">{memo(sunday)}</div></div></>}
            {view === 'day' && <div className="columns">
              <Card>{work(day)}{at(day).length ? <ul className="rows">{at(day).map(line)}</ul> : <p className="fine">Dia livre.</p>}</Card>
              {care.length > 0 && <Card title="Cuidados"><ul className="rows">{care.map((h) => day <= today ? <HabitRow key={h.id} habit={h} date={day} /> : <li key={h.id} className="row"><b>{h.name}</b></li>)}</ul></Card>}
              {focus.length > 0 && <Card title="Foco"><ul className="rows">{focus.map((f) => <li key={f.id} className="row"><div className="row-main"><b>{f.label}</b><small>{f.minutes} min, até {niceTime(f.start)}</small></div></li>)}</ul></Card>}
            </div>}
            {view === 'year' && <div className="year">{MONTHS.map((name, i) => { const start = `${y}-${String(i + 1).padStart(2, '0')}-01`; return (
              <section key={name}><button type="button" className="year-name" onClick={() => { setDay(start); setView('month'); }}>{name}</button><div className="mini-month">{range(start, addDays(addMonths(start, 1), -1)).map((d, n) => <span key={d} style={n === 0 ? { gridColumnStart: weekday(d) + 1 } : undefined} className={`${d === today ? 'today' : ''} ${eventsOn(db, d).length || deadlinesOn(db, d).length ? 'has' : ''}`}>{n + 1}</span>)}</div></section>); })}</div>}
          </div>
        </section>
        {phone && view === 'month' && cards(range(first, last))}
      </div>
    </>
  );
}
