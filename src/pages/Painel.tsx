import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import * as A from '../core/actions';
import { relativeDay, shortDay, type Day } from '../core/dates';
import { dayMoney, subscriptions } from '../core/extras';
import { all, type Settings } from '../core/model';
import * as M from '../core/money';
import { daysOf, dueIn, lookAt, nameOf, notices, perDay, running, scale, type Look } from '../core/panel';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card, Check, Icon, Pick, useNarrow } from '../ui/kit';
import { moneyLook } from '../ui/look-money';
import { Cash, MoneyInput } from './moneyparts';

export const monthName = (m: string) => `${nameOf(m)} de ${m.slice(0, 4)}`;
export const MonthNav = ({ month, onPick, max }: { month: string; onPick: (m: string) => void; max: string }) => <div className="month-nav"><Button kind="text" className="mini" aria-label="Mês anterior" onClick={() => onPick(M.shiftMonth(month, -1))}>‹</Button><span>{monthName(month)}</span><Button kind="text" className="mini" aria-label="Próximo mês" disabled={month >= max} onClick={() => onPick(M.shiftMonth(month, 1))}>›</Button></div>;
/** Valor grande, com os centavos mais apagados. */
const Big = ({ cents }: { cents: number }) => { const [a, b] = M.brl(cents).split(','); return <b className="big-cash">{a}<i>,{b}</i></b>; };
const pct = (n: number) => `${Math.round(n * 100)}%`;
/** No eixo os centavos só atrapalham. */
const round = (cents: number) => `R$ ${(cents / 100).toLocaleString('pt-BR')}`;
type Save = Partial<Settings>;
const useSave = () => { const store = useStore(); return (f: Save, say?: string) => store.run((d, c) => A.saveSettings(d, c, f), say); };

export function Painel({ onCards, onList }: { onCards: () => void; onList: () => void }) {
  const db = useDb();
  const { today } = useNow();
  const { budgets } = useSettings();
  const now = today.slice(0, 7);
  const [month, setMonth] = useState(now);
  const look = lookAt(db, month, today), says = notices(look, budgets);
  return (
    <div className="money-panel">
      <Tiles look={look} month={month} />
      <section className="card money-chart">
        <Chart look={look} month={month} today={today} nav={<MonthNav month={month} onPick={setMonth} max={now} />} />
        {says.length > 0 && <p className="money-says"><Icon name="pontos" /><span>{says.join(' ')}</span></p>}
      </section>
      <div className="money-col">
        <Categories look={look} month={month} />
        <Recent look={look} month={month} onList={onList} />
      </div>
      <div className="money-col">
        <Gauge look={look} month={month} />
        <Dues onCards={onCards} />
        <Subs />
      </div>
    </div>
  );
}

