import { useEffect, useState, type CSSProperties, type MouseEvent } from 'react';
import { addDays, niceTime, relativeDay, shortDay, weekday, WEEKDAYS, type Day } from '../core/dates';
import { eventsOn } from '../core/items';
import * as U from '../core/us';
import { useDb, useNow, useSettings } from '../app/store';
import { useUs } from '../app/us';
import { Button, Icon, Pick, Sheet, useNarrow } from '../ui/kit';
import { Folgas } from './Folgas';
import { useMe, usePatchUs } from './Us';
import { PlanSheet, type PlanDraft } from './UsJuntos';

const hour = (iso: string) => niceTime(U.local(iso).time);
const PARTS = { tarde: [12, 18], noite: [18, 24], tudo: [9, 24] } as const;
const FIRST = 8, LAST = 24;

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
  const [change, setChange] = useState<U.UsRow>();
  const now = new Date().toISOString(), theirs = U.of(items, 'busy').find((i) => !i.mine), spans = theirs?.data.spans ?? [];
  const until: Day = theirs ? theirs.data.until ?? addDays(U.local(theirs.updatedAt).day, 21) : today;
  const soon = (p: U.UsRow) => U.nextTime(p, now)?.[0] ?? p.data.start!;
  const plans = U.of(items, 'plan').filter((p) => p.data.start).sort((a, b) => soon(a).localeCompare(soon(b)));
  const open = plans.filter((p) => !p.data.off), next = open.filter((p) => !!U.nextTime(p, now)), past = plans.filter((p) => !next.includes(p)).reverse().slice(0, 20);
  const from = addDays(today, skip), days = Array.from({ length: span }, (_, i) => addDays(from, i));
  const own = U.busySpans(db, from, span), kept = new Set(plans.map((p) => U.keptId(p.id)));
  const pick = plans.find((p) => p.id === seen);
  const fresh = U.waiting(items, me, now).map((p) => p.updatedAt).sort().at(-1) ?? '';
  useEffect(() => { if (fresh > (mine?.plans ?? '')) patch({ plans: fresh }); }, [fresh, mine?.plans]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Onde um período cai na coluna do dia, em porcentagem. Nada se não aparece. */
  const place = (day: Day, a: string, b: string): CSSProperties | undefined => {
    const top = Date.parse(U.instant(day, '08:00')), all = (LAST - FIRST) * 3_600_000, x = Math.max(0, Date.parse(a) - top), y = Math.min(all, Date.parse(b) - top);
    return y > x ? { top: `${(x / all) * 100}%`, height: `${((y - x) / all) * 100}%` } : undefined;
  };
  const start = (e: MouseEvent<HTMLElement>, day: Day, low?: string, high?: string) => {
    const box = e.currentTarget.closest('.us-day')!.getBoundingClientRect(), half = 1_800_000;
    // Pelo teclado não há ponto tocado: vale o começo do espaço livre.
    let t = e.detail ? Date.parse(U.instant(day, '08:00')) + Math.floor(((e.clientY - box.top) / box.height) * (LAST - FIRST) * 2) * half : Date.parse(low ?? U.instant(day, '20:00'));
    const minutes = low && high ? Math.max(60, Math.min(120, Math.floor((Date.parse(high) - Date.parse(low)) / 3_600_000) * 60)) : 120;
    if (low && high) t = Math.max(Date.parse(low), Math.min(t, Date.parse(high) - minutes * 60_000));
    setDraft({ start: new Date(t).toISOString(), minutes });
  };
  const column = (day: Day) => {
    const free = theirs && day < until ? U.freeSpans([...own, ...spans], day, [...PARTS[part]], 60, now) : [];
    return <div key={day} className="us-day" data-off={day < today || undefined} onClick={(e) => { if (e.target === e.currentTarget) start(e, day); }}>
      {[addDays(day, -1), day].map((d) => { const w = U.workSpan(db, d), at = w && place(day, w[0], w[1]); return at && <span key={`w${d}`} className="us-own" style={at}>Trabalho</span>; })}
      {eventsOn(db, day, true).filter((e) => !kept.has(e.id) && (e.time || e.block)).map((e) => {
        const a = U.instant(day, e.time ?? '00:00'), b = !e.time ? U.instant(addDays(day, 1), '00:00') : e.endTime && e.endTime > e.time ? U.instant(day, e.endTime) : new Date(Date.parse(a) + 3_600_000).toISOString(), at = place(day, a, b);
        return at && <span key={e.id} className="us-own" style={at} title={`${e.title}, só você vê o nome`}>{e.title}</span>;
      })}
      {spans.map(([a, b]) => { const at = place(day, a, b); return at && <span key={a} className="us-their" style={at}><span className="sr">{name}: das {hour(a)} às {hour(b)} sem horário livre</span></span>; })}
      {free.map(([a, b]) => { const at = place(day, a, b); return at && <button type="button" key={a} className="us-free" style={at} aria-label={`Combinar algo: livre para os dois, ${relativeDay(day, today)}, das ${hour(a)} às ${hour(b)}`} onClick={(e) => start(e, day, a, b)}>{hour(a)} às {hour(b)}</button>; })}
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

  return <>
    <section className="card us-cal" aria-label="Calendário dos dois">
      <header>
        <div className="us-move"><button type="button" className="icon-btn" aria-label="Dias anteriores" disabled={skip <= 0} onClick={() => setSkip(Math.max(0, skip - span))}><Icon name="antes" /></button><b>{shortDay(days[0])} a {shortDay(days[span - 1])}</b><button type="button" className="icon-btn" aria-label="Próximos dias" disabled={skip + span * 2 > U.AHEAD + 6} onClick={() => setSkip(skip + span)}><Icon name="depois" /></button>{skip > 0 && <Button kind="text" className="mini" onClick={() => setSkip(0)}>hoje</Button>}</div>
        <Pick label="Parte do dia" value={part} options={[['tarde', 'Tarde'], ['noite', 'Noite'], ['tudo', 'Qualquer hora']]} onPick={(p) => setPart(p ?? 'tudo')} />
        <Button kind="main" onClick={() => setDraft({})}>Combinar algo</Button>
      </header>
      <p className="us-key"><span><i className="us-own" />Você</span><span><i className="us-their" />{name}</span>{theirs && <span><i className="us-free" />Livre para os dois</span>}</p>
      <div className="us-week" style={{ '--days': span } as CSSProperties}>
        <span />{days.map((d) => <b key={d} className={d === today ? 'now' : ''}><small>{WEEKDAYS[weekday(d)].slice(0, 3).toLowerCase()}</small> {Number(d.slice(8))}</b>)}
        <div className="us-hours" aria-hidden="true">{[8, 11, 14, 17, 20, 23].map((h) => <small key={h} style={{ top: `${((h - FIRST) / (LAST - FIRST)) * 100}%` }}>{h}h</small>)}</div>{days.map(column)}
      </div>
      {work && <div className="actions quiet"><Button kind="text" onClick={() => setOff(true)}>Folgas e feriados</Button></div>}
      {!mine?.busy && <div className="note us-ask"><span>Para {name} também ver quando dá, abra os seus horários ocupados. Vai só o início e o fim.</span><Button onClick={() => { patch({ busy: true }); void us.sync(); }}>Abrir os meus</Button></div>}
      {!theirs ? <p className="fine">Os espaços livres para os dois aparecem quando {name} abrir os horários ocupados, nesta mesma página.</p>
        : days[span - 1] >= until ? <p className="fine">Os horários de {name} vão até {shortDay(addDays(until, -1))} por enquanto.</p> : <p className="fine">Toque em um espaço livre para combinar. Os horários estão no seu fuso, e {name} vê só "ocupado".</p>}
    </section>
    {next.length > 0 && <section><h2 className="part">Combinados e propostas</h2><ul className="us-plans">{next.map(line)}</ul></section>}
    {past.length > 0 && <details><summary>Já passaram ou foram cancelados</summary><ul className="us-plans">{past.map(line)}</ul></details>}
    {off && <Sheet title="Folgas e feriados" onClose={() => setOff(false)}><p className="fine">Nestes dias o seu trabalho não conta como horário ocupado.</p><Folgas /></Sheet>}
    {pick && <Sheet title="Plano" onClose={() => setSeen(undefined)}><ul className="us-plans">{line(pick)}</ul></Sheet>}
    {(draft || change) && <PlanSheet key={change?.id ?? draft?.start} draft={draft} plan={change} onClose={() => { setDraft(undefined); setChange(undefined); }} />}
  </>;
}
