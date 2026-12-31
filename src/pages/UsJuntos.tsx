import { useEffect, useState, type FormEvent } from 'react';
import * as A from '../core/actions';
import { addDays, longDay, MONTHS, niceTime, relativeDay } from '../core/dates';
import { active, newMedia, setAt, shelfOf, SHELVES, unitOf } from '../core/library';
import { safeUrl } from '../core/widgets';
import { all, type Media } from '../core/model';
import * as U from '../core/us';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { useUs } from '../app/us';
import { Button, Card, Check, DateInput, Empty, Field, Pick, Ring, Sheet, Toggle } from '../ui/kit';
import { Cover } from './Biblioteca';
import { Bar } from './moneyparts';
import { CardView } from './Mandar';
import { Photo, useMe, usePatchUs, useWhen } from './Us';

const hour = (iso: string) => niceTime(U.local(iso).time);
export interface PlanDraft { title?: string; start?: string; minutes?: number; link?: string; note?: string }

/** Combinar algo online. A outra pessoa aceita, e aí entra na agenda das duas contas. */
export function PlanSheet({ draft, plan, onClose }: { draft?: PlanDraft; plan?: U.UsRow; onClose: () => void }) {
  const { us, items, name } = useUs();
  const db = useDb();
  const store = useStore();
  const me = useMe();
  const { today } = useNow();
  const s = useSettings();
  const patch = usePatchUs();
  const first = plan?.data.start ?? draft?.start, at = first ? U.local(first) : undefined;
  const [title, setTitle] = useState(plan?.data.title ?? draft?.title ?? '');
  const [day, setDay] = useState(at?.day ?? '');
  const [time, setTime] = useState(at?.time ?? '');
  const [minutes, setMinutes] = useState(plan?.data.minutes ?? draft?.minutes ?? 120);
  const [link, setLink] = useState(plan?.data.link ?? draft?.link ?? '');
  const [note, setNote] = useState(plan?.data.note ?? draft?.note ?? '');
  const [find, setFind] = useState(false);
  const [part, setPart] = useState<'day' | 'night'>();
  const theirs = U.of(items, 'busy').find((i) => !i.mine)?.data.spans;
  const slots = find ? U.freeSlots(U.join([...U.busySpans(db, today, 14), ...(theirs ?? [])]), today, 14, minutes, new Date().toISOString(), part) : [];
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !day || !time) return;
    const start = U.instant(day, time), moved = !plan || plan.data.start !== start;
    const data: U.Data = { title: title.trim(), start, end: new Date(Date.parse(start) + minutes * 60_000).toISOString(), minutes, link: safeUrl(link), note: note.trim() || undefined, by: moved ? me : plan!.data.by, off: undefined };
    if (plan) us.edit(plan, data); else us.put('plan', data);
    store.say(moved ? `${name} vai poder aceitar` : 'Plano atualizado');
    onClose();
  };
  return <Sheet title={plan ? 'Mudar o plano' : 'Combinar algo'} onClose={onClose}><form className="stack" onSubmit={send}>
    <Field label="O quê">{(x) => <input id={x} required maxLength={120} placeholder="Filme por chamada, jogo, live" value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
    <Field label="Quanto tempo">{() => <Pick label="Quanto tempo" value={minutes} options={[[60, '1 h'], [120, '2 h'], [180, '3 h'], [240, '4 h']]} onPick={(m) => setMinutes(m ?? 120)} />}</Field>
    <div className="two"><Field label="Dia">{(x) => <DateInput id={x} required value={day} onPick={setDay} />}</Field><Field label="Hora" hint="No seu fuso">{(x) => <input id={x} type="time" required value={time} onChange={(e) => setTime(e.target.value)} />}</Field></div>
    <Button aria-expanded={find} onClick={() => setFind(!find)}>Achar um horário</Button>
    {find && <div className="note stack tight">
      <Pick label="Parte do dia" clearable value={part} options={[['day', 'De dia'], ['night', 'De noite']]} onPick={setPart} />
      <div className="pick us-slots" role="group" aria-label="Horários livres">{slots.map((x) => { const l = U.local(x); return <button type="button" key={x} aria-pressed={l.day === day && l.time === time} onClick={() => { setDay(l.day); setTime(l.time); }}>{relativeDay(l.day, today)}, {niceTime(l.time)}</button>; })}</div>
      {!slots.length && <p className="fine">Nenhum espaço desse tamanho nas próximas duas semanas.</p>}
      <p className="fine">{theirs ? `Livre para as duas contas, no seu fuso.` : `Só com a sua agenda. ${name} ainda não abriu os horários ocupados.`}</p>
      {!s.us?.busy && <Button kind="text" onClick={() => { patch({ busy: true }); void us.sync(); }}>Abrir meus horários ocupados, só início e fim</Button>}
    </div>}
    <Field label="Link da chamada ou da sala">{(x) => <input id={x} inputMode="url" placeholder="Opcional" value={link} onChange={(e) => setLink(e.target.value)} />}</Field>
    <Field label="Detalhes">{(x) => <input id={x} maxLength={500} placeholder="Opcional" value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
    <div className="actions"><Button kind="main" type="submit">{plan ? 'Guardar' : 'Propor'}</Button></div>
  </form></Sheet>;
}
/** Convite para ver junto, a partir de um compromisso ou evento. */
export function VerJunto({ draft }: { draft: PlanDraft }) {
  const { state } = useUs();
  const [open, set] = useState(false);
  return state === 'on' ? <><Button onClick={() => set(true)}>Vamos ver juntos?</Button>{open && <PlanSheet draft={draft} onClose={() => set(false)} />}</> : null;
}

export function Planos() {
  const { items, us, name } = useUs();
  const me = useMe();
  const { today } = useNow();
  const [sheet, setSheet] = useState<U.UsRow | 'new'>();
  const now = new Date().toISOString(), plans = U.of(items, 'plan').filter((p) => p.data.start).sort((a, b) => a.data.start!.localeCompare(b.data.start!));
  const next = plans.filter((p) => (p.data.end ?? p.data.start!) >= now && !p.data.off), past = plans.filter((p) => !next.includes(p)).reverse().slice(0, 20);
  const answer = (p: U.UsRow, yes: boolean) => us.put('answer', { yes, start: p.data.start }, { parent: p.id }, `answer:${p.id}:${me}`);
  const line = (p: U.UsRow) => {
    const { data } = p, at = U.local(data.start!), mine = data.by === me, ok = U.agreed(items, p), said = U.of(items, 'answer', p.id).find((a) => a.id !== `answer:${p.id}:${data.by}` && a.data.start === data.start), old = !next.includes(p);
    return <li key={p.id} className="us-plan"><div className="grow"><b>{data.title}</b><span>{relativeDay(at.day, today)}, {hour(data.start!)}{data.end ? ` às ${hour(data.end)}` : ''}</span>{data.note && <small>{data.note}</small>}
      <small>{data.off ? 'Cancelado' : ok ? 'Combinado, está nas duas agendas' : said ? (mine ? `Não dá para ${name} neste horário` : 'Você disse que não dá') : mine ? `Esperando ${name}` : `${name} propôs`}</small></div>
      <div className="actions">{data.link && !old && <a className="btn plain" href={data.link} target="_blank" rel="noreferrer noopener">Abrir a sala</a>}
        {!old && !mine && !ok && <><Button kind="main" onClick={() => answer(p, true)}>Topo</Button>{!said && <Button onClick={() => answer(p, false)}>Não dá</Button>}</>}
        {!old && <Button kind="text" onClick={() => setSheet(p)}>{ok || mine ? 'mudar' : 'outro horário'}</Button>}
        {!old && <Button kind="text" onClick={() => us.edit(p, { off: true })}>cancelar</Button>}
        {data.off && (data.end ?? '') >= now && <Button kind="text" onClick={() => us.edit(p, { off: undefined })}>voltar com o plano</Button>}</div></li>;
  };
  return <div className="us-col">
    <div className="actions"><Button kind="main" onClick={() => setSheet('new')}>Combinar algo</Button></div>
    {next.length ? <ul className="rows">{next.map(line)}</ul> : <Empty icon="agenda">Nada combinado. Vale filme por chamada, jogo, estudo ou live.</Empty>}
    {past.length > 0 && <details><summary>Já passaram ou foram cancelados</summary><ul className="rows">{past.map(line)}</ul></details>}
    {sheet && <PlanSheet plan={sheet === 'new' ? undefined : sheet} onClose={() => setSheet(undefined)} />}
  </div>;
}

export function Listas() {
  const { items, us } = useUs();
  const [list, setList] = useState(U.LISTS[0]);
  const [text, set] = useState('');
  const [drawn, setDrawn] = useState<string>();
  const every = U.of(items, 'item').filter((i) => i.data.list === list), open = every.filter((i) => !i.data.done), done = every.filter((i) => i.data.done);
  const add = (e: FormEvent) => { e.preventDefault(); if (!text.trim()) return; us.put('item', { list, title: text.trim().slice(0, 200) }); set(''); };
  const draw = () => { const pool = open.length > 1 ? open.filter((i) => i.id !== drawn) : open; setDrawn(pool[Math.floor(Math.random() * pool.length)]?.id); };
  const row = (i: U.UsRow) => <li key={i.id} className={`row ${i.data.done ? 'done' : ''}`}><Check on={!!i.data.done} label={`Marcar ${i.data.title}`} onClick={() => us.edit(i, { done: !i.data.done })} /><b className="grow">{i.data.title}</b><Button kind="text" className="mini" aria-label={`Tirar ${i.data.title}`} onClick={() => us.remove(i, 'Tirado da lista')}>×</Button></li>;
  const won = open.find((i) => i.id === drawn);
  return <div className="us-col">
    <Pick label="Lista" value={list} options={U.LISTS.map((l) => [l, l] as const)} onPick={(l) => { setList(l ?? U.LISTS[0]); setDrawn(undefined); }} />
    <form className="quick solo" onSubmit={add}><span aria-hidden="true">+</span><input aria-label={`Novo em ${list}`} placeholder={`Novo em ${list}`} enterKeyHint="done" value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <Button kind="main" type="submit">Pôr</Button>}</form>
    <ul className="rows">{open.map(row)}</ul>
    {open.length > 1 && <div className="actions"><Button onClick={draw}>{won ? 'Sortear outro' : 'Sortear um'}</Button></div>}
    <p aria-live="polite">{won && <>Saiu: <b>{won.data.title}</b></>}</p>
    {done.length > 0 && <details><summary>Já fizemos ({done.length})</summary><ul className="rows">{done.map(row)}</ul></details>}
  </div>;
}

