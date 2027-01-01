import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { hear, profileOf, type Heard, type Listener } from '../core/listens';
import { LASTFM, LISTENBRAINZ, of, profileName, profiles, shownAt, weeklyId, weekOf, weeksWith, type UsRow } from '../core/us';
import { shortDay, weekStart } from '../core/dates';
import { useNow, useStore } from '../app/store';
import { playsOf, useUs } from '../app/us';
import { Button, Field, Sheet } from '../ui/kit';
import { Capa } from './Capa';
import { CardView, Keep, MusicPicker, songCard } from './Mandar';
import { Relatorio } from './Relatorio';
import { Face, useMe, useWhen } from './Us';

const Out = ({ href, children }: { href: string; children: string }) => <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>;

/** Atualiza enquanto a página está aberta. */
function useHeard(mine: boolean, user?: string, lastfm?: string): Listener | undefined {
  const [p, set] = useState<Listener>();
  useEffect(() => {
    if (!user && !lastfm) return;
    let on = true;
    // Uma falha passageira não apaga o que já estava na tela.
    const load = () => { if (!document.hidden) void hear(user, lastfm, playsOf(2).then((l) => l.filter((x) => x.mine === mine).slice(0, 8))).then((x) => on && set((old) => (x.error === 'busy' && old?.tracks.length ? old : x))); };
    load();
    const t = window.setInterval(load, 60_000);
    document.addEventListener('visibilitychange', load);
    return () => { on = false; window.clearInterval(t); document.removeEventListener('visibilitychange', load); };
  }, [mine, user, lastfm]);
  return p;
}
const why = (linked: boolean, p: Listener | undefined) => (!linked ? 'As músicas ainda não estão ligadas.' : !p ? 'Procurando…' : p.error === 'missing' ? 'Não achei este nome no ListenBrainz.' : p.error ? 'O serviço de música não respondeu agora.' : 'Nenhuma música chegou ainda.');
const Disc = ({ t }: { t: Heard }) => <Capa cover={t.cover} want={{ kind: 'song', title: t.title, artist: t.artist }} />;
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
  const p = useHeard(mine, user, lastfm), t = p?.tracks[0];
  return <div className="us-song"><Face mine={mine} />{t ? <><Disc t={t} /><div><b><Out href={t.link}>{t.title}</Out></b><span>{t.artist}</span></div>{t.now ? <Now /> : t.at && <small>{when(t.at).replace(/^hoje, /, '')}</small>}</> : <p className="fine">{why(!!(user || lastfm), p)}</p>}</div>;
}

/** Página Músicas: as últimas de cada um e as que foram mandadas no feed. */
export function Musicas() {
  const { items, name, quiet } = useUs();
  const lb = profiles(items, LISTENBRAINZ), fm = profiles(items, LASTFM);
  const [edit, setEdit] = useState(false);
  const sent = quiet ? [] : of(items, 'post').filter((p) => p.data.card?.type === 'music' && shownAt(p) <= new Date().toISOString()).sort((a, b) => shownAt(b).localeCompare(shownAt(a))).slice(0, 24);
  return <>
    <div className="actions"><Button onClick={() => setEdit(true)}>{lb.mine || fm.mine ? 'Mudar os perfis' : 'Ligar as suas'}</Button></div>
    {!quiet && <SongWeek />}
    {!quiet && <div className="us-both"><Listens key={`m${lb.mine}${fm.mine}`} who="Você" mine user={lb.mine} lastfm={fm.mine} /><Listens key={`t${lb.theirs}${fm.theirs}`} who={name} mine={false} user={lb.theirs} lastfm={fm.theirs} /></div>}
    {!quiet && (lb.mine || lb.theirs || fm.mine || fm.theirs) && <Relatorio mine={lb.mine} theirs={lb.theirs} fmMine={fm.mine} fmTheirs={fm.theirs} />}
    <section><h2 className="part">Mandadas no feed</h2>{sent.length ? <ul className="us-grid">{sent.map((p) => <li key={p.id}><CardView card={p.data.card!} photo={p.data.photo}><small className="us-from"><Face mine={p.mine} />{p.data.text?.slice(0, 80)}</small></CardView></li>)}</ul> : <p className="fine">As músicas e álbuns que vocês mandarem ficam aqui.</p>}</section>
    {edit && <ProfilesSheet onClose={() => setEdit(false)} />}
  </>;
}
/** Cada um escolhe uma música por semana. As anteriores viram a lista dos dois. */
function SongWeek() {
  const { items, us, name } = useUs();
  const me = useMe();
  const { today } = useNow();
  const [open, set] = useState(false);
  const week = weekStart(today), now = weekOf(items, 'song', week);
  const old = weeksWith(items, 'song').filter((w) => w < week).flatMap((w) => { const x = weekOf(items, 'song', w); return [x.theirs, x.mine].filter((r) => !!r?.data.card).map((r) => ({ w, r: r! })); }).slice(0, 104);
  const side = (r: UsRow | undefined, mine: boolean) => <div><small className="us-from"><Face mine={mine} />{mine ? 'Você' : name}</small>{r?.data.card ? <CardView card={r.data.card}>{mine ? <button type="button" className="linkish" onClick={() => set(true)}>Trocar</button> : <Keep id={r.id} card={r.data.card} />}</CardView> : mine ? <Button onClick={() => set(true)}>Escolher a minha</Button> : <p className="fine">Ainda não escolheu.</p>}</div>;
  return <section className="card us-song-week"><header><h2>Música da semana</h2></header><div className="us-both">{side(now.mine, true)}{side(now.theirs, false)}</div>
    {old.length > 0 && <details><summary>Das outras semanas ({old.length})</summary><ul className="us-grid">{old.map(({ w, r }) => <li key={r.id}><CardView card={r.data.card!}><small className="us-from"><Face mine={r.mine} />semana de {shortDay(w)}</small></CardView></li>)}</ul></details>}
    {open && <MusicPicker onClose={() => set(false)} onPick={(s) => { us.put('item', { list: 'song', title: s.title, card: songCard(s) }, {}, weeklyId('song', week, me)); set(false); }} />}
  </section>;
}
function Listens({ who, mine, user, lastfm }: { who: string; mine: boolean; user?: string; lastfm?: string }) {
  const when = useWhen();
  const p = useHeard(mine, user, lastfm);
  return <section className="card us-hear">
    <header><Face mine={mine} /><h3>{who}</h3><small>{lastfm && <Out href={`https://www.last.fm/user/${lastfm}`}>Last.fm</Out>}{lastfm && user && ' · '}{user && <Out href={profileOf(user)}>ListenBrainz</Out>}</small></header>
    {!p?.tracks.length ? <p className="fine">{why(!!(user || lastfm), p)}</p>
      : <><ul>{p.tracks.map((t, i) => <li key={`${t.link}${i}`} className="us-song"><Disc t={t} /><div><b><Out href={t.link}>{t.title}</Out></b><span>{t.artist}</span></div>{t.now ? <Now /> : t.at && <small>{when(t.at).replace(/^hoje, /, '')}</small>}</li>)}</ul>
        {p.top.length > 0 && <p className="fine">Na semana: {p.top.join(', ')}</p>}</>}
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
