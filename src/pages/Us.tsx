import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate, useParams } from 'react-router-dom';
import * as A from '../core/actions';
import { addDays, niceTime, relativeDay, weekday, WEEKDAYS, weekStart } from '../core/dates';
import { findLink } from '../core/link';
import { settingsOf } from '../core/model';
import { agreed, calm, faceId, faces, firstEmoji, instant, LASTFM, LISTENBRAINZ, LISTS, local, nextTime, of, profiles, questionOf, seenByOther, shownAt, waiting, weeklyId, weekOf, weeksWith, type UsCard, type UsRow } from '../core/us';
import { drsOf } from '../core/drs';
import { sharedHeads } from '../core/projects';
import { US_PAGES } from '../app/modules';
import { useNow, useSettings, useStore } from '../app/store';
import { useUs, useUsPhoto } from '../app/us';
import { Button, Card, Check, DateInput, Empty, Field, Icon, Pick, Sheet, Toggle } from '../ui/kit';
import { faceOf, useWho } from '../ui/doll';
import { ImageButton, PhotoPicker, usePhoto } from '../ui/photos';
import { CardView, Extras, Keep, MusicPicker, songCard } from './Mandar';
import { Drs } from './Drs';
import { Listening, Musicas } from './Ouvindo';
import { PageTitle } from './parts';
import { Juntos } from './Projetos';
import { Desejos, PlanSheet } from './UsJuntos';
import { Listas } from './Listas';
import { Planos } from './UsPlanos';

const EMOJIS = ['❤️', '🥹', '😂', '🔥', '👏', '😭', '🖤', '👀'];
export const useMe = () => useStore().local.scope;
export const useWhen = () => { const { today } = useNow(); return (iso: string) => { const l = local(iso); return `${relativeDay(l.day, today)}, ${niceTime(l.time)}`; }; };
export const usePatchUs = () => { const store = useStore(); return (f: NonNullable<ReturnType<typeof settingsOf>['us']>) => store.run((d, c) => A.saveSettings(d, c, { us: { ...settingsOf(d).us, ...f } })); };

export function UsPage() {
  const u = useUs();
  const { part = '' } = useParams();
  const [sheet, setSheet] = useState(false);
  if (u.state !== 'on') return <><PageTitle icon="us" title="us" /><Door /></>;
  const page = US_PAGES.find((p) => p.path === `/us/${part}`), body = part === 'planos' ? <Planos /> : part === 'projetos' ? <Juntos /> : part === 'drs' ? <Drs /> : part === 'listas' ? <Listas /> : part === 'desejos' ? <Desejos /> : null;
  const sub = <nav className="us-nav" aria-label="Partes do us">{US_PAGES.map((p) => <NavLink key={p.path} to={p.path} end>{p.name}{p.path === '/us/planos' && <UsDot at="planos" />}</NavLink>)}</nav>;
  const offline = u.offline && <p className="fine">Sem conexão. O que você escrever sobe depois.</p>;
  if (part === 'musicas') return <Musicas nav={<>{sub}{offline}</>} />;
  if (page && body) return <><PageTitle icon={page.icon} title={page.name} />{sub}{offline}{body}</>;
  return <><Profile onLimits={() => setSheet(true)} />{sub}{offline}<Feed />{sheet && <Limits onClose={() => setSheet(false)} />}</>;
}

