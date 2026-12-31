import { useEffect, useState, type FormEvent } from 'react';
import { hear, profileOf, type Listener } from '../core/listens';
import { LASTFM, LISTENBRAINZ, profileName, profiles } from '../core/us';
import { useStore } from '../app/store';
import { useUs } from '../app/us';
import { Button, Field, Icon, Sheet } from '../ui/kit';
import { useWhen } from './Us';

const Out = ({ href, children }: { href: string; children: string }) => <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>;

/** O que os dois andam ouvindo. Atualiza enquanto a página está aberta. */
export function Listening() {
  const { items, name, quiet } = useUs();
  const lb = profiles(items, LISTENBRAINZ), fm = profiles(items, LASTFM);
  const [edit, setEdit] = useState(false);
  if (quiet) return null;
  const any = lb.mine || lb.theirs || fm.mine || fm.theirs;
  return <section className="us-fm" aria-label="Ouvindo">
    <header><h2>Ouvindo</h2><Button kind="text" className="mini" onClick={() => setEdit(true)}>{!any ? 'mostrar músicas' : lb.mine ? 'mudar' : 'ligar as suas'}</Button></header>
    {!any && <p className="fine">Mostra aqui o que vocês dois andam ouvindo.</p>}
    {(lb.theirs || fm.theirs) && <Listens key={`t${lb.theirs}`} who={name} user={lb.theirs} lastfm={fm.theirs} />}
    {(lb.mine || fm.mine) && <Listens key={`m${lb.mine}`} who="Você" user={lb.mine} lastfm={fm.mine} />}
    {edit && <ProfilesSheet onClose={() => setEdit(false)} />}
  </section>;
}
function Listens({ who, user, lastfm }: { who: string; user?: string; lastfm?: string }) {
  const when = useWhen();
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
  const [first, ...rest] = p?.tracks ?? [];
  return <section className="us-hear">
    <header><h3>{who}</h3><small>{lastfm && <Out href={`https://www.last.fm/user/${lastfm}`}>Last.fm</Out>}{lastfm && user && ' · '}{user && <Out href={profileOf(user)}>ListenBrainz</Out>}</small></header>
    {!user ? <p className="fine">As músicas ainda não estão ligadas.</p> : !p ? <p className="fine">Procurando…</p>
      : p.error ? <p className="fine">{p.error === 'missing' ? 'Não achei este nome no ListenBrainz.' : 'O ListenBrainz não respondeu agora.'}</p>
      : !first ? <p className="fine">Nenhuma música chegou ainda.</p>
      : <><div className="us-now"><span className="us-pic"><Icon name="musica" />{first.cover && <img key={first.cover} src={first.cover} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true; }} />}</span><div><b><Out href={first.link}>{first.title}</Out></b><span>{first.artist}</span><small className={first.now ? 'on' : ''}>{first.now ? 'tocando agora' : first.at ? when(first.at) : ''}</small></div></div>
        <ul>{rest.map((t, i) => <li key={`${t.link}${i}`}><span><Out href={t.link}>{t.title}</Out></span><small>{t.artist}</small></li>)}</ul>
        {p.top.length > 0 && <p className="fine us-top">Na semana: {p.top.join(', ')}</p>}</>}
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
