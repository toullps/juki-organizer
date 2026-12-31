import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import * as A from '../core/actions';
import { addDays, niceTime, relativeDay } from '../core/dates';
import { findLink } from '../core/link';
import { settingsOf } from '../core/model';
import { calm, firstEmoji, instant, LASTFM, lastfmOf, lastfmUser, local, of, seenByOther, shownAt, type UsCard, type UsRow } from '../core/us';
import type { Heard, Listener } from '../../functions/api/lastfm';
import { cloud } from '../data/cloud';
import { useNow, useSettings, useStore } from '../app/store';
import { useUs, useUsPhoto } from '../app/us';
import { Button, Card, DateInput, Empty, Field, Icon, Pick, Sheet, Toggle } from '../ui/kit';
import { ImageButton } from '../ui/photos';
import { CardView, Extras, Keep, MusicPicker, songCard } from './Mandar';
import { PageTitle } from './parts';
import { Album, Desejos, Juntos, Listas, Planos } from './UsJuntos';

const EMOJIS = ['❤️', '🥹', '😂', '🔥', '👏', '😭', '🖤', '👀'];
export const useMe = () => useStore().local.scope;
export const useWhen = () => { const { today } = useNow(); return (iso: string) => { const l = local(iso); return `${relativeDay(l.day, today)}, ${niceTime(l.time)}`; }; };
export const usePatchUs = () => { const store = useStore(); return (f: NonNullable<ReturnType<typeof settingsOf>['us']>) => store.run((d, c) => A.saveSettings(d, c, { us: { ...settingsOf(d).us, ...f } })); };

