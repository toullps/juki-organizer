import { useState, type FormEvent } from 'react';
import { niceTime, relativeDay } from '../core/dates';
import { safeUrl } from '../core/widgets';
import * as U from '../core/us';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUs } from '../app/us';
import { Button, Card, Check, DateInput, Field, Pick, Sheet, Toggle } from '../ui/kit';
import { CardView } from './Mandar';
import { useMe, usePatchUs } from './Us';

export interface PlanDraft { title?: string; start?: string; /** Só o dia, quando ainda não há hora. */ day?: string; minutes?: number; link?: string; note?: string }

/** Combinar algo online. A outra pessoa aceita, e aí entra na agenda das duas contas. */
export function PlanSheet({ draft, plan, onClose }: { draft?: PlanDraft; plan?: U.UsRow; onClose: () => void }) {
  const { us, items, name } = useUs();
  const db = useDb();
  const store = useStore();
  const me = useMe();
  const { today } = useNow();
  const s = useSettings();
  const patch = usePatchUs();
  const first = (plan && U.nextTime(plan, new Date().toISOString())?.[0]) ?? plan?.data.start ?? draft?.start, at = first ? U.local(first) : undefined;
  const [title, setTitle] = useState(plan?.data.title ?? draft?.title ?? '');
  const [day, setDay] = useState(at?.day ?? draft?.day ?? '');
  const [time, setTime] = useState(at?.time ?? '');
  const [minutes, setMinutes] = useState(plan?.data.minutes ?? draft?.minutes ?? 120);
  const [link, setLink] = useState(plan?.data.link ?? draft?.link ?? '');
  const [note, setNote] = useState(plan?.data.note ?? draft?.note ?? '');
  const [weekly, setWeekly] = useState(!!plan?.data.weekly);
  const [find, setFind] = useState(false);
  const [part, setPart] = useState<'day' | 'night'>();
  const theirs = U.of(items, 'busy').find((i) => !i.mine)?.data.spans;
  const slots = find ? U.freeSlots(U.join([...U.busySpans(db, today, 14), ...(theirs ?? [])]), today, 14, minutes, new Date().toISOString(), part) : [];
  // Avisa quando o horário escolhido já está ocupado. O próprio plano que está mudando não conta.
  const a = day && time ? U.instant(day, time) : '', b = a && new Date(Date.parse(a) + minutes * 60_000).toISOString();
  const hits = (list: [string, string][]) => !!a && list.some(([x, y]) => x < b && a < y && !(plan?.data.start && x >= plan.data.start && y <= (plan.data.end ?? '')));
  const late = !!a && a < new Date().toISOString() && a !== first;
  const taken = [hits(theirs ?? []) && name, hits(a ? U.busySpans(db, day, 2) : []) && 'você'].filter(Boolean);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !day || !time || late) return;
    const picked = U.instant(day, time), still = !!plan && picked === first && weekly === !!plan.data.weekly, start = still ? plan.data.start! : picked, moved = !still;
    const data: U.Data = { title: title.trim(), start, end: new Date(Date.parse(start) + minutes * 60_000).toISOString(), minutes, link: safeUrl(link), note: note.trim() || undefined, weekly: weekly || undefined, ...(moved ? { skips: undefined, until: undefined } : {}), by: moved ? me : plan!.data.by, off: undefined };
    if (plan) us.edit(plan, data); else us.put('plan', data);
    store.say(moved ? `${name} vai poder aceitar` : 'Plano atualizado');
    onClose();
  };
  return <Sheet title={plan ? 'Mudar o plano' : 'Combinar algo'} onClose={onClose}><form className="stack" onSubmit={send}>
    <Field label="O quê">{(x) => <input id={x} required maxLength={120} placeholder="Filme por chamada, jogo, live" value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
    <Field label="Quanto tempo">{() => <Pick label="Quanto tempo" value={minutes} options={[[60, '1 h'], [120, '2 h'], [180, '3 h'], [240, '4 h']]} onPick={(m) => setMinutes(m ?? 120)} />}</Field>
    <div className="two"><Field label="Dia">{(x) => <DateInput id={x} required min={plan ? undefined : today} value={day} onPick={setDay} />}</Field><Field label="Hora" hint="No seu fuso">{(x) => <input id={x} type="time" required value={time} onChange={(e) => setTime(e.target.value)} />}</Field></div>
    <Toggle label="Toda semana" hint="No mesmo dia e hora. Dá para pular uma vez" on={weekly} onChange={setWeekly} />
    {late && <p className="note" role="status">Esse horário já passou. Escolha outro.</p>}
    {!late && taken.length > 0 && <p className="note" role="status">Horário ocupado para {taken.join(' e ')}. Escolha outro ou combine antes.</p>}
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

export function Listas() { return <div className="us-lists">{U.LISTS.map((l) => <Lista key={l} list={l} />)}</div>; }
function Lista({ list }: { list: string }) {
  const { items, us } = useUs();
  const [text, set] = useState('');
  const [drawn, setDrawn] = useState<string>();
  const [plan, setPlan] = useState(false);
  const every = U.of(items, 'item').filter((i) => i.data.list === list), open = every.filter((i) => !i.data.done), done = every.filter((i) => i.data.done), won = open.find((i) => i.id === drawn);
  const add = (e: FormEvent) => { e.preventDefault(); if (!text.trim()) return; us.put('item', { list, title: text.trim().slice(0, 200) }); set(''); };
  const draw = () => { const pool = open.length > 1 ? open.filter((i) => i.id !== drawn) : open; setDrawn(pool[Math.floor(Math.random() * pool.length)]?.id); };
  const row = (i: U.UsRow) => <li key={i.id} className={`row ${i.data.done ? 'done' : ''}`}><Check on={!!i.data.done} label={`Marcar ${i.data.title}`} onClick={() => us.edit(i, { done: !i.data.done })} /><b className="grow">{i.data.title}</b><Button kind="text" className="mini" aria-label={`Tirar ${i.data.title}`} onClick={() => us.remove(i, 'Tirado da lista')}>×</Button></li>;
  return <Card title={list} action={open.length > 1 && <Button kind="text" className="mini" aria-label={`Sortear em ${list}`} onClick={draw}>{won ? 'sortear outro' : 'sortear um'}</Button>}>
    <p aria-live="polite" className="us-won">{won && <><span>Saiu: <b>{won.data.title}</b></span><Button onClick={() => setPlan(true)}>Combinar</Button></>}</p>
    {plan && won && <PlanSheet draft={{ title: won.data.title }} onClose={() => setPlan(false)} />}
    <ul className="rows">{open.map(row)}</ul>
    <form className="quick solo" onSubmit={add}><span aria-hidden="true">+</span><input aria-label={`Novo em ${list}`} placeholder="Novo" enterKeyHint="done" value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <Button kind="main" type="submit">Pôr</Button>}</form>
    {done.length > 0 && <details><summary>Já fizemos ({done.length})</summary><ul className="rows">{done.map(row)}</ul></details>}
  </Card>;
}