/* ---------- números do alto ---------- */
const Tile = ({ name, children, note, on }: { name: string; children: ReactNode; note?: ReactNode; on?: boolean }) => <div className={`money-tile ${on ? 'on' : ''}`}><small>{name}</small>{children}{note && <small>{note}</small>}</div>;
function Tiles({ look, month }: { look: Look; month: string }) {
  const db = useDb();
  const store = useStore();
  const { monthCap } = useSettings();
  const { today } = useNow();
  const [fix, setFix] = useState(false);
  const o = M.overview(db, today), day = dayMoney(db, today);
  // Sem nunca ter dito o saldo, um gasto deixaria o disponível negativo sem sentido.
  const unknown = !all(db, 'money').some((m) => m.adjust) && o.free <= 0;
  const top = M.byCategory(look.list)[0];
  const spent = <Tile on name={look.current ? 'Gasto este mês' : `Gasto em ${nameOf(month)}`} note={monthCap ? `${pct(look.total / monthCap)} do limite` : look.prevTotal > 0 ? `${nameOf(look.prevMonth)} inteiro: ${M.brl(look.prevTotal)}` : undefined}><Big cents={look.total} /></Tile>;
  return (
    <div className="money-tiles">
      <Tile name={unknown || fix ? 'Quanto tem na conta agora?' : 'Disponível'} note={fix ? 'contando o que está nas reservas' : unknown ? 'assim eu calculo o resto' : <>{o.reserved > 0 && `${M.brl(o.reserved)} guardado · `}<button type="button" className="link" onClick={() => setFix(true)}>acertar saldo</button></>}>
        {unknown || fix ? <MoneyInput label="Saldo na conta agora" value={fix ? o.account : undefined} onSave={(v) => { if (v !== undefined) store.run((d, c) => M.setAccount(d, c, v), 'Saldo acertado'); setFix(false); }} /> : <Big cents={o.free} />}
      </Tile>
      {spent}
      {unknown ? <>
        <Tile name="A pagar até o fim do mês" note={o.toGet > 0 ? `a receber: ${M.brl(o.toGet)}` : undefined}><Big cents={o.toPay} /></Tile>
        <Tile name="Para onde mais foi" note={top && M.brl(top[1])}><b className="big-cash">{top?.[0] ?? 'nada ainda'}</b></Tile>
      </> : <>
        <Tile name="Hoje dá para gastar" note={day.cents > 0 ? (day.days > 1 ? `o que sobra, em ${day.days} dias` : 'hoje é o último dia do mês') : day.spent > 0 ? 'o de hoje já foi usado, amanhã recomeça' : 'o resto do mês já está comprometido'}><Big cents={day.cents} /></Tile>
        <Tile name="Deve sobrar no fim do mês" note={o.toPay || o.toGet ? [o.toPay > 0 && `a pagar ${M.brl(o.toPay)}`, o.toGet > 0 && `a receber ${M.brl(o.toGet)}`].filter(Boolean).join(' · ') : 'nada pendente'}><Big cents={o.after} /></Tile>
      </>}
    </div>
  );
}

