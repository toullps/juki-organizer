import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { relativeDay } from '../core/dates';
import { findLink, storeName, titleFromLink } from '../core/link';
import { type Block, type BlockType, type Entry, type Step } from '../core/model';
import { splitNote } from '../core/notes';
import * as A from '../core/actions';
import * as P from '../core/projects';
import { notesIn, useEntryPhoto, type Nook } from '../app/nook';
import { useDb, useNow, useStore } from '../app/store';
import { useUs } from '../app/us';
import { Doll, useReact, useStill, useWho } from '../ui/doll';
import { AutoText, Button, Icon, Sheet, type IconName } from '../ui/kit';
import { ImageButton } from '../ui/photos';
import { DOC_ICON, PIECE_ICON } from '../ui/look-project';
import { useMe } from './Us';
import { pageTitle } from './wishlink';

/** Quem anda na trilha: o bonequinho desta conta, e o da outra nos projetos dos dois. Lembra onde estava na última visita. */
function Walkers({ place, pos, from, size, done, total, both, says }: { place: string; /** A etapa de agora, contando desde a primeira. */ pos: number; /** Quantas etapas ficaram antes da parte visível. */ from: number; size: number; done: number; total: number; both?: boolean; /** Só dentro do projeto: ao tocar, ele fala. */ says?: string[] }) {
  const store = useStore(), still = useStill(), me = useWho(), pal = useWho(false), r = useReact(says ?? []);
  const key = `juki2027:trilha:${store.local.scope}:${place}`;
  const [at, setAt] = useState(() => { if (still) return pos; try { const v = localStorage.getItem(key); return v === null ? pos : Math.min(total - 1, Math.max(0, Number(v) || 0)); } catch { return pos; } });
  const [going, setGoing] = useState(0), won = useRef(done);
  useEffect(() => {
    try { localStorage.setItem(key, String(pos)); } catch { /* sem espaço: começa na etapa de agora */ }
    const more = done > won.current || pos > at, end = done === total;
    won.current = done;
    const cheer = () => { if (more) r.play('hop', says && (end ? 'Chegamos ao fim!' : 'Mais uma etapa!')); };
    if (still || pos === at) { setAt(pos); cheer(); return; }
    const secs = Math.min(3, 0.9 * Math.abs(pos - at));
    const go = window.setTimeout(() => { setGoing(secs); setAt(pos); }, 250), stop = window.setTimeout(() => { setGoing(0); cheer(); }, 250 + secs * 1000);
    return () => { window.clearTimeout(go); window.clearTimeout(stop); setGoing(0); };
  }, [pos, done, total, still]); // eslint-disable-line react-hooks/exhaustive-deps
  const f = (Math.min(size - 1, Math.max(0, at - from)) + 0.5) / size, act = going ? 'walk' : r.act;
  const dolls = <><Doll who={me} act={act} />{both && <Doll who={pal} act={act} />}</>, style = { left: `${f * 100}%`, transitionDuration: `${going}s` }, cls = `walker ${f > 0.75 ? 'end' : f < 0.25 ? 'start' : ''}`;
  return says ? <button type="button" className={cls} style={style} aria-label={both ? 'Os bonequinhos de vocês na trilha. Tocar para falar' : 'Seu bonequinho na trilha. Tocar para falar'} onClick={r.poke}>{r.text && <span className="doll-say" role="status">{r.text}</span>}{dolls}</button>
    : <span className={cls} style={style} aria-hidden="true">{dolls}</span>;
}
/** As etapas em linha: feitas, a de agora e as próximas. O bonequinho fica em cima da de agora. */
export function Trail({ steps, max, place, both, says, onToggle }: { steps: Step[]; max: number; place: string; both?: boolean; says?: string[]; onToggle?: (id: string) => void }) {
  const w = P.windowOf(steps, max), end = (i: number) => w.after === 0 && i === w.list.length - 1;
  return <div className={`trail-box ${says ? 'big' : ''}`}><Walkers place={place} pos={w.now < 0 ? steps.length - 1 : w.before + w.now} from={w.before} size={w.list.length} done={steps.filter((s) => s.done).length} total={steps.length} both={both} says={says} /><ol className={`trail ${w.before ? 'from' : ''} ${w.after ? 'to' : ''}`}>{w.list.map((s, i) => {
    const mark = <span aria-hidden="true">{s.done ? '✓' : end(i) ? <Icon name="meta" scale={1.7} /> : ''}</span>;
    const more = i === 0 && w.before ? `+${w.before} antes` : i === w.list.length - 1 && w.after ? `+${w.after} depois` : '';
    return <li key={s.id} className={s.done ? 'ok' : i === w.now ? 'now' : ''}>{onToggle ? <button type="button" role="checkbox" aria-checked={s.done} aria-label={s.title} onClick={() => onToggle(s.id)}>{mark}</button> : mark}<small>{s.title}{s.done && !onToggle && <span className="sr">, feito</span>}{more && <em>{more}</em>}</small></li>;
  })}</ol></div>;
}

