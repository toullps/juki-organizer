import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { profileOf, type Heard } from '../core/listens';
import { LASTFM, LISTENBRAINZ, of, profileName, profiles, shownAt, weeklyId, weekOf, weeksWith, type UsCard, type UsRow } from '../core/us';
import { shortDay, weekStart } from '../core/dates';
import { useHearing, type Hearing } from '../app/ouvido';
import { useNow, useSettings, useStore } from '../app/store';
import { useUs } from '../app/us';
import { Button, Field, Icon, Sheet } from '../ui/kit';
import { Capa } from './Capa';
import { coverUrl, Keep, MusicPicker, songCard, type Song } from './Mandar';
import { Painel } from './Relatorio';
import { Face, useMe, useWhen } from './Us';

const Out = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>;

const why = (linked: boolean, p: Hearing) => (!linked ? 'As músicas ainda não estão ligadas.' : p.waiting ? 'Procurando…' : p.error === 'missing' ? 'Não achei este nome no ListenBrainz.' : p.error ? 'O serviço de música não respondeu agora.' : 'Nenhuma música chegou ainda.');
const Disc = ({ t }: { t: Heard }) => <Capa cover={t.cover} want={{ kind: 'song', title: t.title, artist: t.artist }} />;
/** A capa como um cd: gira enquanto a música toca. */
const Cd = ({ t }: { t: Heard }) => <span className={`mu-cd ${t.now ? 'on' : ''}`}><Disc t={t} /></span>;
const Now = () => <span className="us-bars"><i /><i /><i /><span className="sr">tocando agora</span></span>;

/** No feed, só a música de agora de cada um. */
export function Listening() {
  const { items, quiet } = useUs();
  const lb = profiles(items, LISTENBRAINZ), fm = profiles(items, LASTFM), mine = lb.mine ?? fm.mine, theirs = lb.theirs ?? fm.theirs;
  if (quiet) return null;
  return <section className="card us-fm" aria-label="Ouvindo agora"><header><h2>Ouvindo agora</h2><Link to="/us/musicas">{mine ? 'ver tudo' : 'ligar as suas'}</Link></header>
    {(theirs || mine) ? <><Song key={`t${lb.theirs}${fm.theirs}`} mine={false} user={lb.theirs} lastfm={fm.theirs} /><Song key={`m${lb.mine}${fm.mine}`} mine user={lb.mine} lastfm={fm.mine} /></> : <p className="fine">Mostra aqui o que vocês dois andam ouvindo.</p>}</section>;
}
function Song({ mine, user, lastfm }: { mine: boolean; user?: string; lastfm?: string }) {
  const when = useWhen();
  const p = useHearing(mine, user, lastfm, 2), t = p.tracks[0];
  return <div className="us-song"><Face mine={mine} />{t ? <>{t.now ? <Cd t={t} /> : <Disc t={t} />}<div><b><Out href={t.link}>{t.title}</Out></b><span>{t.artist}</span></div>{t.now ? <Now /> : t.at && <small>{when(t.at).replace(/^hoje, /, '')}</small>}</> : <p className="fine">{why(!!(user || lastfm), p)}</p>}</div>;
}