/* ---------- gráfico ---------- */
const KEY = 'juki2027:dinheiro';
const readDaily = () => { try { return localStorage.getItem(KEY) === 'day'; } catch { return false; } };
function Chart({ look, month, today, nav }: { look: Look; month: string; today: Day; nav: ReactNode }) {
  const [daily, setDaily] = useState(readDaily);
  const [at, setAt] = useState<number>();
  const phone = useNarrow();
  const days = daysOf(month), live = look.current ? Number(today.slice(8)) : days.length;
  const sum = running(look.list, days), old = running(look.prev, daysOf(look.prevMonth)), compare = look.prevTotal > 0;
  const perday = days.map((d) => M.byCategory(look.list.filter((s) => s.date === d)).filter(([, v]) => v > 0));
  const high = perday.map((l) => l.reduce((n, [, v]) => n + v, 0));
  const { top, ticks } = scale(daily ? Math.max(...high) : Math.max(...sum.slice(0, live), ...(compare ? old : [0])));
  const x = (i: number) => (days.length > 1 ? (i / (days.length - 1)) * 100 : 0), y = (v: number) => 100 - (Math.max(0, v) / top) * 100;
  const path = (v: number[]) => v.map((n, i) => `${i ? 'L' : 'M'}${x(Math.min(i, days.length - 1)).toFixed(2)} ${y(n).toFixed(2)}`).join('');
  const line = path(sum.slice(0, live)), before = path(old.slice(0, days.length));
  const pick = (v?: 'sum' | 'day') => { const d = v === 'day'; setDaily(d); setAt(undefined); try { localStorage.setItem(KEY, d ? 'day' : 'sum'); } catch { /* sem armazenamento */ } };
  const move = (e: PointerEvent<HTMLDivElement>) => { const b = e.currentTarget.getBoundingClientRect(), f = (e.clientX - b.left) / b.width; setAt(Math.max(0, Math.min(days.length - 1, daily ? Math.floor(f * days.length) : Math.round(f * (days.length - 1))))); };
  const key = (e: KeyboardEvent) => { const n = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (n) { e.preventDefault(); setAt((i) => Math.max(0, Math.min(days.length - 1, (i ?? live - 1) + (i === undefined ? 0 : n)))); } else if (e.key === 'Escape') setAt(undefined); };
  const mid = (i: number) => (daily ? ((i + 0.5) / days.length) * 100 : x(i));
  const empty = !look.total && !compare;
  return <>
    <header><h2>{daily ? 'Gastos de cada dia' : 'Gastos somando'}</h2><span>{nav}<Pick label="Tipo de gráfico" value={daily ? 'day' : 'sum'} options={[['sum', 'somando'], ['day', 'por dia']]} onPick={pick} /></span></header>
    {empty ? <p className="fine blank">Nenhum gasto anotado em {monthName(month)}. O primeiro já aparece aqui.</p> : <>
      <div className="plot">
        <div className="plot-y" aria-hidden="true">{ticks.map((t) => <small key={t} style={{ bottom: `${(t / top) * 100}%` }}>{round(t)}</small>)}</div>
        <div className="plot-in" tabIndex={0} role="group" aria-label={`Gastos de ${monthName(month)}: ${M.brl(look.total)}${compare ? `. Em ${nameOf(look.prevMonth)}: ${M.brl(look.prevTotal)}` : ''}. Use as setas para ver cada dia`} onPointerMove={move} onPointerDown={move} onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(undefined)} onKeyDown={key} onBlur={() => setAt(undefined)}>
          {ticks.map((t) => <i key={t} className="plot-rule" style={{ bottom: `${(t / top) * 100}%` }} />)}
          {daily ? <div className="plot-bars">{perday.map((l, i) => <span key={days[i]} className={i === at ? 'on' : ''}>{l.map(([k, v]) => <i key={k} className={`m${moneyLook(k).tone}`} style={{ height: `${(v / top) * 100}%` }} />)}</span>)}</div>
            : <><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {compare && <path className="plot-old" d={before} />}
              {live > 1 && <path className="plot-area" d={`${line}L${x(live - 1)} 100L0 100Z`} />}<path className="plot-now" d={line} /></svg>
            <i className="plot-dot" style={{ left: `${x(live - 1)}%`, top: `${y(sum[live - 1])}%` }} />
            {at !== undefined && at < live && <i className="plot-dot" style={{ left: `${x(at)}%`, top: `${y(sum[at])}%` }} />}
            {at !== undefined && compare && at < old.length && <i className="plot-dot old" style={{ left: `${x(at)}%`, top: `${y(old[at])}%` }} />}</>}
          {at !== undefined && <>{!daily && <i className="plot-at" style={{ left: `${x(at)}%` }} />}
            <div className="plot-tip" role="status" style={{ left: `${mid(at)}%`, '--side': phone && at > days.length * 0.35 && at < days.length * 0.65 ? '-50%' : at > days.length / 2 ? 'calc(-100% - 12px)' : '12px' } as CSSProperties}>
              <b>{Number(days[at].slice(8))} de {nameOf(month)}</b>
              {!daily && at < live && <p><i className="key" />até aqui<span>{M.brl(sum[at])}</span></p>}
              {!daily && compare && <p><i className="key old" />{nameOf(look.prevMonth)}<span>{M.brl(old[Math.min(at, old.length - 1)])}</span></p>}
              {perday[at].slice(0, 5).map(([k, v]) => <p key={k}><i className={`spot-dot m${moneyLook(k).tone}`} />{k}<span>{M.brl(v)}</span></p>)}
              {daily && !perday[at].length && <p>{at < live ? 'nenhum gasto' : 'ainda não chegou'}</p>}
            </div></>}
        </div>
        <div className="plot-x" aria-hidden="true">{days.map((d, i) => { const n = i + 1; return (n === 1 || n % 5 === 0) && <small key={d} className={look.current && n === live ? 'now' : ''} style={{ left: `${mid(i)}%` }}>{n}</small>; })}</div>
      </div>
      {!daily && compare && <p className="plot-keys"><span><i className="key" />{nameOf(month)}</span><span><i className="key old" />{nameOf(look.prevMonth)}</span></p>}
    </>}
  </>;
}