function Piece({ icon, tone, title, children, wide, tools }: { icon: IconName; tone: number; title: ReactNode; children: ReactNode; wide?: boolean; tools?: ReactNode }) {
  return <section className={`meter piece m${tone} ${wide ? 'wide' : ''}`}><header><span className={`piece-icon t${tone}`}><Icon name={icon} scale={1.9} /></span><h2>{title}</h2>{tools}</header>{children}</section>;
}
/** Um campo só, que guarda ao apertar Enter. */
function Quick({ label, hint = label, onAdd }: { label: string; /** O que aparece no campo, quando o nome dele é mais longo. */ hint?: string; onAdd: (t: string) => void }) {
  const [text, set] = useState('');
  const add = (e: FormEvent) => { e.preventDefault(); if (!text.trim()) return; onAdd(text.trim().slice(0, 1000)); set(''); };
  return <form className="quick solo" onSubmit={add}><span aria-hidden="true">+</span><input aria-label={label} placeholder={hint} enterKeyHint="done" value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <Button type="submit">Pôr</Button>}</form>;
}
const Out = ({ n, e }: { n: Nook; e: Entry }) => <Button kind="text" className="mini out" aria-label={`Tirar ${e.title || 'foto'}`} onClick={() => n.drop(e.id, 'Tirado')}>×</Button>;