/** Página Músicas: um painel com o que os dois ouvem, a música da semana e as que foram mandadas no feed. */
export function Musicas({ nav }: { nav: ReactNode }) {
  const { items, name, quiet, us } = useUs();
  const store = useStore();
  const s = useSettings();
  const lb = profiles(items, LISTENBRAINZ), fm = profiles(items, LASTFM);
  const [edit, setEdit] = useState(false);
  const [find, setFind] = useState(false);
  const sent = quiet ? [] : of(items, 'post').filter((p) => p.data.card?.type === 'music' && shownAt(p) <= new Date().toISOString()).sort((a, b) => shownAt(b).localeCompare(shownAt(a))).slice(0, 24);
  const post = (song: Song) => { const row = us.put('post', { card: songCard(song) }); store.say('Foi para o feed', () => { us.remove(row); store.dismiss(); }); };
  const any = !!(lb.mine || lb.theirs || fm.mine || fm.theirs);
  return <>
    {nav}
    <header className="mu-top"><h1>Olá{s.name ? <>, <em>{s.name}!</em></> : '!'}</h1>
      <button type="button" className="mu-find" onClick={() => setFind(true)}><Icon name="busca" /><span>Mandar uma música para {name}</span></button>
      <button type="button" className="icon-btn" aria-label="Mudar os perfis" title="Mudar os perfis" onClick={() => setEdit(true)}><Icon name="ajustes" /></button></header>
    {!quiet && !fm.mine && !lb.mine && <div className="actions"><Button kind="main" onClick={() => setEdit(true)}>Ligar as suas músicas</Button></div>}
    {!quiet && any && <Painel key={`${lb.mine}${fm.mine}${lb.theirs}${fm.theirs}`} lbMine={lb.mine} lbTheirs={lb.theirs} fmMine={fm.mine} fmTheirs={fm.theirs} post={post} week={<SongWeek />} />}
    {!quiet && !any && <SongWeek />}
    <section className="mu-sec"><h2>Mandadas no feed</h2>{sent.length ? <ul className="mu-tiles">{sent.map((p) => <li key={p.id}><Tile card={p.data.card!}><small><Face mine={p.mine} />{p.data.text?.slice(0, 80) || (p.mine ? 'Você' : name)}</small></Tile></li>)}</ul> : <button type="button" className="mu-blank" onClick={() => setFind(true)}><Icon name="musica" scale={3} /><span>As músicas e álbuns que vocês mandarem ficam aqui.</span><b>Mandar uma música</b></button>}</section>
    {edit && <ProfilesSheet onClose={() => setEdit(false)} />}
    {find && <MusicPicker onClose={() => setFind(false)} onPick={(x) => { post(x); setFind(false); }} />}
  </>;
}
/** A faixa do que cada um está ouvindo, ou ouviu por último. */
export function Agora({ sides, post }: { sides: { mine: boolean; who: string; on: boolean; h: Hearing }[]; post: (s: Song) => void }) {
  const when = useWhen();
  return <section className="mu-now" aria-label="Ouvindo agora">{sides.map(({ mine, who, on, h }) => { const t = h.tracks[0]; return <div key={who} className="us-song">
    {t ? <><Cd t={t} /><div><small>{who}{t.now ? ', agora' : t.at && `, ${when(t.at).replace(/^hoje, /, '')}`}</small><b><Out href={t.link}>{t.title}</Out></b><span>{t.artist}</span></div>{t.now && <Now />}{mine && <button type="button" className="icon-btn" aria-label={`Mandar ${t.title} no feed`} title="Mandar no feed" onClick={() => post({ type: 'track', title: t.title, artist: t.artist, link: t.link })}><Icon name="desejo" /></button>}</>
      : <><Face mine={mine} /><p className="fine">{who}: {why(on, h).toLowerCase()}</p></>}</div>; })}</section>;
}
const artistOf = (c: UsCard) => (c.copy as { creator?: string } | undefined)?.creator ?? c.sub?.split(' · ')[1] ?? '';
const Art = ({ card: c }: { card: UsCard }) => <Capa cover={coverUrl(c.cover)} want={{ kind: c.sub?.startsWith('Álbum') ? 'album' : 'song', title: c.title, artist: artistOf(c) }} />;
/** Uma música mandada, como capa grande. */
function Tile({ card: c, children }: { card: UsCard; children: ReactNode }) {
  const body = <><Art card={c} /><b>{c.title}</b>{artistOf(c) && <span>{artistOf(c)}</span>}</>;
  return <>{c.link ? <Out href={c.link}>{body}</Out> : <div>{body}</div>}{children}</>;
}
/** Cada um escolhe uma música por semana. As anteriores viram a lista dos dois. */
function SongWeek() {
  const { items, us, name } = useUs();
  const me = useMe();
  const { today } = useNow();
  const [open, set] = useState(false);
  const week = weekStart(today), now = weekOf(items, 'song', week);
  const old = weeksWith(items, 'song').filter((w) => w < week).flatMap((w) => { const x = weekOf(items, 'song', w); return [x.theirs, x.mine].filter((r) => !!r?.data.card).map((r) => ({ w, r: r! })); }).slice(0, 104);
  const side = (r: UsRow | undefined, mine: boolean) => { const c = r?.data.card; return <div className={`mu-week ${mine ? '' : 'b'} ${c ? '' : 'none'}`}>
    {c ? <span className="mu-disc"><i aria-hidden="true" /><Art card={c} /></span> : <span className="mu-disc"><i aria-hidden="true" /><span className="us-pic"><Icon name="musica" scale={3} /></span></span>}
    <div><small><Face mine={mine} />{mine ? 'Você' : name}</small>{c ? <><h3>{c.title}</h3>{artistOf(c) && <p>{artistOf(c)}</p>}</> : <p>{mine ? 'Qual é a sua desta semana?' : 'Ainda não escolheu.'}</p>}
      <div className="us-links">{c?.link && <a className="btn" href={c.link} target="_blank" rel="noreferrer noopener">Ouvir</a>}{mine ? <Button kind={c ? 'text' : 'plain'} onClick={() => set(true)}>{c ? 'Trocar' : 'Escolher'}</Button> : c && <Keep id={r!.id} card={c} />}</div></div></div>; };
  return <section className="mu-sec"><h2>Música da semana</h2><div className="us-both">{side(now.mine, true)}{side(now.theirs, false)}</div>
    {old.length > 0 && <details><summary>Das outras semanas ({old.length})</summary><ul className="mu-tiles">{old.map(({ w, r }) => <li key={r.id}><Tile card={r.data.card!}><small><Face mine={r.mine} />semana de {shortDay(w)}</small></Tile></li>)}</ul></details>}
    {open && <MusicPicker onClose={() => set(false)} onPick={(s) => { us.put('item', { list: 'song', title: s.title, card: songCard(s) }, {}, weeklyId('song', week, me)); set(false); }} />}
  </section>;
}
/** As últimas cinco de um dos dois. */
export function Listens({ who, mine, user, lastfm, h: p }: { who: string; mine: boolean; user?: string; lastfm?: string; h: Hearing }) {
  const when = useWhen();
  return <section className="mu-last">
    <header><Face mine={mine} /><h3>{who}</h3><small>{lastfm && <Out href={`https://www.last.fm/user/${lastfm}`}>Last.fm</Out>}{lastfm && user && ' · '}{user && <Out href={profileOf(user)}>ListenBrainz</Out>}</small></header>
    {!p.tracks.length ? <p className="fine">{why(!!(user || lastfm), p)}</p>
      : <ul className="mu-tiles">{p.tracks.map((t, i) => <li key={`${t.link}${i}`}><Out href={t.link}><Disc t={t} /><b>{t.title}</b><span>{t.artist}</span></Out>{t.now ? <small><Now />agora</small> : t.at && <small>{when(t.at).replace(/^hoje, /, '')}</small>}</li>)}</ul>}
  </section>;
}
function ProfilesSheet({ onClose }: { onClose: () => void }) {
  const { us, items, name } = useUs();
  const store = useStore();
  const lb = profiles(items, LISTENBRAINZ), fm = profiles(items, LASTFM);
  const [f, set] = useState({ lbMine: lb.mine ?? '', lbTheirs: lb.theirs ?? '', fmMine: fm.mine ?? '', fmTheirs: fm.theirs ?? '' });
  const box = (label: string, k: keyof typeof f, hint?: string) => <Field label={label} hint={hint}>{(x) => <input id={x} autoCapitalize="none" placeholder="Nome ou link do perfil" value={f[k]} onChange={(e) => set({ ...f, [k]: e.target.value })} />}</Field>;
  const save = (e: FormEvent) => {
    e.preventDefault();
    const pair = (s: typeof LASTFM | typeof LISTENBRAINZ, a: string, b: string) => [a, b].map((t) => (t.trim() ? profileName(s, t) : ''));
    const l = pair(LISTENBRAINZ, f.lbMine, f.lbTheirs), m = pair(LASTFM, f.fmMine, f.fmTheirs);
    if ([...l, ...m].includes(undefined)) return store.say('Use só o nome do perfil ou o link dele.');
    for (const [id, row, [a, b]] of [[LISTENBRAINZ, lb.row, l], [LASTFM, fm.row, m]] as const) {
      const own = row?.mine ?? true, title = own ? a : b, note = own ? b : a;
      if (title !== (row?.data.title ?? '') || note !== (row?.data.note ?? '')) us.put('item', { list: id, title, note }, {}, id);
    }
    onClose();
  };
  return <Sheet title="Músicas" onClose={onClose}><form className="stack" onSubmit={save}>
    {box('O seu Last.fm', 'fmMine', 'Basta ele para a música de agora e o relatório')}
    <p className="fine">Opcional, para o relatório contar também o que você ouviu antes:</p>
    <ol className="us-steps"><li>Crie uma conta grátis no <Out href="https://listenbrainz.org/login/">ListenBrainz</Out>.</li><li>Na <Out href="https://listenbrainz.org/settings/music-services/details/">página de serviços</Out> de lá, ligue o Last.fm ou o Spotify.</li><li>Escreva aqui o nome do seu perfil.</li></ol>
    {box('O seu ListenBrainz', 'lbMine')}
    <details><summary>Outros perfis</summary><div className="stack">{box(`ListenBrainz de ${name}`, 'lbTheirs')}{box(`Last.fm de ${name}`, 'fmTheirs')}</div></details>
    <p className="fine">O que você ouve no Last.fm e no ListenBrainz é público, e o app anota as músicas do Last.fm para vocês dois. Para tirar daqui, apague o nome e o que foi anotado sai também.</p>
    <div className="actions"><Button kind="main" type="submit">Guardar</Button></div>
  </form></Sheet>;
}