/* ---------- por categoria ---------- */
function Categories({ look, month }: { look: Look; month: string }) {
  const ui = useUi();
  const db = useDb();
  const s = useSettings();
  const due = dueIn(db, month);
  // No começo do mês ainda não há compra, mas a fatura já diz para onde vai o dinheiro.
  const [choice, setChoice] = useState<'buy' | 'due'>();
  const view = choice ?? (!look.list.length && due.length ? 'due' : 'buy'), list = view === 'due' ? due : look.list;
  // Os limites valem para o que foi comprado no mês.
  const budgets: Record<string, number> = view === 'due' ? {} : s.budgets;
  const { today } = useNow();
  const [open, setOpen] = useState<string>();
  const [edit, setEdit] = useState(false);
  const spent = M.byCategory(list), names = new Set(spent.map(([k]) => k));
  const cats = [...spent, ...Object.keys(budgets).filter((k) => budgets[k] && !names.has(k)).map((k): [string, number] => [k, 0])];
  const most = Math.max(1, ...spent.map(([, v]) => v));
  return (
    <Card title="Por categoria" action={<Button kind="text" aria-expanded={edit} onClick={() => setEdit(!edit)}>{edit ? 'pronto' : 'limites'}</Button>}>
      {edit && <Budgets />}
      <div className="cat-view"><Pick label="O que mostrar" value={view} options={[['buy', 'comprei no mês'], ['due', look.current ? 'vou pagar no mês' : 'paguei no mês']]} onPick={(v) => { setChoice(v); setOpen(undefined); }} /><Cash cents={list.reduce((n, x) => n + x.cents, 0)} /></div>
      {view === 'due' && list.length > 0 && <p className="fine cat-note">Contas de {nameOf(month)} e o que está na fatura que vence nele, mesmo comprado antes.</p>}
      {cats.length ? <ul className="cat-bars">{cats.map(([name, cents]) => {
        const cap = budgets[name], l = moneyLook(name), part = Math.max(0, cap ? cents / cap : cents / most), mine = open === name ? list.filter((s) => (s.money.category ?? 'Outros') === name) : [];
        return <li key={name} className={`m${l.tone} ${cap && cents > cap ? 'over' : ''}`}>
          <button type="button" className="cat-bar" aria-expanded={open === name} aria-label={`${name}: ${M.brl(cents)}${cap ? ` de ${M.brl(cap)}` : ''}. Ver as compras`} onClick={() => setOpen(open === name ? undefined : name)}>
            <Icon name={l.icon} /><span className="cat-track"><i style={{ width: `${Math.min(1, part) * 100}%` }} /><b>{name}</b>{cap ? <small>{cents > cap ? `passou ${M.brl(cents - cap)}` : pct(part)}</small> : null}</span>
            <span className="cat-cash"><b>{M.brl(cents)}</b>{cap ? <small>/ {round(cap)}</small> : null}</span></button>
          {open === name && (mine.length ? <ul className="rows cat-list">{name === 'Outros' && <li className="fine">Toque em uma compra para dizer do que ela é.</li>}{mine.map((s) => <li key={s.id} className="row"><button type="button" className="row-main" onClick={() => ui.money(s.money.id)}><b>{s.money.title}</b><small>{[relativeDay(s.date, today), s.label].filter(Boolean).join(' · ')}</small></button><Cash cents={s.cents} /></li>)}</ul> : <p className="fine cat-list">Nada gasto aqui em {nameOf(month)}.</p>)}
        </li>; })}</ul> : <p className="fine blank">{view === 'due' ? `Nada para pagar em ${monthName(month)}.` : `Nenhuma compra anotada em ${monthName(month)}.`}</p>}
    </Card>
  );
}
function Budgets() {
  const s = useSettings(), save = useSave();
  return <div className="stack tight cat-limits"><p className="fine">Opcional. Deixe vazio o que não quiser limitar.</p><div className="rewards">{[...s.spend, 'Outros'].map((k) => <label key={k} className="field"><b>{k}</b><MoneyInput optional label={`Limite de ${k}`} value={s.budgets[k]} onSave={(v) => { const next = { ...s.budgets }; if (v) next[k] = v; else delete next[k]; save({ budgets: next }); }} /></label>)}</div></div>;
}
function Recent({ look, month, onList }: { look: Look; month: string; onList: () => void }) {
  const ui = useUi();
  if (!look.list.length) return null;
  return (
    <Card title={look.current ? 'Últimas compras' : `Compras de ${nameOf(month)}`} action={<Button kind="text" onClick={onList}>ver tudo</Button>}>
      <ul className="rows buys">{look.list.slice(0, 7).map((s) => { const k = s.money.category ?? 'Outros'; return <li key={s.id} className="row"><small>{shortDay(s.date)}</small><button type="button" className="row-main" onClick={() => ui.money(s.money.id)}><b>{s.money.title}</b>{s.label && <small>{s.label}</small>}</button><span className={`cat-tag m${moneyLook(k).tone}`}><i />{k}</span><Cash cents={s.cents} /></li>; })}</ul>
    </Card>
  );
}