function Words({ n, list, id }: { n: Nook; list: Entry[]; id: string }) {
  const { today } = useNow();
  const [open, setOpen] = useState(false), [skip, setSkip] = useState(0), [form, setForm] = useState(false);
  const [f, setF] = useState({ title: '', note: '', say: '' });
  // Nos projetos dos dois, o que um lembra não muda a vez do outro: a ordem fica só nesta tela.
  const turn = n.shared ? list : [...list].sort((a, b) => (a.seen === today ? 1 : 0) - (b.seen === today ? 1 : 0) || (a.hits ?? 0) - (b.hits ?? 0) || (a.seen ?? '').localeCompare(b.seen ?? ''));
  const w = turn[skip % Math.max(1, turn.length)], start = P.firstWords(n.head.name);
  const say = (knew: boolean) => { setOpen(false); if (n.shared) return setSkip(skip + 1); setSkip(0); n.edit(w.id, { hits: knew ? (w.hits ?? 0) + 1 : 0, seen: today }); };
  const add = (e: FormEvent) => { e.preventDefault(); if (!f.title.trim() || !f.note.trim()) return; n.add(id, { title: f.title.trim(), note: f.note.trim(), say: f.say.trim() || undefined }); setF({ title: '', note: '', say: '' }); };
  return <>
    {w ? <div className="word" aria-live="polite"><p>{w.title}</p>{w.say && <small>{w.say}</small>}{open && <b>{w.note}</b>}
      <div className="actions">{open ? <><Button kind="main" onClick={() => say(true)}>Lembrei</Button><Button onClick={() => say(false)}>Ainda não</Button></> : <><Button kind="main" onClick={() => setOpen(true)}>Ver o que é</Button>{turn.length > 1 && <Button onClick={() => setSkip(skip + 1)}>Outra</Button>}</>}</div></div>
      : <p className="fine">Ponha uma palavra e o que ela quer dizer. Elas aparecem uma por vez.</p>}
    {!list.length && start.length > 0 && <Button className="start" onClick={() => start.forEach(([title, note, s]) => n.add(id, { title, note, say: s }))}>Começar com {start.length} palavras</Button>}
    {form ? <form className="stack tight" onSubmit={add}><input autoFocus aria-label="Palavra" placeholder="Palavra" maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /><input aria-label="O que quer dizer" placeholder="O que quer dizer" maxLength={300} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /><input aria-label="Como se fala" placeholder="Como se fala (opcional)" maxLength={120} value={f.say} onChange={(e) => setF({ ...f, say: e.target.value })} /><div className="actions"><Button type="submit" disabled={!f.title.trim() || !f.note.trim()}>Pôr</Button><Button kind="text" onClick={() => setForm(false)}>Pronto</Button></div></form>
      : <Button kind="text" className="mini start" onClick={() => setForm(true)}>+ palavra</Button>}
    {list.length > 1 && <details><summary>Ver as {list.length}</summary><ul className="lines">{list.map((e) => <li key={e.id}><span className="grow"><b>{e.title}</b> {e.note}</span><Out n={n} e={e} /></li>)}</ul></details>}
  </>;
}
function Links({ n, list, id, docs }: { n: Nook; list: Entry[]; id: string; docs: boolean }) {
  const [open, setOpen] = useState<string>();
  const add = (text: string) => {
    const link = findLink(text), named = text.replace(/https?:\/\/\S+/i, '').trim(), key = crypto.randomUUID();
    if (!link) return n.add(id, { title: text });
    const auto = titleFromLink(link) ?? storeName(link);
    n.add(id, { title: named || auto, link, say: named ? undefined : key });
    // O nome da página chega depois. `say` marca o nome provisório, para não trocar o que a pessoa escreveu.
    if (!named) void pageTitle(link).then((t) => { if (t) n.name(key, auto, t); });
  };
  return <>
    {list.length > 0 && <ul className="lines">{list.map((e) => <li key={e.id} className="save"><Icon name={DOC_ICON[P.docKind(e)]} />
      <span className="grow">{e.link ? <a href={e.link} target="_blank" rel="noreferrer">{e.title}</a> : e.title}{docs && e.note && <small>parei em {e.note}</small>}</span>
      <button type="button" className="icon-btn" aria-label={`Mudar ${e.title}`} title="Mudar" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? undefined : e.id)}><Icon name="arrumar" scale={1.6} /></button>
      {open === e.id && <span className="stack tight save-more"><AutoText aria-label="Nome" required maxLength={200} value={e.title} onSave={(title) => n.edit(e.id, { title, say: undefined })} /><AutoText aria-label="Link" inputMode="url" placeholder="Link" value={e.link ?? ''} onSave={(v) => n.edit(e.id, { link: findLink(v) })} />{docs && <AutoText aria-label="Onde parei" placeholder="Parei em: página 32" maxLength={120} value={e.note ?? ''} onSave={(v) => n.edit(e.id, { note: v.trim() || undefined })} />}<Button kind="text" className="mini start" onClick={() => n.drop(e.id, 'Tirado')}>Tirar</Button></span>}
    </li>)}</ul>}
    <Quick label={docs ? 'Cole o link do livro ou documento' : 'Cole um link ou escreva'} onAdd={add} />
  </>;
}
const Checks = ({ n, list }: { n: Nook; list: Entry[] }) => <ul className="lines">{[...list].sort((a, b) => Number(!!a.done) - Number(!!b.done)).map((e) => <li key={e.id} className={e.done ? 'ok' : ''}><button type="button" className="area-check" role="checkbox" aria-checked={!!e.done} aria-label={e.title} onClick={() => n.edit(e.id, { done: !e.done })}><span aria-hidden="true">{e.done ? '✓' : ''}</span></button><span className="grow">{e.title}</span><Out n={n} e={e} /></li>)}</ul>;
/** O nome da música é a primeira coisa da peça; os passos vêm depois. */
function Song({ n, list, id }: { n: Nook; list: Entry[]; id: string }) {
  const song = list.find((e) => e.say === 'song'), steps = list.filter((e) => e !== song);
  const set = (text: string) => { const link = findLink(text), title = text.replace(/https?:\/\/\S+/i, '').trim() || (link && (titleFromLink(link) ?? storeName(link))) || text; if (song) n.edit(song.id, { title, link }); else n.add(id, { title, link, say: 'song' }); if (!steps.length) P.SONG_STEPS.forEach((t) => n.add(id, { title: t })); else steps.forEach((s) => s.done && n.edit(s.id, { done: false })); };
  const [other, setOther] = useState(false);
  return <>
    {song && <div className="song"><span className="t4"><Icon name="musica" scale={3} /></span><div><b>{song.link ? <a href={song.link} target="_blank" rel="noreferrer">{song.title}</a> : song.title}</b><small>um verso por vez</small></div></div>}
    {song && <Checks n={n} list={steps} />}
    {!song || other ? <Quick label="Nome ou link da música" onAdd={(t) => { set(t); setOther(false); }} /> : <Button kind="text" className="mini start" onClick={() => setOther(true)}>trocar de música</Button>}
  </>;
}
function Pic({ n, e }: { n: Nook; e: Entry }) {
  const src = useEntryPhoto(n, e), [big, setBig] = useState(false);
  return <li><button type="button" aria-label={`Abrir a foto ${e.title}`} onClick={() => setBig(true)}>{src ? <img src={src} alt={e.title} /> : <Icon name="foto" />}</button>
    {big && <Sheet title="Foto" onClose={() => setBig(false)}><div className="stack">{src && <img className="note-pic" src={src} alt={e.title} />}<AutoText aria-label="Legenda" placeholder="Legenda (opcional)" maxLength={200} value={e.title} onSave={(title) => n.edit(e.id, { title })} /><div className="actions quiet"><Button kind="text" onClick={() => { n.drop(e.id, 'Foto tirada'); setBig(false); }}>Tirar a foto</Button></div></div></Sheet>}</li>;
}
function Notes({ n }: { n: Nook }) {
  const db = useDb(), store = useStore(), go = useNavigate();
  return <><ul className="lines">{notesIn(db, n.id).map((x) => { const { title, body } = splitNote(x.text); return <li key={x.id}><button type="button" className="linkish grow" onClick={() => go(`/notas/${x.id}`)}>{title.trim() || body.trim().slice(0, 60) || 'Em branco'}</button></li>; })}</ul>
    <Button kind="text" className="mini start" onClick={() => { const [made] = store.run((_, c) => [{ ...A.newNote(c, ''), projectId: n.id }]); go(`/notas/${made.id}`); }}>+ anotação</Button></>;
}
function Inside({ n, b, list }: { n: Nook; b: Block; list: Entry[] }) {
  const first = list[0], text = (v: string) => { const t = v.trim(); if (first) { if (t) n.edit(first.id, { title: t }); else n.drop(first.id); } else if (t) n.add(b.id, { title: t }); };
  switch (b.type) {
    case 'words': return <Words n={n} list={list} id={b.id} />;
    case 'docs': case 'links': return <Links n={n} list={list} id={b.id} docs={b.type === 'docs'} />;
    case 'song': return <Song n={n} list={list} id={b.id} />;
    case 'can': return <>{list.length > 0 && <ul className="can">{list.map((e) => <li key={e.id} className={`tag t${P.PIECES.can.tone}`}>{e.title}<Out n={n} e={e} /></li>)}</ul>}<Quick label="Consegui uma coisa" onAdd={(title) => n.add(b.id, { title })} /></>;
    case 'why': return <div className="why"><AutoText multiline aria-label="Por que eu quero" placeholder="Uma frase para lembrar depois" value={first?.title ?? ''} onSave={text} /></div>;
    case 'sizes': return <AutoText multiline aria-label="Medidas" placeholder="Ex.: parede da cama, 2,40 m" value={first?.title ?? ''} onSave={text} />;
    case 'photos': return <>{list.length > 0 && <ul className="pics">{list.map((e) => <Pic key={e.id} n={n} e={e} />)}</ul>}<div><ImageButton label="Pôr foto" max={900} onPick={(data) => n.add(b.id, { title: '' }, data)} /></div></>;
    case 'notes': return <Notes n={n} />;
    default: return <>{list.length > 0 && <Checks n={n} list={list} />}<Quick label="Novo item" onAdd={(title) => n.add(b.id, { title })} /></>;
  }
}
/** Em que etapa uma tarefa fica. */
export const StagePick = ({ n, title, value, onPick }: { n: Nook; title: string; value?: string; onPick: (id?: string) => void }) => { const on = n.steps.some((s) => s.id === value); return <select className="stage-pick" aria-label={`Etapa de ${title}`} value={on ? value : ''} onChange={(e) => onPick(e.target.value || undefined)}><option value="">{on ? 'sem etapa' : 'pôr na etapa'}</option>{n.steps.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>; };
/** As tarefas dentro de cada etapa. A de agora fica aberta, a próxima em uma linha, e as outras recolhidas. Sem etapas, é uma lista só. */
export function ByStage<T>({ n, items, stageOf, isDone, list, onAdd, dated }: { n: Nook; items: T[]; stageOf: (t: T) => string | undefined; isDone: (t: T) => boolean; list: (items: T[], loose: boolean) => ReactNode; onAdd: (title: string, stage?: string) => void; dated?: (stage?: string) => ReactNode }) {
  const put = (stage?: Step) => <Quick label={stage ? `Uma tarefa bem pequena em ${stage.title}` : 'Uma tarefa bem pequena'} hint="Uma tarefa bem pequena" onAdd={(t) => onAdd(t, stage?.id)} />;
  if (!n.steps.length) return <>{items.length > 0 && list(items, false)}{put()}{dated?.()}</>;
  const open = (g: P.Group<T>) => g.items.filter((t) => !isDone(t)).length;
  const draw = (g: P.Group<T>) => {
    const left = open(g), s = g.step;
    if (!s) return <div key="sem" className="stage-box">{g.items.length > 0 && <h3>Sem etapa</h3>}{g.items.length > 0 && list(g.items, true)}{n.steps.every((x) => x.done) && <>{put()}{dated?.()}</>}</div>;
    if (g.now) return <div key={s.id} className="stage-box now"><h3><small>etapa de agora</small>{s.title}</h3>{g.items.length > 0 && list(g.items, false)}{g.items.length > 0 && !left && <div className="actions"><Button kind="main" onClick={() => n.toggleStep(s.id)}>Concluir esta etapa</Button></div>}{put(s)}{dated?.(s.id)}</div>;
    return <details key={s.id} className="stage-box" open={s.done && left > 0}><summary><span>{s.title}</span><small>{s.done ? (left ? `etapa feita, ${left === 1 ? 'ficou 1 tarefa' : `ficaram ${left} tarefas`}` : 'feita') : left ? `${left} ${left === 1 ? 'tarefa' : 'tarefas'}` : ''}</small></summary>{g.items.length > 0 && list(g.items, false)}{!s.done && put(s)}</details>;
  };
  // À vista: a de agora, as sem etapa, a próxima e as feitas que ainda têm tarefa. O resto cabe em uma linha.
  const all = P.byStage(n.steps, items, stageOf), next = all.find((g) => g.step && !g.now && !g.step.done), front = all.filter((g) => !g.step || g.now || g === next || (g.step.done && open(g) > 0)), rest = all.filter((g) => !front.includes(g)), count = rest.reduce((sum, g) => sum + open(g), 0);
  return <>{front.map(draw)}{rest.length === 1 ? draw(rest[0]) : rest.length > 1 && <details className="stage-box stage-rest"><summary><span>Outras {rest.length} etapas</span><small>{count > 0 && `${count} ${count === 1 ? 'tarefa' : 'tarefas'}`}</small></summary><div>{rest.map(draw)}</div></details>}</>;
}
/** As tarefas do projeto dos dois: cada um pode ficar com uma. Tocar no nome abre para mudar. */
export function OurNext({ n }: { n: Nook }) {
  const { name, other } = useUs(), me = useMe(), [open, setOpen] = useState<string>();
  const turn = (e: Entry) => n.edit(e.id, { who: !e.who ? me : e.who === me ? other?.id : undefined });
  const whose = (e: Entry) => (!e.who ? 'quem?' : e.who === me ? 'você' : name);
  const pick = (e: Entry) => <StagePick n={n} title={e.title} value={e.stage} onPick={(stage) => n.edit(e.id, { stage })} />;
  const row = (e: Entry, loose: boolean) => <li key={e.id} className={e.done ? 'ok' : ''}><button type="button" className="area-check" role="checkbox" aria-checked={!!e.done} aria-label={e.title} onClick={() => n.edit(e.id, { done: !e.done })}><span aria-hidden="true">{e.done ? '✓' : ''}</span></button><button type="button" className="linkish grow" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? undefined : e.id)}>{e.title}</button>{loose && !e.done && open !== e.id && pick(e)}{!e.done && <button type="button" className={`who ${e.who ? 'on' : ''}`} aria-label={`Quem faz ${e.title}: ${whose(e)}. Trocar`} onClick={() => turn(e)}>{whose(e)}</button>}<Out n={n} e={e} />
    {open === e.id && <div className="save-more stage-edit"><AutoText aria-label="Nome da tarefa" required maxLength={200} value={e.title} onSave={(title) => n.edit(e.id, { title })} />{n.steps.length > 0 && pick(e)}</div>}</li>;
  const list = (items: Entry[], loose: boolean) => { const done = items.filter((e) => e.done); return <><ul className="lines">{items.filter((e) => !e.done).map((e) => row(e, loose))}</ul>{done.length > 0 && <details><summary>Feitas ({done.length})</summary><ul className="lines">{done.map((e) => row(e, loose))}</ul></details>}</>; };
  return <Piece icon="tarefas" tone={2} title="Tarefas" wide><ByStage n={n} items={n.entries.filter((e) => e.block === P.NEXT)} stageOf={(e) => e.stage} isDone={(e) => !!e.done} list={list} onAdd={(title, stage) => n.add(P.NEXT, { title, stage })} /></Piece>;
}