const TABS = ['Mural', 'Planos', 'Listas', 'Juntos', 'Desejos', 'Álbum'] as const;
export function UsPage() {
  const u = useUs();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Mural');
  const [sheet, setSheet] = useState(false);
  if (u.state !== 'on') return <><PageTitle icon="us" title="us" /><Door /></>;
  return <>
    <PageTitle icon="us" title="us"><Button kind="text" onClick={() => setSheet(true)}>O que {u.name} vê</Button></PageTitle>
    {u.offline && <p className="fine">Sem conexão. O que você escrever sobe depois.</p>}
    <Pick className="us-tabs" label="Partes do us" value={tab} options={TABS.map((t) => [t, t] as const)} onPick={(t) => setTab(t ?? 'Mural')} />
    {tab === 'Mural' ? <div className="us-two"><div className="us-main"><Mural /></div><Listening /></div> : tab === 'Planos' ? <Planos /> : tab === 'Listas' ? <Listas /> : tab === 'Juntos' ? <Juntos /> : tab === 'Desejos' ? <Desejos /> : <Album />}
    {sheet && <Limits onClose={() => setSheet(false)} />}
  </>;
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

/** O que os dois andam ouvindo. Atualiza enquanto a página está aberta. */
function Listening() {
  const { items, name, quiet } = useUs();
  const { mine, theirs } = lastfmOf(items);
  const [got, set] = useState<Listener[]>();
  const [fail, setFail] = useState<'net' | 'key'>();
  const [edit, setEdit] = useState(false);
  const users = [theirs, mine].filter((u): u is string => !!u), key = users.join(' ');
  useEffect(() => {
    if (!key) return;
    let on = true;
    const load = () => { if (!document.hidden) hearing(key.split(' ')).then((p) => { if (on) { set(p); setFail(undefined); } }, (e: Error) => on && setFail(e.message === '503' ? 'key' : 'net')); };
    load();
    const t = window.setInterval(load, 60_000);
    document.addEventListener('visibilitychange', load);
    return () => { on = false; window.clearInterval(t); document.removeEventListener('visibilitychange', load); };
  }, [key]);
  if (quiet) return null;
  return <section className="us-fm" aria-label="Ouvindo">
    <header><h2>Ouvindo</h2><Button kind="text" className="mini" onClick={() => setEdit(true)}>{users.length ? 'mudar' : 'pôr o Last.fm'}</Button></header>
    {!users.length && <p className="fine">Mostra aqui o que vocês dois andam ouvindo no Last.fm.</p>}
    {users.map((u) => <Listens key={u} who={u === mine ? 'Você' : name} user={u} p={got?.find((x) => x.user.toLowerCase() === u.toLowerCase())} fail={fail} />)}
    {!!got && <p className="fine us-by"><a href="https://www.last.fm" target="_blank" rel="noreferrer noopener">powered by AudioScrobbler and Last.fm</a>. Capas do Spotify.</p>}
    {edit && <LastfmSheet onClose={() => setEdit(false)} />}
  </section>;
}
function Listens({ who, user, p, fail }: { who: string; user: string; p?: Listener; fail?: 'net' | 'key' }) {
  const when = useWhen();
  const [first, ...rest] = p?.tracks ?? [];
  const link = (t: Heard) => <a href={t.link} target="_blank" rel="noreferrer noopener">{t.title}</a>;
  return <section className="us-hear">
    <h3><a href={`https://www.last.fm/user/${user}`} target="_blank" rel="noreferrer noopener">{who}</a></h3>
    {!p ? <p className="fine">{fail === 'key' ? <a href={`https://www.last.fm/user/${user}`} target="_blank" rel="noreferrer noopener">ver o perfil no Last.fm</a> : fail ? 'Não consegui abrir o Last.fm agora.' : 'Procurando…'}</p>
      : p.error ? <p className="fine">{p.error === 'hidden' ? 'As músicas recentes estão escondidas neste perfil.' : p.error === 'missing' ? 'Não achei este perfil.' : 'O Last.fm não respondeu agora.'}</p>
      : !first ? <p className="fine">Nada por aqui ainda.</p>
      : <><div className="us-now">{first.cover && first.listen ? <a href={first.listen} target="_blank" rel="noreferrer noopener" aria-label={`Ouvir ${first.title} no Spotify`}><img src={first.cover} alt="" referrerPolicy="no-referrer" /></a> : <span className="us-pic"><Icon name="musica" /></span>}<div><b>{link(first)}</b><span>{first.artist}</span><small className={first.now ? 'on' : ''}>{first.now ? 'tocando agora' : first.at ? when(first.at) : ''}</small></div></div>
        <ul>{rest.slice(0, 4).map((t, i) => <li key={`${t.link}${i}`}><span>{link(t)}</span><small>{t.artist}</small></li>)}</ul>
        {p.top.length > 0 && <p className="fine us-top">Na semana: {p.top.join(', ')}</p>}</>}
  </section>;
}
function LastfmSheet({ onClose }: { onClose: () => void }) {
  const { us, items, name } = useUs();
  const store = useStore();
  const now = lastfmOf(items);
  const [mine, setMine] = useState(now.mine ?? '');
  const [theirs, setTheirs] = useState(now.theirs ?? '');
  const save = (e: FormEvent) => {
    e.preventDefault();
    const a = mine.trim() ? lastfmUser(mine) : '', b = theirs.trim() ? lastfmUser(theirs) : '';
    if (a === undefined || b === undefined) return store.say('Use o nome do perfil ou o link do Last.fm.');
    const own = now.row?.mine ?? true;
    us.put('item', { list: LASTFM, title: own ? a : b, note: own ? b : a }, {}, LASTFM);
    onClose();
  };
  return <Sheet title="Last.fm" onClose={onClose}><form className="stack" onSubmit={save}>
    <Field label="O seu">{(x) => <input id={x} autoCapitalize="none" placeholder="Nome ou link do perfil" value={mine} onChange={(e) => setMine(e.target.value)} />}</Field>
    <Field label={`O de ${name}`}>{(x) => <input id={x} autoCapitalize="none" placeholder="Nome ou link do perfil" value={theirs} onChange={(e) => setTheirs(e.target.value)} />}</Field>
    <p className="fine">Aparece só o que já é público no perfil. Para tirar, apague o nome.</p>
    <div className="actions"><Button kind="main" type="submit">Guardar</Button></div>
  </form></Sheet>;
}
async function hearing(users: string[]): Promise<Listener[]> {
  const token = (await cloud?.auth.getSession())?.data.session?.access_token;
  const r = await fetch(`/api/lastfm?${new URLSearchParams(users.map((u) => ['u', u]))}`, { headers: { Authorization: `Bearer ${token ?? ''}` }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok || !/json/.test(r.headers.get('content-type') ?? '')) throw new Error(String(r.status));
  return ((await r.json()) as { people: Listener[] }).people;
}

function Mural() {
  const { items, name, quiet, other, locked } = useUs();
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
    {quiet && <p className="note">Modo quietinho ligado. Novidades e avisos esperam até você desligar.</p>}
    {shut.map((l, i) => <p key={i} className="note us-shut">{name} guardou algo para abrir depois: {relativeDay(local(l.openAt!).day, today)}</p>)}
    {shown.length > 0 && <ul className="us-wall">{shown.map((p) => <Post key={p.id} p={p} />)}</ul>}
    <p className="fine center">{posts.length > shown.length ? <Button kind="text" onClick={() => setMany(many + 20)}>ver os anteriores</Button> : posts.length ? 'É tudo por aqui' : `O que você ou ${name} deixar aparece aqui.`}</p>
    {!!(other?.groups || other?.utts) && <TheirKpop />}
  </>;
}
/** O que a outra pessoa escreveu na chegada, para as datas serem pesquisadas. */
function TheirKpop() {
  const { other, name } = useUs();
  const store = useStore();
  const text = [other!.groups && `Grupos: ${other!.groups}`, other!.utts && `Utts: ${other!.utts}`].filter(Boolean).join('\n');
  return <details className="card"><summary>K-pop de {name}</summary><p className="us-text">{text}</p><div className="actions quiet"><Button kind="text" onClick={() => navigator.clipboard.writeText(text).then(() => store.say('Copiado'), () => undefined)}>copiar</Button></div></details>;
}

function Compose() {
  const { us } = useUs();
  const store = useStore();
  const [text, set] = useState('');
  const [photo, setPhoto] = useState<string>();
  const [card, setCard] = useState<UsCard>();
  const [music, setMusic] = useState(false);
  const [more, setMore] = useState(false);
  const [pin, setPin] = useState(false);
  const [important, setImportant] = useState(false);
  const [day, setDay] = useState('');
  const { today } = useNow();
  const ready = !!(text.trim() || photo || card);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    us.put('post', { text: text.trim() || undefined, link: findLink(text), photo: photo ? us.addPhoto(photo) : undefined, card, pin: pin || undefined, important: important || undefined }, { openAt: day > today ? instant(day, '00:00') : undefined });
    store.say(day > today ? 'Guardado até o dia de abrir' : 'Foi para o us');
    set(''); setPhoto(undefined); setCard(undefined); setPin(false); setImportant(false); setMore(false); setDay('');
  };
  return <form className="card us-compose" onSubmit={send}>
    <textarea aria-label="Deixar algo aqui" placeholder="Deixar algo aqui" rows={ready ? 3 : 1} maxLength={4000} value={text} onChange={(e) => set(e.target.value)} />
    {photo && <p className="us-shot"><img src={photo} alt="Foto escolhida" /><Button kind="text" onClick={() => setPhoto(undefined)}>tirar</Button></p>}
    {card && <CardView card={card}><button type="button" className="linkish" onClick={() => setCard(undefined)}>Tirar</button></CardView>}
    {more && <><Extras pin={pin} setPin={setPin} important={important} setImportant={setImportant} /><Field label="Abrir só no dia" hint="Até lá, a outra conta sabe que existe, mas não o que é">{(x) => <DateInput id={x} min={addDays(today, 1)} value={day} onPick={setDay} />}</Field></>}
    <div className="actions"><ImageButton label="Foto" onPick={setPhoto} /><Button onClick={() => setMusic(true)}>Música</Button>{ready && <Button kind="text" aria-expanded={more} onClick={() => setMore(!more)}>mais opções</Button>}<Button kind="main" type="submit" disabled={!ready}>Deixar</Button></div>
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
export const Who = ({ mine }: { mine: boolean }) => { const { name } = useUs(); const s = useSettings(); const n = mine ? s.name || 'Você' : name; return <><i className={`face ${mine ? 't0' : 't5'}`} aria-hidden="true">{n === 'a outra conta' ? '·' : n.slice(0, 1).toUpperCase()}</i><b>{mine ? 'Você' : n}</b></>; };

export function Post({ p, still }: { p: UsRow; still?: boolean }) {
  const { items, us } = useUs();
  const me = useMe();
  const when = useWhen();
  const [answer, setAnswer] = useState(false);
  const [faces, setFaces] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const replies = of(items, 'reply', p.id), reacts = of(items, 'react', p.id), my = reacts.find((r) => r.mine);
  const react = (emoji: string) => { if (my?.data.emoji === emoji) us.remove(my); else us.put('react', { emoji }, { parent: p.id }, `react:${p.id}:${me}`); setFaces(false); };
  const say = (e: FormEvent) => { e.preventDefault(); const t = field.current!.value.trim(); if (!t) return; us.put('reply', { text: t }, { parent: p.id }); setAnswer(false); };
  const { data } = p;
  return <li className="us-post">
    <header><Who mine={p.mine} /><small>{p.openAt && p.openAt > new Date().toISOString() ? `fechado até ${when(p.openAt).split(',')[0]}` : when(shownAt(p))}</small></header>
    {data.text && <Linked text={data.text} />}
    {data.photo && !data.card && <Photo id={data.photo} />}
    {data.card && <CardView card={data.card} photo={data.photo}>{!p.mine && <Keep id={p.id} card={data.card} photo={data.photo} />}</CardView>}
    {replies.length > 0 && <ul className="us-replies">{replies.map((r) => <li key={r.id}><b>{r.mine ? 'Você' : <Name />}</b> <span>{r.data.text}</span>{r.mine && !still && <button type="button" className="linkish" onClick={() => us.remove(r, 'Resposta apagada')}>apagar</button>}</li>)}</ul>}
    {!still && <div className="us-tools">
      {reacts.map((r) => <button type="button" key={r.id} className="us-emoji" aria-pressed={r.mine} aria-label={`${r.data.emoji}, ${r.mine ? 'sua reação, tocar para tirar' : 'reagir igual'}`} onClick={() => react(r.data.emoji!)}>{r.data.emoji}</button>)}
      <button type="button" className="linkish" aria-expanded={faces} onClick={() => setFaces(!faces)}>Reagir</button>
      <button type="button" className="linkish" aria-expanded={answer} onClick={() => setAnswer(!answer)}>Responder</button>
      {p.mine && <button type="button" className="linkish" onClick={() => us.remove(p, 'Apagado para as duas contas')}>Apagar</button>}
    </div>}
    {faces && <div className="us-faces" role="group" aria-label="Reagir">{EMOJIS.map((e) => <button type="button" key={e} className="us-emoji" aria-pressed={my?.data.emoji === e} onClick={() => react(e)}>{e}</button>)}<input aria-label="Outro emoji" placeholder="outro" onChange={(e) => { const x = firstEmoji(e.target.value); if (x) react(x); }} /></div>}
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
  const also = ([['wish', 'desejos'], ['watch', 'séries e leituras'], ['progress', 'onde você está nelas'], ['note', 'comentários já abertos'], ['busy', 'horários ocupados'], ['focus', 'foco ligado'], ['plan', 'planos'], ['item', 'itens de lista'], ['voucher', 'vales']] as const).filter(([k]) => open.some((i) => i.kind === k && i.id !== LASTFM)).map(([, n]): string => n).concat(lastfmOf(items).mine ? ['seu Last.fm'] : []);
  const file = async () => {
    const photos: Record<string, string> = {};
    for (const i of items) if (i.data.photo) { const d = await us.photo(i.data.photo); if (d) photos[i.data.photo] = d; }
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'us', items, photos }, null, 1)], { type: 'application/json' }));
    a.href = url; a.download = 'us.json'; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <Sheet title={`O que ${name} vê`} onClose={onClose}><div className="stack">
    <p>Só o que você manda pelo us. Dinheiro, hábitos, anotações, tarefas e nível não têm como abrir.</p>
    <Toggle label="Modo quietinho" hint={`Segura avisos e novidades. ${name} não fica sabendo`} on={!!quiet} onChange={(v) => void us.setQuiet(v)} />
    <Toggle label="Horários ocupados" hint="Só início e fim, para achar um horário. Nunca o motivo" on={!!mine?.busy} onChange={(busy) => { patch({ busy }); void us.sync(); }} />
    <Toggle label="Quando estou focando" hint="Em qualquer foco do app, sem o nome da tarefa" on={!!mine?.focus} onChange={(focus) => patch({ focus })} />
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
  return pins.map((p) => <section key={p.id} className="tile us-pin"><header><small>{name} deixou aqui</small><Button kind="text" className="mini" aria-label="Tirar da tela Hoje" onClick={() => patch({ unpinned: [...(us?.unpinned ?? []), p.id].slice(-50) })}>tirar</Button></header>{p.data.text && <Linked text={p.data.text} />}{p.data.photo && !p.data.card && <Photo id={p.data.photo} />}{p.data.card && <CardView card={p.data.card} photo={p.data.photo}><Keep id={p.id} card={p.data.card} photo={p.data.photo} /></CardView>}</section>);
}
/** Um ponto no menu, sem número, quando há algo novo. */
export function UsDot() {
  const { state, mine, items, quiet } = useUs();
  const { us } = useSettings();
  const { pathname } = useLocation();
  const on = pathname !== '/us' && !quiet && ((state === 'invited' && !mine) || (state === 'on' && of(items, 'post').some((p) => !p.mine && shownAt(p) > (us?.seen ?? ''))));
  return on ? <i className="us-dot"><span className="sr">, novidade</span></i> : null;
}