/* ---------- limite do mês ---------- */
const TICKS = 31;
/** Com limite, mostra o que ainda cabe. Sem limite, compara com o mês anterior. */
function Gauge({ look, month }: { look: Look; month: string }) {
  const { monthCap: cap } = useSettings();
  const { today } = useNow();
  const save = useSave();
  const [edit, setEdit] = useState(false);
  const base = cap ?? look.prevTotal, used = base > 0 ? Math.max(0, look.total / base) : 0, left = base - look.total, lit = Math.min(TICKS, Math.ceil(used * TICKS));
  const input = <div className="gauge-set"><MoneyInput optional label="Limite do mês" placeholder="2.000" value={cap} onSave={(v) => { save({ monthCap: v || undefined }, v ? 'Limite do mês guardado' : 'Limite retirado'); setEdit(false); }} /><small>{cap ? 'deixe vazio para tirar o limite' : 'quanto quer gastar por mês? é opcional'}</small></div>;
  return (
    <Card title={cap ? 'Limite do mês' : base > 0 ? `Ao lado de ${nameOf(look.prevMonth)}` : 'Limite do mês'} action={<Button kind="text" aria-expanded={edit} onClick={() => setEdit(!edit)}>{edit ? 'fechar' : cap ? 'mudar' : 'pôr limite'}</Button>}>
      {edit && input}
      <div className={`gauge ${cap && left < 0 ? 'over' : ''}`}>
        <svg viewBox="0 0 200 104" aria-hidden="true">{Array.from({ length: TICKS }, (_, i) => <line key={i} className={i < lit ? 'on' : ''} x1="14" x2="34" y1="100" y2="100" transform={`rotate(${(i / (TICKS - 1)) * 180} 100 100)`} />)}</svg>
        <p><small>{!base ? 'sem limite' : !cap ? 'gasto até aqui' : left >= 0 ? 'ainda cabem' : 'passou'}</small><Big cents={cap ? Math.abs(left) : look.total} /></p>
      </div>
      <p className="gauge-text">{cap ? left > 0 ? <>{look.current ? <>Dá <b>{M.brl(perDay(left, today))}</b> por dia até o fim do mês. </> : ''}O limite é {M.brl(cap)}.</> : left === 0 ? 'O limite foi usado inteiro.' : look.current ? 'Acontece. O limite recomeça no próximo mês.' : `O limite é ${M.brl(cap)}.`
        : base > 0 ? `${nameOf(look.prevMonth)} inteiro ficou em ${M.brl(base)}. Com um limite, aqui aparece quanto ainda cabe.` : `Com um limite, aqui aparece quanto ainda cabe em ${nameOf(month)}.`}</p>
    </Card>
  );
}