/** As peças do projeto. Em "arrumar", dá para mudar a ordem e guardar. */
export function Pieces({ n, next }: { n: Nook; next: ReactNode }) {
  const db = useDb();
  const [tidy, setTidy] = useState(false), [more, setMore] = useState(false);
  const set = n.head.blocks ?? [], auto: Block[] = !n.shared && !set.some((b) => b.type === 'notes') && notesIn(db, n.id).length ? [{ id: 'notes', type: 'notes' }] : [];
  const all = [...set, ...auto], shown = all.filter((b) => !b.off);
  const save = (blocks: Block[], m?: string) => n.setHead({ blocks }, m);
  const swap = (b: Block, by: number) => { const i = shown.indexOf(b), o = shown[i + by]; if (o) save(all.map((x) => (x === b ? o : x === o ? b : x))); };
  const nameOf = (b: Block) => b.name || P.PIECES[b.type].name;
  const put = (type: BlockType) => { const old = all.find((b) => b.type === type && !P.MANY.includes(type)); save(old ? all.map((b) => (b === old ? { ...b, off: undefined } : b)) : [...all, { id: P.MANY.includes(type) ? crypto.randomUUID() : type, type }]); setMore(false); };
  const free = (Object.keys(P.PIECES) as BlockType[]).filter((t) => (!n.shared || t !== 'notes') && (P.MANY.includes(t) || !shown.some((b) => b.type === t))), kept = all.filter((b) => b.off && P.MANY.includes(b.type));
  return <>
    <div className="nook-bar"><Button onClick={() => setMore(true)}>+ Peça</Button>{shown.length > 0 && <Button kind="text" aria-pressed={tidy} onClick={() => setTidy(!tidy)}>{tidy ? 'Pronto' : 'Arrumar'}</Button>}</div>
    <div className="pieces">{next}
      {shown.map((b, i) => <Piece key={b.id} icon={PIECE_ICON[b.type]} tone={P.PIECES[b.type].tone} title={b.type === 'list' ? <AutoText className="bare" aria-label="Nome da lista" placeholder="Nome da lista" maxLength={40} value={b.name ?? ''} onSave={(name) => save(all.map((x) => (x.id === b.id ? { ...x, name: name.trim() || undefined } : x)))} /> : nameOf(b)}
        tools={tidy && <span className="piece-tools">{i > 0 && <Button kind="text" className="mini" aria-label={`Subir ${nameOf(b)}`} onClick={() => swap(b, -1)}>↑</Button>}{i < shown.length - 1 && <Button kind="text" className="mini" aria-label={`Descer ${nameOf(b)}`} onClick={() => swap(b, 1)}>↓</Button>}<Button kind="text" className="mini" aria-label={`Guardar ${nameOf(b)}`} onClick={() => save(all.map((x) => (x === b ? { ...x, off: true } : x)), 'Peça guardada. O que estava nela espera.')}>×</Button></span>}>
        <Inside n={n} b={b} list={n.entries.filter((e) => e.block === b.id)} /></Piece>)}
    </div>
    {more && <Sheet title="Pôr uma peça" onClose={() => setMore(false)}><div className="piece-pick">
      {free.map((t) => <button type="button" key={t} onClick={() => put(t)}><span className={`piece-icon m${P.PIECES[t].tone} t${P.PIECES[t].tone}`}><Icon name={PIECE_ICON[t]} scale={1.9} /></span><span><b>{P.PIECES[t].name}</b><small>{P.PIECES[t].hint}</small></span></button>)}
      {kept.map((b) => <button type="button" key={b.id} onClick={() => { save(all.map((x) => (x === b ? { ...x, off: undefined } : x))); setMore(false); }}><span className={`piece-icon m9 t9`}><Icon name="lista" scale={1.9} /></span><span><b>{nameOf(b)}</b><small>Guardada, com o que estava nela</small></span></button>)}
    </div></Sheet>}
  </>;
}
/** Só na primeira vez: o tipo de projeto escolhe as peças de começo. */
export const KitPick = ({ n }: { n: Nook }) => <div className="note stack tight"><p>Este projeto é para quê? As peças de começo dependem disso, e dá para trocar depois.</p><div className="pick" role="group" aria-label="Tipo de projeto">{P.KITS.map((k) => <button type="button" key={k.id} onClick={() => n.setHead({ kit: k.id, blocks: P.startBlocks(k, n.head.name) })}>{k.name}</button>)}</div></div>;

export function LeftOff({ n }: { n: Nook }) {
  const { today } = useNow(), { left, leftOn } = n.head;
  return <label className="parei"><Icon name="fixar" /><span>Parei em</span><AutoText className="bare" aria-label="Onde parei" maxLength={200} placeholder="uma linha para quando eu voltar" value={left ?? ''} onSave={(v) => n.setHead({ left: v.trim() || undefined, leftOn: v.trim() ? today : undefined })} />{leftOn && <small>{relativeDay(leftOn, today)}</small>}</label>;
}