export function Juntos() {
  return <div className="us-col"><FocusTogether /><Watching /><Sums /><Vouchers /></div>;
}
/** Ver e ler juntos: cada um no próprio ritmo, comentários só para quem já chegou lá. */
function Watching() {
  const { items, us } = useUs();
  const [adding, setAdding] = useState(false);
  const list = U.of(items, 'watch').reverse();
  return <Card title="Ver e ler juntos" action={<Button kind="text" onClick={() => setAdding(true)}>+ começar algo</Button>}>
    {list.length ? <ul className="rows">{list.map((w) => <Watch key={w.id} w={w} />)}</ul> : <p className="fine">Uma série, um livro ou uma fanfic, cada um no próprio ritmo. Comentário só abre para quem já chegou lá.</p>}
    {adding && <StartWatch onClose={() => setAdding(false)} onPut={(d) => us.put('watch', d)} />}
  </Card>;
}
function StartWatch({ onClose, onPut }: { onClose: () => void; onPut: (d: U.Data) => U.UsRow }) {
  const db = useDb();
  const store = useStore();
  const [title, set] = useState('');
  const [shelf, setShelf] = useState('show');
  const mine = all(db, 'media').filter((m) => ['show', 'fic', 'book'].includes(m.shelf) && !m.together && (active(m) || m.status === 'want')).sort((a, b) => Number(active(b)) - Number(active(a))).slice(0, 8);
  const go = (m: Media | undefined, name: string, s: string) => {
    const w = onPut({ title: name, shelf: s, unit: m ? unitOf(m) : shelfOf(s).unit, target: m?.total });
    store.run((_, c) => [m ? { ...m, together: w.id } : newMedia(c, s, name, { together: w.id, status: 'doing', startedOn: c.today })]);
    onClose();
  };
  return <Sheet title="Começar algo juntos" onClose={onClose}><div className="stack">
    {mine.length > 0 && <Field label="Da sua biblioteca">{() => <ul className="rows">{mine.map((m) => <li key={m.id} className="row"><Cover m={m} /><button type="button" className="row-main" onClick={() => go(m, m.title, m.shelf)}><b>{m.title}</b><small>{shelfOf(m.shelf).one}</small></button></li>)}</ul>}</Field>}
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (title.trim()) go(undefined, title.trim(), shelf); }}>
      <Field label="Ou algo novo">{(x) => <input id={x} maxLength={200} value={title} onChange={(e) => set(e.target.value)} />}</Field>
      <Pick label="Tipo" value={shelf} options={SHELVES.filter((s) => ['show', 'fic', 'book'].includes(s.id)).map((s) => [s.id, s.one] as const)} onPick={(v) => setShelf(v ?? 'show')} />
      <div className="actions"><Button kind="main" type="submit" disabled={!title.trim()}>Começar</Button></div></form>
  </div></Sheet>;
}
function Watch({ w }: { w: U.UsRow }) {
  const { items, locked, us, name } = useUs();
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const [open, set] = useState(false);
  const [text, setText] = useState('');
  const m = all(db, 'media').find((x) => x.together === w.id);
  const steps = U.of(items, 'progress', w.id), other = steps.find((p) => !p.mine), mine = m ? U.epOf(m) : undefined;
  const unit = w.data.unit ?? 'episódios', notes = U.of(items, 'note', w.id).sort((a, b) => (a.ep ?? 0) - (b.ep ?? 0)), shut = locked.filter((l) => l.kind === 'note' && l.parent === w.id);
  const follow = () => store.run((d, c) => {
    const same = all(d, 'media').find((x) => !x.together && x.shelf === w.data.shelf && x.title.trim().toLocaleLowerCase('pt-BR') === w.data.title!.trim().toLocaleLowerCase('pt-BR'));
    return [same ? { ...same, together: w.id } : newMedia(c, w.data.shelf ?? 'show', w.data.title!, { together: w.id, status: 'doing', startedOn: c.today, total: w.data.target, unit })];
  }, 'Também está na sua biblioteca');
  const step = unit === 'páginas' ? 10 : 1;
  const say = (e: FormEvent) => { e.preventDefault(); if (!text.trim()) return; us.put('note', { text: text.trim() }, { parent: w.id, ep: mine }); setText(''); };
  const end = () => { us.remove(w, 'Tirado do us. A biblioteca continua igual'); if (m) store.run(() => [{ ...m, together: undefined }]); };
  return <li className="us-watch"><div className="us-line"><button type="button" className="row-main" aria-expanded={open} onClick={() => set(!open)}><b>{w.data.title}</b><small>{[mine !== undefined && `você: ${U.epName(mine, unit)}`, other && `${name}: ${U.epName(other.ep ?? 0, unit)}`].filter(Boolean).join(' · ')}</small></button>
    {m ? <Button aria-label={`Mais ${step} ${unit} em ${w.data.title}`} onClick={() => { store.run((d, c) => setAt(d, c, m, (m.at ?? 0) + step), 'Anotado'); window.setTimeout(() => void us.sync(), 50); }}>+{step}</Button> : <Button onClick={() => { follow(); window.setTimeout(() => void us.sync(), 50); }}>Acompanhar</Button>}</div>
    {open && <div className="stack tight">
      {notes.map((n) => <p key={n.id} className="us-note"><small>{n.mine ? 'Você' : name}, {U.epName(n.ep ?? 0, unit)}</small><span>{n.data.text}</span>{n.mine && <button type="button" className="linkish" onClick={() => us.remove(n, 'Comentário apagado')}>apagar</button>}</p>)}
      {shut.map((l, i) => <p key={i} className="fine">Tem um comentário esperando: {U.epName(l.ep ?? 0, unit)}</p>)}
      {m ? <form className="inline" onSubmit={say}><input aria-label="Comentário" maxLength={1000} placeholder={`Comentar: ${U.epName(mine ?? 0, unit)}`} value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit" disabled={!text.trim()}>Pôr</Button></form> : <p className="fine">Acompanhe para comentar.</p>}
      <div className="actions quiet">{m && <Button kind="text" onClick={() => ui.media(m.id)}>ver na biblioteca</Button>}{w.mine && <Button kind="text" onClick={end}>tirar do us</Button>}</div>
    </div>}</li>;
}
/** Um número só, dos dois. Quem somou não fica guardado nem no servidor. */
function Sums() {
  const { items, us, offline } = useUs();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState<string>();
  const list = U.of(items, 'goal');
  const make = (e: FormEvent) => { e.preventDefault(); if (!title.trim()) return; us.put('goal', { title: title.trim(), target: Math.max(0, Math.round(Number(target) || 0)) || undefined }); setTitle(''); setTarget(''); setAdding(false); };
  const plus = async (e: FormEvent<HTMLFormElement>, g: U.UsRow) => { e.preventDefault(); const form = e.currentTarget, n = Number(new FormData(form).get('n')); if (!n) return; setBusy(g.id); if (await us.add(g.id, n)) form.reset(); setBusy(undefined); };
  return <Card title="Meta somada" action={<Button kind="text" onClick={() => setAdding(!adding)}>+ nova</Button>}>
    {adding && <form className="stack tight" onSubmit={make}><input aria-label="Nome da meta" placeholder="Ex.: páginas lidas em janeiro" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /><input aria-label="Até quanto" type="number" min={1} placeholder="Até quanto (opcional)" value={target} onChange={(e) => setTarget(e.target.value)} /><div className="actions"><Button kind="main" type="submit" disabled={!title.trim()}>Criar</Button></div></form>}
    {list.length ? <ul className="rows">{list.map((g) => { const n = Number(g.total ?? 0), t = g.data.target; return <li key={g.id} className="us-watch"><div className="us-line"><div className="grow"><b>{g.data.title}</b><small>{n}{t ? ` de ${t}` : ''}, somando as duas contas</small>{!!t && <Bar value={n} total={t} label={`${n} de ${t}`} />}</div>
      <form className="inline us-plus" onSubmit={(e) => void plus(e, g)}><input name="n" type="number" step="any" aria-label={`Somar em ${g.data.title}`} placeholder="+" /><Button type="submit" disabled={offline || busy === g.id}>Somar</Button></form><Button kind="text" className="mini" aria-label={`Tirar ${g.data.title}`} onClick={() => us.remove(g, 'Meta tirada')}>×</Button></div></li>; })}</ul> : !adding && <p className="fine">Um número só, dos dois juntos. Não mostra quanto cada pessoa fez.</p>}
  </Card>;
}
function Vouchers() {
  const { items, us, name } = useUs();
  const me = useMe();
  const [text, set] = useState('');
  const [adding, setAdding] = useState(false);
  const list = U.of(items, 'voucher'), used = (v: U.UsRow) => U.of(items, 'answer', v.id).find((a) => a.data.yes);
  const give = (e: FormEvent) => { e.preventDefault(); if (!text.trim()) return; us.put('voucher', { title: text.trim() }); set(''); setAdding(false); };
  return <Card title="Vales" action={<Button kind="text" onClick={() => setAdding(!adding)}>+ dar um</Button>}>
    {adding && <form className="inline" onSubmit={give}><input aria-label="Vale" maxLength={160} placeholder="Vale escolher o próximo filme" value={text} onChange={(e) => set(e.target.value)} /><Button kind="main" type="submit" disabled={!text.trim()}>Dar</Button></form>}
    {list.length ? <ul className="rows">{list.map((v) => { const u = used(v); return <li key={v.id} className={`row ${u ? 'done' : ''}`}><span className="row-main"><b>{v.data.title}</b><small>{v.mine ? `para ${name}` : 'para você'}{u ? ', usado' : ''}</small></span>{!v.mine && (u ? <Button kind="text" className="mini" onClick={() => us.remove(u)}>desfazer</Button> : <Button onClick={() => us.put('answer', { yes: true }, { parent: v.id }, `answer:${v.id}:${me}`)}>Usar</Button>)}{v.mine && <Button kind="text" className="mini" aria-label={`Tirar ${v.data.title}`} onClick={() => us.remove(v, 'Vale tirado')}>×</Button>}</li>; })}</ul> : !adding && <p className="fine">Coisas para fazer online, como escolher o próximo jogo.</p>}
  </Card>;
}

/** Só diz que há alguém focando. O nome da tarefa nunca sai do aparelho. */
export function FocusTogether() {
  const { items, us, name } = useUs();
  const store = useStore();
  const me = useMe();
  const [minutes, setMinutes] = useState(25);
  const [now, tick] = useState(Date.now());
  const rows = U.of(items, 'focus'), mine = rows.find((r) => r.id === `focus:${me}`), other = rows.find((r) => !r.mine && Date.parse(r.data.until ?? '') > now);
  const until = Date.parse(mine?.data.until ?? ''), total = (mine?.data.minutes ?? minutes) * 60_000, on = !!mine && !mine.data.done && until > now - 3 * 3_600_000, left = on ? Math.max(0, until - now) : 0;
  useEffect(() => { const t = window.setInterval(() => tick(Date.now()), on ? 500 : 5000); return () => window.clearInterval(t); }, [on]);
  useEffect(() => { const t = window.setInterval(() => { if (!document.hidden) void us.sync(); }, 20_000); return () => window.clearInterval(t); }, [us]);
  const start = (m: number) => { tick(Date.now()); us.put('focus', { until: new Date(Date.now() + m * 60_000).toISOString(), minutes: m }, {}, `focus:${me}`); };
  const stop = () => { const done = Math.round((total - left) / 60_000); us.remove(mine!); if (done) store.run((d, c) => A.logFocus(d, c, 'Foco em companhia', done), `${done} min de foco anotados`); };
  const sec = Math.ceil(left / 1000), rest = other ? Math.max(1, Math.round((Date.parse(other.data.until!) - now) / 60_000)) : 0;
  return <Card title="Foco em companhia"><div className="us-focus">
    {on ? <><Ring left={left / total}><b role="timer">{left ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : 'Tempo!'}</b></Ring><div className="stack tight"><p>{other ? `${name} também está focando.` : 'Seu foco está ligado.'}</p><div className="actions"><Button kind={left ? 'plain' : 'main'} onClick={stop}>{left ? 'Parar' : 'Pronto'}</Button></div></div></>
      : <div className="stack tight"><p>{other ? `Tem alguém focando agora, por mais ${rest} min.` : `${name} vê só que você está focando, nunca em quê.`}</p>{!other && <Pick label="Minutos de foco" value={minutes} options={[[15, '15'], [25, '25'], [45, '45']]} onPick={(m) => setMinutes(m ?? 25)} />}<div className="actions"><Button kind="main" onClick={() => start(other ? Math.min(120, rest) : minutes)}>{other ? 'Focar junto' : 'Começar'}</Button></div></div>}
  </div></Card>;
}

/** Desejos abertos. Quem escolhe dar vê a escolha; quem fez o desejo não recebe nada sobre isso. */
export function Desejos() {
  const { items, us, name } = useUs();
  const wishes = U.of(items, 'wish'), gifts = U.of(items, 'gift'), theirs = wishes.filter((w) => !w.mine), mine = wishes.filter((w) => w.mine);
  const gone = gifts.filter((g) => !theirs.some((w) => w.id === g.parent));
  const card = (w: U.UsRow): U.UsCard => ({ type: 'wish', title: w.data.title ?? '', sub: [w.data.price, w.data.note].filter(Boolean).join(' · '), link: w.data.link });
  return <div className="us-col">
    <h2 className="part">De {name}</h2>
    {theirs.length ? <ul className="us-grid">{theirs.map((w) => { const g = gifts.find((x) => x.parent === w.id); return <li key={w.id}><CardView card={card(w)} photo={w.data.photo}><button type="button" className="linkish" aria-pressed={!!g} onClick={() => (g ? us.remove(g) : us.put('gift', { title: w.data.title }, { parent: w.id }))}>{g ? 'Vou dar este ✓' : 'Vou dar este'}</button></CardView></li>; })}</ul> : <p className="fine">Nenhum desejo aberto por enquanto.</p>}
    {theirs.length > 0 && <p className="fine">Sua escolha não aparece para {name}.</p>}
    {gone.map((g) => <p key={g.id} className="note">"{g.data.title}" saiu da lista. <Button kind="text" className="mini" onClick={() => us.remove(g)}>entendi</Button></p>)}
    <h2 className="part">Seus, abertos para {name}</h2>
    {mine.length ? <ul className="us-grid">{mine.map((w) => <li key={w.id}><CardView card={card(w)} photo={w.data.photo}><button type="button" className="linkish" onClick={() => us.remove(w, 'Desejo fechado')}>Fechar</button></CardView></li>)}</ul> : <p className="fine">Abra um desejo na Wishlist para ele aparecer aqui.</p>}
  </div>;
}

export function Album() {
  const { items } = useUs();
  const { today } = useNow();
  const { us } = useSettings();
  const patch = usePatchUs();
  const when = useWhen();
  const photos = U.calm(U.of(items, 'post'), us?.quietAt).filter((p) => p.data.photo && !p.data.card).sort((a, b) => U.shownAt(b).localeCompare(U.shownAt(a)));
  const months = new Map<string, U.UsRow[]>();
  for (const p of photos) { const k = U.local(U.shownAt(p)).day.slice(0, 7); months.set(k, [...(months.get(k) ?? []), p]); }
  const past = us?.memories ? photos.filter((p) => { const d = U.local(U.shownAt(p)).day; return d < addDays(today, -20) && d.slice(8) === today.slice(8); }).slice(0, 3) : [];
  return <div className="us-col">
    {past.length > 0 && <section><h2 className="part">Neste dia</h2><div className="us-album">{past.map((p) => <figure key={p.id}><Photo id={p.data.photo!} /><figcaption>{longDay(U.local(U.shownAt(p)).day)}</figcaption></figure>)}</div></section>}
    {!photos.length && <Empty icon="foto">As fotos do mural ficam guardadas aqui, por mês.</Empty>}
    {[...months].map(([k, list]) => <section key={k}><h2 className="part">{MONTHS[Number(k.slice(5)) - 1]} de {k.slice(0, 4)}</h2><div className="us-album">{list.map((p) => <figure key={p.id}><Photo id={p.data.photo!} />{p.data.text && <figcaption title={when(U.shownAt(p))}>{p.data.text.slice(0, 60)}</figcaption>}</figure>)}</div></section>)}
    {photos.length > 0 && <Toggle label="Lembrar fotos deste dia" hint="Mostra aqui fotos de meses e anos anteriores" on={!!us?.memories} onChange={(memories) => patch({ memories })} />}
  </div>;
}