/** O bonequinho de alguém, ou a foto, se a pessoa preferiu. */
export function Face({ mine, className = '' }: { mine: boolean; className?: string }) {
  const { items } = useUs();
  const row = faces(items)[mine ? 'mine' : 'theirs'], photo = useUsPhoto(row?.data.pic ? row.data.photo : undefined), who = useWho(mine);
  return <i className={`face ${mine ? 't0' : 't5'} ${className}`} aria-hidden="true"><img src={photo ?? faceOf(who)} alt="" /></i>;
}
/** O alto do feed: capa, os dois e como cada um está. A capa é só de quem vê. */
function Profile({ onLimits }: { onLimits: () => void }) {
  const { items, name } = useUs();
  const s = useSettings();
  const cover = usePhoto('us');
  const [edit, setEdit] = useState(false);
  const [plan, setPlan] = useState(false);
  const { mine, theirs } = faces(items), me = s.name || 'Você';
  const says = [mine?.data.text && `${me}: ${mine.data.text}`, theirs?.data.text && `${name}: ${theirs.data.text}`].filter(Boolean).join(' · ');
  return <header className="us-top-card">
    <div className="us-cover" data-sky={s.palette === 'gotico' ? 'noite' : 'ceu'} {...cover} />
    <div className="us-pair"><button type="button" aria-label="Sua foto e como você está" title="Sua foto e como você está" onClick={() => setEdit(true)}><Face mine /></button><Face mine={false} /></div>
    <div className="us-names"><h1>{me} e {name}</h1><button type="button" className="linkish" onClick={() => setEdit(true)}>{says || 'Escrever como você está'}</button></div>
    <div className="us-do"><button type="button" className="icon-btn" aria-label={`O que ${name} vê`} title={`O que ${name} vê`} onClick={onLimits}><Icon name="olho" /></button><Button onClick={() => setPlan(true)}><Icon name="agenda" />Combinar</Button></div>
    {edit && <FaceSheet onClose={() => setEdit(false)} />}
    {plan && <PlanSheet onClose={() => setPlan(false)} />}
  </header>;
}
function FaceSheet({ onClose }: { onClose: () => void }) {
  const { us, items, name } = useUs();
  const me = useMe();
  const row = faces(items).mine, doll = faceOf(useWho()), old = useUsPhoto(row?.data.photo);
  const [text, setText] = useState(row?.data.text ?? '');
  const [photo, setPhoto] = useState<string>();
  const [own, setOwn] = useState(!!row?.data.pic);
  const pic = photo ?? old;
  const save = (e: FormEvent) => { e.preventDefault(); us.put('item', { list: 'face', text: text.trim() || undefined, photo: photo ? us.addPhoto(photo) : row?.data.photo, pic: (own && !!pic) || undefined }, {}, faceId(me)); onClose(); };
  return <Sheet title="Seu perfil no us" onClose={onClose}><form className="stack" onSubmit={save}>
    <div className="us-pick"><i className="face t0" aria-hidden="true"><img src={own && pic ? pic : doll} alt="" /></i>{pic && <Pick label="O que aparece no perfil" value={own ? 'photo' : 'doll'} options={[['doll', 'Bonequinho'], ['photo', 'Minha foto']]} onPick={(v) => setOwn(v === 'photo')} />}<ImageButton label={pic ? 'Trocar a foto' : 'Escolher uma foto'} max={360} onPick={(x) => { setPhoto(x); setOwn(true); }} /></div>
    <Field label="Como você está" hint={`${name} vê no alto do feed`}>{(x) => <input id={x} maxLength={60} placeholder="de folga, estudando, com sono" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
    <PhotoPicker slot="us" label="Capa, só na sua tela" />
    <div className="actions"><Button kind="main" type="submit">Guardar</Button></div>
  </form></Sheet>;
}

/** Convite, aceite e espera. */
function Door() {
  const { state, mine, name, us } = useUs();
  const [busy, set] = useState(false);
  const act = async (a: 'invite' | 'accept' | 'leave') => { set(true); await us.link(a); set(false); };
  if (state === 'none') return <Empty icon="us">Este espaço é para duas contas ligadas. A sua ainda não está ligada a nenhuma.</Empty>;
  if (state === 'off') return <Card title="Um espaço só de vocês"><div className="stack"><p>Recados, fotos, músicas e coisas para fazer a dois. Só aparece o que alguém mandar. O resto do app continua só seu.</p><p className="fine">O convite vale 7 dias e pode ser cancelado.</p><div className="actions"><Button kind="main" disabled={busy} onClick={() => act('invite')}>Convidar</Button></div></div></Card>;
  if (mine) return <Card title="Convite enviado"><div className="stack"><p>Quando {name} aceitar, este espaço abre para as duas contas.</p><div className="actions"><Button disabled={busy} onClick={() => act('leave')}>Cancelar o convite</Button></div></div></Card>;
  return <Card title={`${name === 'a outra conta' ? 'Você recebeu um convite' : `${name} convidou você`}`}><div className="stack"><p>É um espaço só das duas contas, para recados, fotos, músicas e coisas a dois. Só aparece o que alguém mandar.</p><p className="fine">Quem administra o banco do app consegue abrir os dados pelo painel. Vale para qualquer coisa guardada aqui.</p><div className="actions"><Button kind="main" disabled={busy} onClick={() => act('accept')}>Aceitar</Button><Button kind="text" disabled={busy} onClick={() => act('leave')}>Agora não</Button></div></div></Card>;
}

/** Posts no centro; ao lado, o que está acontecendo agora. */
function Feed() {
  return <div className="us-two"><div className="us-main"><Mural /></div><div className="us-rail"><Listening /><NextPlan /><Lists /></div></div>;
}
function NextPlan() {
  const { items, name } = useUs();
  const me = useMe();
  const { today } = useNow();
  const now = new Date().toISOString(), first = of(items, 'plan').filter((x) => !x.data.off).flatMap((x) => { const t = nextTime(x, now); return t ? [{ p: x, start: t[0] }] : []; }).sort((a, b) => a.start.localeCompare(b.start))[0];
  if (!first) return null;
  const { p } = first, at = local(first.start);
  return <Link to="/us/planos" className="card us-next"><span className="us-when"><small>{WEEKDAYS[weekday(at.day)].slice(0, 3)}</small><b>{Number(at.day.slice(8))}</b></span><span><b>{p.data.title}</b><small>{relativeDay(at.day, today)}, {niceTime(at.time)}{agreed(items, p) ? '' : p.data.by === me ? `, esperando ${name}` : `, ${name} propôs`}</small></span></Link>;
}
function Lists() {
  const { items, us } = useUs();
  const open = of(items, 'item').filter((i) => LISTS.includes(i.data.list ?? '') && !i.data.done).slice(-4).reverse();
  if (!open.length) return null;
  return <section className="card us-few"><header><h2>Para fazer juntos</h2><Link to="/us/listas">ver tudo</Link></header><ul>{open.map((i) => <li key={i.id}><Check on={false} label={`Marcar ${i.data.title}`} onClick={() => us.mark(i, true)} /><span>{i.data.title}</span></li>)}</ul></section>;
}
function Mural() {
  const { items, name, quiet, other, locked } = useUs();
  const { guest } = useStore();
  const { today } = useNow();
  const { us: mine } = useSettings();
  const patch = usePatchUs();
  const [before] = useState(mine?.seen ?? '');
  const [many, setMany] = useState(0);
  const posts = calm(of(items, 'post'), mine?.quietAt).sort((a, b) => shownAt(b).localeCompare(shownAt(a)));
  const newest = posts.filter((p) => !p.mine).map(shownAt)[0] ?? '', shut = quiet ? [] : locked.filter((l) => l.kind === 'post' && l.openAt);
  useEffect(() => { if (newest && newest > (mine?.seen ?? '')) { const t = window.setTimeout(() => patch({ seen: newest }), 1500); return () => window.clearTimeout(t); } }, [newest, mine?.seen]); // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = posts.filter((p) => !p.mine && shownAt(p) > before).length;
  const shown = posts.slice(0, Math.max(12, fresh) + many);
  return <>
    <Compose />
    {!quiet && <Question />}
    {quiet && <p className="note">Modo quietinho ligado. Novidades e avisos esperam até você desligar.</p>}
    {shut.map((l, i) => <p key={i} className="note us-shut">{name} guardou algo para abrir depois: {relativeDay(local(l.openAt!).day, today)}</p>)}
    {shown.length > 0 && <ul className="us-wall">{shown.map((p) => <Post key={p.id} p={p} />)}</ul>}
    <p className="fine center">{posts.length > shown.length ? <Button kind="text" onClick={() => setMany(many + 20)}>ver os anteriores</Button> : posts.length ? 'É tudo por aqui' : `O que você ou ${name} deixar aparece aqui.`}</p>
    {!guest && !!(other?.groups || other?.utts) && <TheirKpop />}
  </>;
}
/** O que a outra pessoa escreveu na chegada, para as datas serem pesquisadas. */
function TheirKpop() {
  const { other, name } = useUs();
  const store = useStore();
  const text = [other!.groups && `Grupos: ${other!.groups}`, other!.utts && `Utts: ${other!.utts}`].filter(Boolean).join('\n');
  return <details className="card"><summary>K-pop de {name}</summary><p className="us-text">{text}</p><div className="actions quiet"><Button kind="text" onClick={() => navigator.clipboard.writeText(text).then(() => store.say('Copiado'), () => undefined)}>copiar</Button></div></details>;
}

const draftKey = (scope: string) => `juki2027:rascunho:${scope}`;
interface Draft { text?: string; card?: UsCard }
const readDraft = (scope: string): Draft => { try { return (JSON.parse(localStorage.getItem(draftKey(scope)) ?? '{}') as Draft | null) ?? {}; } catch { return {}; } };
const saveDraft = (scope: string, d: Draft) => { try { if (d.text || d.card) localStorage.setItem(draftKey(scope), JSON.stringify(d)); else localStorage.removeItem(draftKey(scope)); } catch { /* sem armazenamento */ } };

/** Uma pergunta por semana. A resposta da outra conta só aparece depois da sua. */
function Question() {
  const { items, us, name } = useUs();
  const me = useMe();
  const s = useSettings();
  const { today } = useNow();
  const week = weekStart(today), { mine, theirs } = weekOf(items, 'ask', week);
  const [text, set] = useState('');
  const [edit, setEdit] = useState(false);
  const old = weeksWith(items, 'ask').filter((w) => w < week).map((w) => ({ w, ...weekOf(items, 'ask', w) })).filter((x) => x.mine && x.theirs).slice(0, 30);
  const send = (e: FormEvent) => { e.preventDefault(); if (!text.trim()) return; us.put('item', { list: 'ask', title: questionOf(week), text: text.trim() }, {}, weeklyId('ask', week, me)); setEdit(false); };
  const both = (a: UsRow, b: UsRow) => <ul className="us-replies">{[a, b].map((r) => <li key={r.id}><Face mine={r.mine} /><p><b>{r.mine ? s.name || 'Você' : name}</b> <span>{r.data.text}</span></p></li>)}</ul>;
  return <section className="card us-week-ask" aria-label="Pergunta da semana"><small>Pergunta da semana</small><h2>{questionOf(week)}</h2>
    {mine && theirs ? both(mine, theirs) : mine && !edit ? <p className="fine">Você respondeu: {mine.data.text}. A de {name} aparece quando chegar. <button type="button" className="linkish" onClick={() => { set(mine.data.text ?? ''); setEdit(true); }}>mudar</button></p>
      : <><form className="inline" onSubmit={send}><input aria-label="Sua resposta" placeholder="Sua resposta" maxLength={300} value={text} onChange={(e) => set(e.target.value)} /><Button type="submit" disabled={!text.trim()}>Responder</Button></form>{theirs && <p className="fine">{name} já respondeu. Responda para ver.</p>}</>}
    {old.length > 0 && <details><summary>Perguntas anteriores</summary>{old.map((x) => <div key={x.w} className="us-old"><b>{x.mine!.data.title ?? questionOf(x.w)}</b>{both(x.mine!, x.theirs!)}</div>)}</details>}
  </section>;
}
function Compose() {
  const { us, name } = useUs();
  const store = useStore();
  const [draft] = useState(() => readDraft(store.local.scope));
  const [text, set] = useState(draft.text ?? '');
  const quick = useLocation().search === '?novo=1';
  const [photo, setPhoto] = useState<string>();
  const [card, setCard] = useState<UsCard | undefined>(draft.card);
  const [music, setMusic] = useState(false);
  const [more, setMore] = useState(false);
  const [pin, setPin] = useState(false);
  const [important, setImportant] = useState(false);
  const [day, setDay] = useState('');
  const { today } = useNow();
  const ready = !!(text.trim() || photo || card);
  // Sair da página sem postar não perde o que foi escrito. A foto escolhida não fica guardada.
  useEffect(() => saveDraft(store.local.scope, { text: text.trim() ? text : undefined, card }), [text, card, store]);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    us.put('post', { text: text.trim() || undefined, link: findLink(text), photo: photo ? us.addPhoto(photo) : undefined, card, pin: pin || undefined, important: important || undefined }, { openAt: day > today ? instant(day, '00:00') : undefined });
    store.say(day > today ? 'Guardado até o dia de abrir' : 'Foi para o us');
    set(''); setPhoto(undefined); setCard(undefined); setPin(false); setImportant(false); setMore(false); setDay('');
  };
  return <form className="card us-compose" onSubmit={send}>
    <div className="us-write"><Face mine /><textarea autoFocus={quick} aria-label="Deixar algo aqui" placeholder={name === 'a outra conta' ? 'Deixar algo aqui' : `Mostre algo para ${name}`} rows={ready ? 3 : 1} maxLength={4000} value={text} onChange={(e) => set(e.target.value)} />{!ready && <><ImageButton label="Foto" icon="foto" onPick={setPhoto} /><button type="button" className="icon-btn" aria-label="Música" title="Música" onClick={() => setMusic(true)}><Icon name="musica" /></button></>}</div>
    {photo && <p className="us-shot"><img src={photo} alt="Foto escolhida" /><Button kind="text" onClick={() => setPhoto(undefined)}>tirar</Button></p>}
    {card && <CardView card={card}><button type="button" className="linkish" onClick={() => setCard(undefined)}>Tirar</button></CardView>}
    {more && <><Extras pin={pin} setPin={setPin} important={important} setImportant={setImportant} /><Field label="Abrir só no dia" hint="Até lá, a outra conta sabe que existe, mas não o que é">{(x) => <DateInput id={x} min={addDays(today, 1)} value={day} onPick={setDay} />}</Field></>}
    {ready && <div className="actions"><ImageButton label="Foto" icon="foto" onPick={setPhoto} /><button type="button" className="icon-btn" aria-label="Música" title="Música" onClick={() => setMusic(true)}><Icon name="musica" /></button><Button kind="text" aria-expanded={more} onClick={() => setMore(!more)}>mais opções</Button><Button kind="main" type="submit">Deixar</Button></div>}
    {music && <MusicPicker onClose={() => setMusic(false)} onPick={(s) => { setCard(songCard(s)); setMusic(false); }} />}
  </form>;
}
/** Texto com os links tocáveis. Nada vira HTML. */
export function Linked({ text }: { text: string }) {
  return <p className="us-text">{text.split(/(https?:\/\/[^\s<>"']+)/g).map((t, i) => (i % 2 ? <a key={i} href={t} target="_blank" rel="noreferrer noopener">{t.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)}</a> : t))}</p>;
}
export function Photo({ id }: { id: string }) {
  const src = useUsPhoto(id);
  const [big, set] = useState(false);
  return src ? <><button type="button" className="us-photo" aria-label="Ver a foto maior" onClick={() => set(true)}><img src={src} alt="Foto" /></button>{big && <Sheet title="Foto" onClose={() => set(false)}><img className="us-full" src={src} alt="Foto" /></Sheet>}</> : <span className="us-photo wait" />;
}
/** Um pratinho do diário, com o nome da refeição e o que tinha. */
export const MealPost = ({ id, meal }: { id: string; meal: NonNullable<UsRow['data']['meal']> }) => <figure className="us-meal"><Photo id={id} /><figcaption><b>{meal.name}</b>{meal.what && <span>{meal.what}</span>}</figcaption></figure>;
export const Who = ({ mine }: { mine: boolean }) => { const { name } = useUs(); const s = useSettings(); const n = mine ? s.name || 'Você' : name; return <><Face mine={mine} /><b>{n}</b></>; };

export function Post({ p, still }: { p: UsRow; still?: boolean }) {
  const { items, us } = useUs();
  const me = useMe();
  const when = useWhen();
  const [answer, setAnswer] = useState(false);
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const replies = of(items, 'reply', p.id), reacts = of(items, 'react', p.id), my = reacts.find((r) => r.mine);
  const react = (emoji: string) => { if (my?.data.emoji === emoji) us.remove(my); else us.put('react', { emoji }, { parent: p.id }, `react:${p.id}:${me}`); setOpen(false); };
  const say = (e: FormEvent) => { e.preventDefault(); const t = field.current!.value.trim(); if (!t) return; us.put('reply', { text: t }, { parent: p.id }); setAnswer(false); };
  const { data } = p;
  return <li className="card us-post">
    <header><Who mine={p.mine} /><small>{p.openAt && p.openAt > new Date().toISOString() ? `fechado até ${when(p.openAt).split(',')[0]}` : when(shownAt(p))}</small></header>
    {data.text && <Linked text={data.text} />}
    {data.photo && (!data.card || data.card.type === 'win') && (data.meal ? <MealPost id={data.photo} meal={data.meal} /> : <Photo id={data.photo} />)}
    {data.card && <CardView card={data.card} photo={data.card.type === 'win' ? undefined : data.photo}>{!p.mine && <Keep id={p.id} card={data.card} photo={data.photo} />}</CardView>}
    {!still && <div className="us-tools">
      {reacts.map((r) => <button type="button" key={r.id} className="us-emoji" aria-pressed={r.mine} aria-label={`${r.data.emoji}, ${r.mine ? 'sua reação, tocar para tirar' : 'reagir igual'}`} onClick={() => react(r.data.emoji!)}>{r.data.emoji}</button>)}
      <span className="grow" />
      <button type="button" className="icon-btn" aria-label="Reagir" title="Reagir" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="reagir" /></button>
      <button type="button" className="icon-btn" aria-label="Responder" title="Responder" aria-expanded={answer} onClick={() => setAnswer(!answer)}><Icon name="conversa" /></button>
      {p.mine && <button type="button" className="icon-btn" aria-label="Apagar" title="Apagar" onClick={() => us.remove(p, 'Apagado para as duas contas')}><Icon name="apagar" /></button>}
    </div>}
    {open && <div className="us-faces" role="group" aria-label="Reagir">{EMOJIS.map((e) => <button type="button" key={e} className="us-emoji" aria-pressed={my?.data.emoji === e} onClick={() => react(e)}>{e}</button>)}<input aria-label="Outro emoji" placeholder="outro" onChange={(e) => { const x = firstEmoji(e.target.value); if (x) react(x); }} /></div>}
    {replies.length > 0 && <ul className="us-replies">{replies.map((r) => <li key={r.id}><Face mine={r.mine} /><p><b>{r.mine ? 'Você' : <Name />}</b> <span>{r.data.text}</span>{r.mine && !still && <button type="button" className="linkish" onClick={() => us.remove(r, 'Resposta apagada')}>apagar</button>}</p></li>)}</ul>}
    {answer && <form className="inline" onSubmit={say}><input ref={field} autoFocus aria-label="Resposta" placeholder="Responder" maxLength={500} /><Button type="submit">Enviar</Button></form>}
  </li>;
}
const Name = () => <>{useUs().name}</>;

/** O que está aberto para a outra pessoa, e como sair. */
function Limits({ onClose }: { onClose: () => void }) {
  const u = useUs();
  const { us, name, quiet, items } = u;
  const store = useStore();
  const go = useNavigate();
  const { us: mine } = useSettings();
  const patch = usePatchUs();
  const [look, setLook] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const open = seenByOther(items, new Date().toISOString()), seen = open.filter((i) => i.kind === 'post').reverse();
  const also = ([['wish', 'desejos'], ['busy', 'horários ocupados'], ['plan', 'planos'], ['item', 'itens de lista']] as const).filter(([k]) => open.some((i) => i.kind === k && (k !== 'item' || LISTS.includes(i.data.list ?? '')))).map(([, n]): string => n).concat(profiles(items, LISTENBRAINZ).mine || profiles(items, LASTFM).mine ? ['o que você ouve'] : [], faces(items).mine ? ['sua foto e como você está'] : [], mine?.walk ? ['onde você está no caminho das metas'] : [], sharedHeads(items).length ? ['projetos dos dois'] : [], drsOf(items).length ? ['as drs de vocês'] : []);
  const file = async () => {
    const photos: Record<string, string> = {};
    for (const i of items) if (i.data.photo) { const d = await us.photo(i.data.photo); if (d) photos[i.data.photo] = d; }
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'us', items, photos }, null, 1)], { type: 'application/json' }));
    a.href = url; a.download = 'us.json'; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <Sheet title={`O que ${name} vê`} onClose={onClose}><div className="stack">
    <p>Só o que você manda pelo us. Dinheiro, hábitos, anotações, tarefas e nível não têm como abrir.</p>
    <Toggle label="Modo quietinho" hint={`Segura avisos e novidades. ${name} não fica sabendo`} on={!!quiet} onChange={(v) => void us.setQuiet(v)} />
    <Toggle label="Horários ocupados" hint="Compromissos, tarefas com hora e trabalho fixo: só início e fim, nunca o nome" on={!!mine?.busy} onChange={(busy) => { patch({ busy }); void us.sync(); }} />
    <Toggle label="Caminho das metas" hint="Só onde seu bonequinho está, nunca quais são as metas" on={!!mine?.walk} onChange={(walk) => { patch({ walk }); void us.sync(); }} />
    <Button onClick={() => setLook(!look)}>{look ? 'Fechar a prévia' : `Ver como ${name} vê`}</Button>
    {look && also.length > 0 && <p className="fine">Também: {also.join(', ')}.</p>}
    {look && (seen.length ? <ul className="us-wall">{seen.map((p) => <Post key={p.id} p={{ ...p }} still />)}</ul> : <p className="fine">Nenhum recado seu está aberto agora.</p>)}
    <p className="fine">Quem administra o banco do app consegue abrir os dados pelo painel.</p>
    {leaving ? <div className="note stack tight"><p>Isso apaga o us para as duas contas, sem volta. O que cada pessoa guardou continua com ela.</p><div className="actions"><Button onClick={() => void file()}>Baixar uma cópia antes</Button><Button onClick={async () => { if (await us.link('leave')) { onClose(); store.say('Ligação desfeita'); go('/us'); } }}>Desfazer e apagar</Button><Button kind="text" onClick={() => setLeaving(false)}>Voltar</Button></div></div>
      : <div className="actions quiet"><Button kind="text" onClick={() => setLeaving(true)}>Desfazer a ligação</Button></div>}
  </div></Sheet>;
}

