import { useEffect, useState, type CSSProperties, type MouseEvent } from 'react';
import { addDays, niceTime, relativeDay, shortDay, weekday, WEEKDAYS, type Day } from '../core/dates';
import { frequent, itemsOn, notDone } from '../core/items';
import * as U from '../core/us';
import { useDb, useNow, useSettings } from '../app/store';
import { useUi } from '../app/ui';
import { useUs } from '../app/us';
import { Button, Icon, Pick, Sheet, useNarrow } from '../ui/kit';
import { Folgas } from './Folgas';
import { Face, useMe, usePatchUs } from './Us';
import { PlanSheet, type PlanDraft } from './UsJuntos';

const hour = (iso: string) => niceTime(U.local(iso).time);
const PARTS = { tarde: [12, 18], noite: [18, 24], tudo: [9, 24] } as const;
const LAST = 24, SHOWN = 2;

/** As duas agendas em um calendário só. Da outra conta chegam apenas início e fim. */
export function Planos() {
  const { items, name, us } = useUs();
  const db = useDb();
  const me = useMe();
  const { today } = useNow();
  const { us: mine, work } = useSettings();
  const [off, setOff] = useState(false);
  const patch = usePatchUs();
  const span = useNarrow() ? 3 : 7;
  const [skip, setSkip] = useState(0);
  const [part, setPart] = useState<keyof typeof PARTS>('tudo');
  const [draft, setDraft] = useState<PlanDraft>();
  const [seen, setSeen] = useState<string>();
  const [more, setMore] = useState<Day>();
  const ui = useUi();
  const [change, setChange] = useState<U.UsRow>();
  const now = new Date().toISOString(), theirs = U.of(items, 'busy').find((i) => !i.mine), spans = theirs?.data.spans ?? [];
  const until: Day = theirs ? theirs.data.until ?? addDays(U.local(theirs.updatedAt).day, 21) : today;
  const soon = (p: U.UsRow) => U.nextTime(p, now)?.[0] ?? p.data.start!;
  const plans = U.of(items, 'plan').filter((p) => p.data.start).sort((a, b) => soon(a).localeCompare(soon(b)));
  const open = plans.filter((p) => !p.data.off), next = open.filter((p) => !!U.nextTime(p, now)), past = plans.filter((p) => !next.includes(p)).reverse().slice(0, 20);
  const from = addDays(today, skip), days = Array.from({ length: span }, (_, i) => addDays(from, i));
  const kept = new Set(plans.map((p) => U.keptId(p.id))), blocks = Array.from({ length: span + 1 }, (_, i) => U.blocksOn(db, addDays(from, i - 1)).filter((b) => !kept.has(b.id)));
  const best = theirs ? U.bestSpans([...U.busySpans(db, today, 21), ...spans], today, until < addDays(today, 21) ? until : addDays(today, 21), [...PARTS[part]], now) : [];
  const own = U.busySpans(db, from, span), asks = U.waiting(items, me, now), rest = next.filter((p) => !asks.includes(p));
  // O dia começa às 8h, ou antes se alguém já tem algo mais cedo.
  const early = [...blocks.slice(1).flat().map((b) => b.start), ...spans.map(([a]) => a), ...open.flatMap((p) => U.timesIn(p, U.instant(from, '00:00'), U.instant(addDays(from, span), '00:00')).map(([a]) => a))].map(U.local).filter((l) => days.includes(l.day) && l.time > '00:00').map((l) => Number(l.time.slice(0, 2)));
  const FIRST = Math.min(8, ...early), opens = `${String(FIRST).padStart(2, '0')}:00`;
  /** Tarefas do dia que ainda não têm hora: aparecem no alto, mas não prendem horário. As de todo dia ficam por último. */
  const loose = days.map((d) => notDone(itemsOn(db, d)).filter((i) => !i.time).sort((a, b) => Number(frequent(a.task)) - Number(frequent(b.task))));
  const pick = plans.find((p) => p.id === seen);
  const fresh = U.waiting(items, me, now).map((p) => p.updatedAt).sort().at(-1) ?? '';
  useEffect(() => { if (fresh > (mine?.plans ?? '')) patch({ plans: fresh }); }, [fresh, mine?.plans]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Onde um período cai na coluna do dia, em porcentagem. Nada se não aparece. */
  const place = (day: Day, a: string, b: string): CSSProperties | undefined => {
    const top = Date.parse(U.instant(day, opens)), all = (LAST - FIRST) * 3_600_000, x = Math.max(0, Date.parse(a) - top), y = Math.min(all, Date.parse(b) - top);
    return y > x ? { top: `${(x / all) * 100}%`, height: `${((y - x) / all) * 100}%` } : undefined;
  };
  const start = (e: MouseEvent<HTMLElement>, day: Day, low?: string, high?: string) => {
    const box = e.currentTarget.closest('.us-day')!.getBoundingClientRect(), half = 1_800_000;
    // Pelo teclado não há ponto tocado: vale o começo do espaço livre.
    let t = e.detail ? Date.parse(U.instant(day, opens)) + Math.floor(((e.clientY - box.top) / box.height) * (LAST - FIRST) * 2) * half : Date.parse(low ?? U.instant(day, '20:00'));
    const minutes = low && high ? Math.max(60, Math.min(120, Math.floor((Date.parse(high) - Date.parse(low)) / 3_600_000) * 60)) : 120;
    if (low && high) t = Math.max(Date.parse(low), Math.min(t, Date.parse(high) - minutes * 60_000));
    setDraft({ start: new Date(t).toISOString(), minutes });
  };
  const column = (day: Day, n: number) => {
    const mineOn = [...blocks[n], ...blocks[n + 1]];
    const free = theirs && day < until ? U.freeSpans([...own, ...spans], day, [...PARTS[part]], 60, now) : [];
    return <div key={day} className="us-day" data-off={day < today || undefined} onClick={(e) => { if (e.target === e.currentTarget) start(e, day); }}>
      {mineOn.filter((b) => b.type === 'work').map((b) => { const at = place(day, b.start, b.end); return at && <span key={b.key} className="us-own us-work" style={at}>{b.title}</span>; })}
      {U.lanes(mineOn.filter((b) => b.type !== 'work')).map((b) => {
        const at = place(day, b.start, b.end);
        return at && <button type="button" key={b.key} className="us-own" data-type={b.type} data-done={b.done || undefined} style={{ ...at, '--lane': b.lane, '--of': b.of } as CSSProperties} aria-label={`${b.title}, ${hour(b.start)} às ${hour(b.end)}, só você vê o nome`} title={`${b.title}, ${hour(b.start)} às ${hour(b.end)}`} onClick={() => (b.type === 'task' ? ui.task(b.id) : ui.event(b.id))}>{b.title}</button>;
      })}
      {spans.map(([a, b]) => { const at = place(day, a, b); return at && <span key={a} className="us-their" style={at}><span className="sr">{name}: das {hour(a)} às {hour(b)} sem horário livre</span></span>; })}
      {free.map(([a, b]) => { const at = place(day, a, b); return at && <button type="button" key={a} className="us-free" style={at} aria-label={`Combinar algo: livre para os dois, ${relativeDay(day, today)}, das ${hour(a)} às ${hour(b)}`} onClick={(e) => start(e, day, a, b)}>{hour(a)} às {hour(b)}</button>; })}
      {day === today && place(day, now, new Date(Date.parse(now) + 60_000).toISOString()) && <i className="us-now" aria-hidden="true" style={{ top: place(day, now, new Date(Date.parse(now) + 60_000).toISOString())!.top }} />}
      {open.flatMap((p) => U.timesIn(p, U.instant(day, '00:00'), U.instant(addDays(day, 1), '00:00')).map((t) => ({ p, t }))).map(({ p, t }) => { const at = place(day, ...t); return at && <button type="button" key={p.id} className="us-date" data-yes={U.agreed(items, p) || undefined} style={at} onClick={() => setSeen(p.id)}><b>{p.data.title}</b><small>{hour(t[0])}</small></button>; })}
    </div>;
  };

  const answer = (p: U.UsRow, yes: boolean) => us.put('answer', { yes, start: p.data.start }, { parent: p.id }, `answer:${p.id}:${me}`);
  const line = (p: U.UsRow) => {
    const { data } = p, time = U.nextTime(p, now), at = U.local(time?.[0] ?? data.start!), routine = !!data.weekly && data.start! < now, byMe = data.by === me, ok = U.agreed(items, p), said = U.of(items, 'answer', p.id).find((a) => a.id !== `answer:${p.id}:${data.by}` && a.data.start === data.start), old = !next.includes(p);
    return <li key={p.id} className="card us-plan"><div className="us-when" aria-hidden="true"><small>{WEEKDAYS[weekday(at.day)].slice(0, 3).toLowerCase()}</small><b>{Number(at.day.slice(8))}</b></div><div className="grow"><b>{data.title}</b><span>{data.weekly && !old ? `Toda semana, ${WEEKDAYS[weekday(at.day)].toLowerCase()}. Próxima: ` : ''}{relativeDay(at.day, today)}, {hour(data.start!)}{data.end ? ` às ${hour(data.end)}` : ''}</span>{data.note && <small>{data.note}</small>}
      <small>{data.off ? 'Cancelado' : ok ? 'Combinado, está nas duas agendas' : said ? (byMe ? `Não dá para ${name} neste horário` : 'Você disse que não dá') : byMe ? `Esperando ${name}` : `${name} propôs`}</small></div>
      <div className="actions">{data.link && !old && <a className="btn plain" href={data.link} target="_blank" rel="noreferrer noopener">Abrir a sala</a>}
        {!old && !byMe && !ok && <><Button kind="main" onClick={() => answer(p, true)}>Topo</Button>{!said && <Button onClick={() => answer(p, false)}>Não dá</Button>}</>}
        {!old && <Button kind="text" onClick={() => { setSeen(undefined); setChange(p); }}>{ok || byMe ? 'mudar' : 'outro horário'}</Button>}
        {!old && ok && data.weekly && time && <Button kind="text" onClick={() => { setSeen(undefined); us.edit(p, { skips: [...(data.skips ?? []), time[0]].slice(-60) }); }}>pular esta vez</Button>}
        {!old && <Button kind="text" onClick={() => { setSeen(undefined); us.edit(p, routine && ok ? { until: now } : { off: true }); }}>{data.weekly ? 'parar de repetir' : 'cancelar'}</Button>}
        {data.off && (data.end ?? '') >= now && <Button kind="text" onClick={() => us.edit(p, { off: undefined })}>voltar com o plano</Button>}</div></li>;
  };

  const long = ([a, b]: [string, string]) => { const h = Math.floor((Date.parse(b) - Date.parse(a)) / 1_800_000) / 2; return `${String(h).replace('.', ',')} h livres`; };
  const hours = Array.from({ length: LAST - FIRST }, (_, i) => FIRST + i).filter((h) => (h - FIRST) % (span < 7 ? 2 : 3) === 0);
  return <>
    {asks.length > 0 && <section><h2 className="part">Esperando você responder</h2><ul className="us-plans">{asks.map(line)}</ul></section>}
    <section className="card us-best" aria-label="Quando dá para os dois">
      <header><h2><Face mine /><Face mine={false} />Quando dá para os dois</h2>
        <Pick label="Parte do dia" value={part} options={[['tarde', 'Tarde'], ['noite', 'Noite'], ['tudo', 'Qualquer hora']]} onPick={(p) => setPart(p ?? 'tudo')} />
        <Button kind="main" onClick={() => setDraft({})}>Combinar algo</Button></header>
      {best.length > 0 && <ul>{best.map((b) => { const at = U.local(b[0]); return <li key={b[0]}><button type="button" onClick={() => setDraft({ start: b[0], minutes: 120 })}><span className="us-when"><small>{WEEKDAYS[weekday(at.day)].slice(0, 3)}</small><b>{Number(at.day.slice(8))}</b></span><span><b>{hour(b[0])} às {hour(b[1])}</b><small>{relativeDay(at.day, today)}, {long(b)}</small></span></button></li>; })}</ul>}
      {!theirs ? <p className="fine">Os espaços livres para os dois aparecem quando {name} abrir os horários ocupados, nesta mesma página.</p> : !best.length && <p className="fine">Nenhum espaço de 2 horas livre para os dois nas próximas semanas. Tente outra parte do dia.</p>}
      {!mine?.busy && <div className="note us-ask"><span>Para {name} também ver quando dá, abra os seus horários ocupados. Vai só o início e o fim.</span><Button onClick={() => { patch({ busy: true }); void us.sync(); }}>Abrir os meus</Button></div>}
    </section>
    <section className="card us-cal" aria-label="Calendário dos dois">
      <header>
        <div className="us-move"><button type="button" className="icon-btn" aria-label="Dias anteriores" disabled={skip <= 0} onClick={() => setSkip(Math.max(0, skip - span))}><Icon name="antes" /></button><b>{shortDay(days[0])} a {shortDay(days[span - 1])}</b><button type="button" className="icon-btn" aria-label="Próximos dias" disabled={skip + span * 2 > U.AHEAD + 6} onClick={() => setSkip(skip + span)}><Icon name="depois" /></button>{skip > 0 && <Button kind="text" className="mini" onClick={() => setSkip(0)}>hoje</Button>}</div>
        <p className="us-key"><span><i className="us-own" />Você</span><span><i className="us-their" />{name}</span>{theirs && <span><i className="us-free" />Livre para os dois</span>}</p>
      </header>
      <div className="us-week" style={{ '--days': span, '--hours': LAST - FIRST } as CSSProperties}>
        <span />{days.map((d) => <b key={d} className={d === today ? 'now' : ''}><small>{WEEKDAYS[weekday(d)].slice(0, 3).toLowerCase()}</small> {Number(d.slice(8))}</b>)}
        {loose.some((l) => l.length) && <><small className="us-loose-name">sem hora</small>{loose.map((list, n) => <div key={days[n]} className="us-loose">{list.slice(0, list.length > SHOWN + 1 ? SHOWN : SHOWN + 1).map((i) => <button type="button" key={i.key} title={i.task.title} onClick={() => ui.task(i.key)}>{i.task.title}</button>)}{list.length > SHOWN + 1 && <button type="button" className="more" aria-label={`Ver as ${list.length} tarefas sem hora, ${relativeDay(days[n], today)}`} onClick={() => setMore(days[n])}>mais {list.length - SHOWN}</button>}</div>)}</>}
        <div className="us-hours" aria-hidden="true">{hours.map((h) => <small key={h} style={{ top: `${((h - FIRST) / (LAST - FIRST)) * 100}%` }}>{h}h</small>)}</div>{days.map(column)}
      </div>
      <p className="fine">{theirs && days[span - 1] >= until ? `Os horários de ${name} vão até ${shortDay(addDays(until, -1))} por enquanto. ` : ''}{loose.some((l) => l.length) ? 'Tarefa sem hora não prende o horário: toque nela para escolher uma. ' : ''}{name} vê só "ocupado", sem o nome.</p>
      {work && <div className="actions quiet"><Button kind="text" onClick={() => setOff(true)}>Folgas e feriados</Button></div>}
    </section>
    {rest.length > 0 && <section><h2 className="part">Combinados e propostas</h2><ul className="us-plans">{rest.map(line)}</ul></section>}
    {past.length > 0 && <details><summary>Já passaram ou foram cancelados</summary><ul className="us-plans">{past.map(line)}</ul></details>}
    {off && <Sheet title="Folgas e feriados" onClose={() => setOff(false)}><p className="fine">Nestes dias o seu trabalho não conta como horário ocupado.</p><Folgas /></Sheet>}
    {more && <Sheet title={`Sem hora, ${relativeDay(more, today)}`} onClose={() => setMore(undefined)}><p className="fine">Toque em uma tarefa e escolha a hora para ela ocupar lugar no calendário.</p><div className="us-loose all">{loose[days.indexOf(more)]?.map((i) => <button type="button" key={i.key} onClick={() => { setMore(undefined); ui.task(i.key); }}>{i.task.title}</button>)}</div></Sheet>}
    {pick && <Sheet title="Plano" onClose={() => setSeen(undefined)}><ul className="us-plans">{line(pick)}</ul></Sheet>}
    {(draft || change) && <PlanSheet key={change?.id ?? draft?.start} draft={draft} plan={change} onClose={() => { setDraft(undefined); setChange(undefined); }} />}
  </>;
}