/* ---------- contas e assinaturas ---------- */
const Due = ({ title, note, cents, label, onToggle, onOpen, extra }: { title: string; note: string; cents: number; label: string; onToggle: () => void; onOpen: () => void; extra?: ReactNode }) => <li className="row"><Check on={false} label={label} onClick={onToggle} /><button type="button" className="row-main" onClick={onOpen}><b>{title}</b><small>{note}</small></button>{extra}<Cash cents={cents} /></li>;
function Dues({ onCards }: { onCards: () => void }) {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const { today } = useNow();
  const o = M.overview(db, today);
  const when = (d: Day) => (d < today ? `venceu ${relativeDay(d, today)}` : `vence ${relativeDay(d, today)}`);
  const line = (l: M.Line) => <Due key={l.key} title={l.money.title} note={l.money.flow === 'in' ? `previsto para ${relativeDay(l.date, today)}` : when(l.date)} cents={l.cents} label={`${l.money.flow === 'in' ? 'Recebi' : 'Paguei'} ${l.money.title}`} onToggle={() => store.run((d, c) => M.payLine(d, c, l), l.money.flow === 'in' ? 'Recebido' : 'Pago')} onOpen={() => ui.money(l.money.id)}
    extra={l.occ && l.date < today ? <Button kind="text" className="mini" aria-label={`Pular ${l.money.title} deste mês`} onClick={() => store.run((_, c) => M.skipLine(c, l), 'Pulado desta vez')}>pular</Button> : undefined} />;
  const pay = o.lines.filter((l) => l.money.flow === 'out'), get = o.lines.filter((l) => l.money.flow === 'in');
  return (
    <Card title="Contas do mês">
      {pay.length + o.bills.length + get.length > 0 ? <ul className="rows">
        {o.bills.map((b) => <Due key={b.key} title={`Fatura ${b.card.name}`} note={`${when(b.due)}${b.closed ? '' : ', ainda aberta'}`} cents={b.left} label={`Paguei a fatura ${b.card.name}`} onToggle={() => store.run((d, c) => M.payBill(d, c, b), 'Fatura paga')} onOpen={onCards} />)}
        {pay.map(line)}{get.map(line)}
      </ul> : <p className="fine">Nada pendente até o fim do mês.</p>}
    </Card>
  );
}
const OFTEN = { day: ['dia', 'dias'], week: ['semana', 'semanas'], month: ['mês', 'meses'], year: ['ano', 'anos'] } as const;
/** Tudo o que cobra sozinho, e quanto isso dá em um ano. */
function Subs() {
  const db = useDb();
  const ui = useUi();
  const { today } = useNow();
  const [every, setEvery] = useState(false);
  const list = subscriptions(db, today);
  if (!list.length) return null;
  const often = (s: (typeof list)[number]) => { const r = s.money.rule; if (!r) return 'parece cobrar todo mês'; const [one, many] = OFTEN[r.freq as keyof typeof OFTEN] ?? ['vez', 'vezes']; return r.every > 1 ? `a cada ${r.every} ${many}` : `${one === 'semana' ? 'toda' : 'todo'} ${one}`; };
  return (
    <Card title="Assinaturas e contas fixas" action={list.length > 4 && <Button kind="text" onClick={() => setEvery(!every)}>{every ? 'ver menos' : `ver as ${list.length}`}</Button>}>
      <ul className="rows">{(every ? list : list.slice(0, 4)).map((s) => <li key={s.money.id} className="row"><button type="button" className="row-main" onClick={() => ui.money(s.money.id)}><b>{s.money.title}</b><small>{often(s)} · {M.brl(s.year)} por ano</small></button><Cash cents={s.cents} /></li>)}
        <li className="row"><b className="grow">Em um ano</b><Cash cents={list.reduce((n, s) => n + s.year, 0)} /></li></ul>
    </Card>
  );
}