/** Recados fixados na tela Hoje. */
export function UsPins(): ReactNode {
  const { state, items, name } = useUs();
  const { us } = useSettings();
  const patch = usePatchUs();
  if (state !== 'on') return null;
  const pins = calm(of(items, 'post'), us?.quietAt).filter((p) => !p.mine && p.data.pin && !us?.unpinned?.includes(p.id)).slice(-2);
  return pins.map((p) => <section key={p.id} className="tile us-pin"><header><small>{name} deixou aqui</small><Button kind="text" className="mini" aria-label="Tirar da tela Hoje" onClick={() => patch({ unpinned: [...(us?.unpinned ?? []), p.id].slice(-50) })}>tirar</Button></header>{p.data.text && <Linked text={p.data.text} />}{p.data.photo && !p.data.card && (p.data.meal ? <MealPost id={p.data.photo} meal={p.data.meal} /> : <Photo id={p.data.photo} />)}{p.data.card && <CardView card={p.data.card} photo={p.data.photo}><Keep id={p.id} card={p.data.card} photo={p.data.photo} /></CardView>}</section>);
}
/** Um ponto no menu, sem número, quando há algo novo no feed ou uma proposta nova em Planos. */
export function UsDot({ at }: { at?: 'feed' | 'planos' }) {
  const { state, mine, items, quiet } = useUs();
  const { us } = useSettings();
  const { pathname } = useLocation();
  const me = useMe();
  const plan = at !== 'feed' && pathname !== '/us/planos' && state === 'on' && !quiet && waiting(items, me, new Date().toISOString()).some((p) => p.updatedAt > (us?.plans ?? ''));
  const on = plan || at !== 'planos' && pathname !== '/us' && !quiet && ((state === 'invited' && !mine) || (state === 'on' && of(items, 'post').some((p) => !p.mine && shownAt(p) > (us?.seen ?? ''))));
  return on ? <i className="us-dot"><span className="sr">, novidade</span></i> : null;
}
