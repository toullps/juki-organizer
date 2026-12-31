import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { hear, profileOf, type Heard, type Listener } from '../core/listens';
import { LASTFM, LISTENBRAINZ, of, profileName, profiles, shownAt } from '../core/us';
import { useStore } from '../app/store';
import { useUs } from '../app/us';
import { Button, Field, Icon, Sheet } from '../ui/kit';
import { CardView } from './Mandar';
import { Relatorio } from './Relatorio';
import { Face, useWhen } from './Us';

const Out = ({ href, children }: { href: string; children: string }) => <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>;

/** Atualiza enquanto a página está aberta. */
function useHeard(user?: string): Listener | undefined {
  const [p, set] = useState<Listener>();
  useEffect(() => {
    if (!user) return;
    let on = true;
    // Uma falha passageira não apaga o que já estava na tela.
    const load = () => { if (!document.hidden) void hear(user).then((x) => on && set((old) => (x.error === 'busy' && old?.tracks.length ? old : x))); };
    load();
    const t = window.setInterval(load, 60_000);
    document.addEventListener('visibilitychange', load);
    return () => { on = false; window.clearInterval(t); document.removeEventListener('visibilitychange', load); };
  }, [user]);
  return p;
}
const why = (user: string | undefined, p: Listener | undefined) => (!user ? 'As músicas ainda não estão ligadas.' : !p ? 'Procurando…' : p.error === 'missing' ? 'Não achei este nome no ListenBrainz.' : p.error ? 'O ListenBrainz não respondeu agora.' : 'Nenhuma música chegou ainda.');
const Disc = ({ t }: { t: Heard }) => <span className="us-pic"><Icon name="musica" />{t.cover && <img key={t.cover} src={t.cover} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true; }} />}</span>;
const Now = () => <span className="us-bars"><i /><i /><i /><span className="sr">tocando agora</span></span>;

/** No feed, só a música de agora de cada um. */
export function Listening() {
  const { items, quiet } = useUs();
  const lb = profiles(items, LISTENBRAINZ);
  if (quiet) return null;
  return <section className="card us-fm" aria-label="Ouvindo agora"><header><h2>Ouvindo agora</h2><Link to="/us/musicas">{lb.mine ? 'ver tudo' : 'ligar as suas'}</Link></header>
    {(lb.theirs || lb.mine) ? <><Song mine={false} user={lb.theirs} /><Song mine user={lb.mine} /></> : <p className="fine">Mostra aqui o que vocês dois andam ouvindo.</p>}</section>;
}
function Song({ mine, user }: { mine: boolean; user?: string }) {
  const when = useWhen();
  const p = useHeard(user), t = p?.tracks[0];
  return <div className="us-song"><Face mine={mine} />{t ? <><Disc t={t} /><div><b><Out href={t.link}>{t.title}</Out></b><span>{t.artist}</span></div>{t.now ? <Now /> : t.at && <small>{when(t.at).replace(/^hoje, /, '')}</small>}</> : <p className="fine">{why(user, p)}</p>}</div>;
}

/** Página Músicas: as últimas de cada um e as que foram mandadas no feed. */
export function Musicas() {
  const { items, name, quiet } = useUs();
  const lb = profiles(items, LISTENBRAINZ), fm = profiles(items, LASTFM);
  const [edit, setEdit] = useState(false);
  const sent = quiet ? [] : of(items, 'post').filter((p) => p.data.card?.type === 'music' && shownAt(p) <= new Date().toISOString()).sort((a, b) => shownAt(b).localeCompare(shownAt(a))).slice(0, 24);
  return <>
    <div className="actions"><Button onClick={() => setEdit(true)}>{lb.mine ? 'Mudar os perfis' : 'Ligar as suas'}</Button></div>
    {!quiet && <div className="us-both"><Listens key={`m${lb.mine}`} who="Você" mine user={lb.mine} lastfm={fm.mine} /><Listens key={`t${lb.theirs}`} who={name} mine={false} user={lb.theirs} lastfm={fm.theirs} /></div>}
    {!quiet && (lb.mine || lb.theirs) && <Relatorio mine={lb.mine} theirs={lb.theirs} />}
    <section><h2 className="part">Mandadas no feed</h2>{sent.length ? <ul className="us-grid">{sent.map((p) => <li key={p.id}><CardView card={p.data.card!} photo={p.data.photo}><small className="us-from"><Face mine={p.mine} />{p.data.text?.slice(0, 80)}</small></CardView></li>)}</ul> : <p className="fine">As músicas e álbuns que vocês mandarem ficam aqui.</p>}</section>
    {edit && <ProfilesSheet onClose={() => setEdit(false)} />}
  </>;
}
function Listens({ who, mine, user, lastfm }: { who: string; mine: boolean; user?: string; lastfm?: string }) {
  const when = useWhen();
  const p = useHeard(user);
  return <section className="card us-hear">
    <header><Face mine={mine} /><h3>{who}</h3><small>{lastfm && <Out href={`https://www.last.fm/user/${lastfm}`}>Last.fm</Out>}{lastfm && user && ' · '}{user && <Out href={profileOf(user)}>ListenBrainz</Out>}</small></header>
    {!p?.tracks.length ? <p className="fine">{why(user, p)}</p>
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
    <ol className="us-steps"><li>Crie uma conta grátis no <Out href="https://listenbrainz.org/login/">ListenBrainz</Out>.</li><li>Na <Out href="https://listenbrainz.org/settings/music-services/details/">página de serviços</Out> de lá, ligue o Last.fm ou o Spotify.</li><li>Escreva aqui o nome do seu perfil.</li></ol>
    {box('O seu ListenBrainz', 'lbMine')}
    <details><summary>Outros perfis</summary><div className="stack">{box(`ListenBrainz de ${name}`, 'lbTheirs')}{box('O seu Last.fm', 'fmMine', 'Só para o link')}{box(`Last.fm de ${name}`, 'fmTheirs')}</div></details>
    <p className="fine">No ListenBrainz, o que você ouve é público. Para tirar daqui, apague o nome.</p>
    <div className="actions"><Button kind="main" type="submit">Guardar</Button></div>
  </form></Sheet>;
}