/** Desejos abertos. Quem escolhe dar vê a escolha; quem fez o desejo não recebe nada sobre isso. */
export function Desejos() {
  const { items, us, name } = useUs();
  const wishes = U.of(items, 'wish'), gifts = U.of(items, 'gift'), theirs = wishes.filter((w) => !w.mine), mine = wishes.filter((w) => w.mine);
  const gone = gifts.filter((g) => !theirs.some((w) => w.id === g.parent));
  const card = (w: U.UsRow): U.UsCard => ({ type: 'wish', title: w.data.title ?? '', sub: [w.data.price, w.data.note, U.forWhen(w.data.occasion)].filter(Boolean).join(' · '), link: w.data.link });
  return <div className="us-col">
    <h2 className="part">De {name}</h2>
    {theirs.length ? <ul className="us-grid">{theirs.map((w) => { const g = gifts.find((x) => x.parent === w.id); return <li key={w.id}><CardView card={card(w)} photo={w.data.photo}><button type="button" className="linkish" aria-pressed={!!g} onClick={() => (g ? us.remove(g) : us.put('gift', { title: w.data.title }, { parent: w.id }))}>{g ? 'Vou dar este ✓' : 'Vou dar este'}</button></CardView></li>; })}</ul> : <p className="fine">Nenhum desejo aberto por enquanto.</p>}
    {theirs.length > 0 && <p className="fine">Sua escolha não aparece para {name}.</p>}
    {gone.map((g) => <p key={g.id} className="note">"{g.data.title}" saiu da lista. <Button kind="text" className="mini" onClick={() => us.remove(g)}>entendi</Button></p>)}
    <h2 className="part">Seus, abertos para {name}</h2>
    {mine.length ? <ul className="us-grid">{mine.map((w) => <li key={w.id}><CardView card={card(w)} photo={w.data.photo}><button type="button" className="linkish" onClick={() => us.remove(w, 'Desejo fechado')}>Fechar</button></CardView></li>)}</ul> : <p className="fine">Abra um desejo na Wishlist para ele aparecer aqui.</p>}
  </div>;
}
