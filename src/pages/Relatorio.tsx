import { useMemo, useState, type ReactNode } from 'react';
import { addDays, longDay, shortDay, weekday, WEEKDAYS } from '../core/dates';
import { reportOf, together, type Count, type Listen, type Report } from '../core/listens';
import { local } from '../core/us';
import { useHearing } from '../app/ouvido';
import { useNow, useSettings, useStore } from '../app/store';
import { useUs } from '../app/us';
import { Button, Icon, Pick, Sheet } from '../ui/kit';
import { Capa, useFace } from './Capa';
import type { Song } from './Mandar';
import { Agora, Listens } from './Ouvindo';
import { Face, useWhen } from './Us';

type Kind = 'songs' | 'albums' | 'artists';
type Who = 'both' | 'mine' | 'theirs';
const KINDS: [Kind, string][] = [['artists', 'Artistas'], ['songs', 'Músicas'], ['albums', 'Álbuns']];
const PARTS = ['de madrugada', 'de manhã', 'à tarde', 'à noite'];
const times = (n: number) => `${n} ${n === 1 ? 'vez' : 'vezes'}`, plays = (n: number) => `${n} ${n === 1 ? 'música' : 'músicas'}`;
/** Onde ouvir: o link do Spotify, se veio junto, ou a busca de lá. */
const listen = (c: Count) => (c.link?.startsWith('https://open.spotify.com/') ? c.link : `https://open.spotify.com/search/${encodeURIComponent(`${c.name} ${c.artist}`.trim())}`);
const Pic = ({ c, kind }: { c: Count; kind: Kind }) => (kind === 'artists' ? <Capa want={{ kind: 'artist', title: '', artist: c.name }} /> : <Capa cover={c.cover} want={{ kind: kind === 'albums' ? 'album' : 'song', title: c.name, artist: c.artist }} />);

/** O painel das músicas: o destaque, os artistas, os álbuns, o que toca agora e os números de cada um. */
export function Painel({ lbMine, lbTheirs, fmMine, fmTheirs, post, week }: { lbMine?: string; lbTheirs?: string; fmMine?: string; fmTheirs?: string; post: (s: Song) => void; /** A música da semana, logo abaixo do que toca agora. */ week: ReactNode }) {
  const mine = lbMine ?? fmMine, theirs = lbTheirs ?? fmTheirs;
  const { us, name } = useUs();
  const store = useStore();
  const s = useSettings();
  const { today } = useNow();
  const [days, setDays] = useState<7 | 30>(7);
  const [who, setWho] = useState<Who>(mine && theirs ? 'both' : mine ? 'mine' : 'theirs');
  const [more, setMore] = useState<Kind>();
  const span = days === 7 ? 35 : 60, ha = useHearing(true, lbMine, fmMine, span), hb = useHearing(false, lbTheirs, fmTheirs, span);
  const a = ha.list, b = hb.list;
  const me = useMemo(() => (mine && a ? reportOf(a, mine, today, days) : undefined), [a, mine, today, days]);
  const other = useMemo(() => (theirs && b ? reportOf(b, theirs, today, days) : undefined), [b, theirs, today, days]);
  const all = useMemo(() => (me && other ? reportOf([...a!, ...b!], mine!, today, days) : me ?? other), [a, b, me, other, mine, today, days]);
  const from = addDays(today, 1 - days), list = [me && { r: me, who: 'Você', mine: true }, other && { r: other, who: name, mine: false }].filter((x): x is { r: Report; who: string; mine: boolean } => !!x);
  const both = me && other ? together(me, other) : undefined, peak = Math.max(1, ...list.flatMap((x) => x.r.days));
  // Sem ListenBrainz, a conta começa no dia em que o app passou a anotar.
  const young = (l: Listen[] | undefined, lb?: string) => { if (lb || !l?.length) return undefined; const d = local(new Date(Math.min(...l.map((x) => x.listened_at ?? Infinity)) * 1000).toISOString()).day; return d > from ? d : undefined; };
  const period = days === 7 ? 'nos últimos 7 dias' : 'nos últimos 30 dias', any = list.some((x) => x.r.total);
  const shown = who === 'both' ? all : who === 'mine' ? me : other, waiting = (who !== 'theirs' && ha.waiting) || (who !== 'mine' && hb.waiting);
  // Dos dois juntos, o destaque é a música em comum, quando existe.
  const shared = who === 'both' ? both?.songs[0] : undefined, star = shared ?? shown?.songs[0];
  const each = list.length > 1 ? 2 : 4, fresh = list.flatMap((x) => x.r.artists.filter((c) => x.r.fresh.includes(c.name)).slice(0, each).map((c) => ({ ...x, c })));
  const send = () => {
    const line = (r: Report, who: string) => r.total ? `${who}: ${plays(r.total)}. Mais tocada: ${r.songs[0].name}, de ${r.songs[0].artist}. Artista: ${r.artists[0].name}.` : '';
    us.put('post', { text: [`Relatório de músicas, ${shortDay(from)} a ${shortDay(today)}`, me && line(me, s.name || 'Eu'), other && line(other, name), both && both.match > 0 && `Combinação: ${both.match}%.`].filter(Boolean).join('\n') });
    store.say('Foi para o feed');
  };
  return <section className="us-report" aria-label="Painel das músicas">
    <Agora post={post} sides={[{ mine: true, who: 'Você', on: !!mine, h: ha }, { mine: false, who: name, on: !!theirs, h: hb }]} />
    {week}
    <div className="mu-pick">{mine && theirs && <Pick label="De quem" value={who} options={[['both', 'Os dois'], ['mine', 'Você'], ['theirs', name]]} onPick={(w) => setWho(w ?? 'both')} />}<Pick label="Período" value={days} options={[[7, '7 dias'], [30, '30 dias']]} onPick={(d) => setDays((d ?? 7) as 7 | 30)} /></div>
    {star ? <div className="mu-grid">
      <Star key={star.key} c={star} tag={shared ? 'A música de vocês dois' : days === 7 ? 'Mais tocada da semana' : 'Mais tocada do mês'} text={`${times(star.n)} ${period}`} post={post} />
      <div className="mu-artists"><More title="Artistas" on={shown!.artists.length > 6} open={() => setMore('artists')} /><ul>{shown!.artists.slice(0, 6).map((c) => <li key={c.key}><a href={listen(c)} target="_blank" rel="noreferrer noopener"><Pic c={c} kind="artists" /><span><b>{c.name}</b><small>{times(c.n)}</small></span></a></li>)}</ul></div>
      {shown!.albums.length > 0 && <div className="mu-albums"><More title="Álbuns" on={shown!.albums.length > 4} open={() => setMore('albums')} /><ul>{shown!.albums.slice(0, 4).map((c) => <li key={c.key}><a href={listen(c)} target="_blank" rel="noreferrer noopener"><Pic c={c} kind="albums" /><b>{c.name}</b><small>{c.artist}</small></a></li>)}</ul></div>}
    </div> : waiting ? <div className="mu-grid mu-wait" role="status"><span className="sr">Carregando as músicas</span><i className="mu-star" /><i /><i /></div> : <p className="card fine">{ha.error || hb.error ? 'O serviço de música não respondeu agora.' : `Nenhuma música ${period}.`}</p>}
    <header><h2>Relatório</h2>{any && <Button onClick={send}>Mandar no feed</Button>}</header>
    <p className="fine">De {shortDay(from)} até hoje, {shortDay(today)}.{(!mine || !theirs) && ` ${mine ? `${name} ainda não ligou as músicas` : 'Você ainda não ligou as suas músicas'}, então só dá para contar um lado.`}{(ha.error || hb.error) && any && ' O ListenBrainz não respondeu agora, então pode faltar alguma.'}{young(a, lbMine) && ` As suas contam desde ${shortDay(young(a, lbMine)!)}.`}{young(b, lbTheirs) && ` As de ${name} contam desde ${shortDay(young(b, lbTheirs)!)}.`}</p>
    {any && <div className="mu-duel">
      {me && <Side r={me} mine who="Você" top={!!other && me.total > other.total} days={days} />}
      {both && <div className="mu-match"><div className="mu-rings" aria-hidden="true"><i /><i /></div><b>{both.match}%</b><small>de combinação</small>
        {both.artists.length > 0 ? <><ul>{both.artists.slice(0, 3).map((c) => <li key={c.key}><Pic c={c} kind="artists" /></li>)}</ul><p>{both.artists.slice(0, 3).map((c) => c.name).join(', ')}</p></> : <p>Nenhum artista em comum desta vez</p>}</div>}
      {other && <Side r={other} who={name} top={!!me && other.total > me.total} days={days} />}
    </div>}
    {any && <div className="mu-two">
      <div className="mu-box"><header><h3>Dia por dia</h3>{list.length > 1 && <p className="us-legend">{list.map((x) => <span key={x.who}><i className={x.mine ? '' : 'b'} />{x.who}</span>)}</p>}</header>
        <div className="us-days" role="list" aria-label={`Músicas por dia ${period}`}>{Array.from({ length: days }, (_, i) => { const d = addDays(from, i), text = `${longDay(d)}\n${list.map((x) => `${x.who}: ${x.r.days[i]}`).join('\n')}`; return <span key={d} role="listitem" tabIndex={0} aria-label={text}>{list.map((x) => x.r.days[i] > 0 && <i key={x.who} className={x.mine ? '' : 'b'} style={{ height: `${(x.r.days[i] / peak) * 92}%` }} />)}<em aria-hidden="true">{text}</em></span>; })}</div>
        <div className="us-axis" aria-hidden="true">{Array.from({ length: days }, (_, i) => { const d = addDays(from, i); return <small key={d}>{days === 7 ? WEEKDAYS[weekday(d)].slice(0, 3) : (days - 1 - i) % 7 === 0 ? shortDay(d) : ''}</small>; })}</div></div>
      <div className="mu-box mu-facts"><header><h3>{fresh.length ? 'Novidades' : 'Mais tocadas'}</h3></header>
        {fresh.length ? <ul>{fresh.map(({ who: w, mine: m, c }) => <li key={`${w}${c.key}`}><a href={listen(c)} target="_blank" rel="noreferrer noopener"><Pic c={c} kind="artists" /><b>{c.name}</b><small><Face mine={m} />{w === 'Você' ? 'para você' : `para ${w}`}</small></a></li>)}</ul>
          : <ul>{list.flatMap((x) => x.r.songs.slice(0, 2).map((c) => ({ ...x, c }))).slice(0, 4).map(({ who: w, mine: m, c }) => <li key={`${w}${c.key}`}><a href={listen(c)} target="_blank" rel="noreferrer noopener"><Pic c={c} kind="songs" /><b>{c.name}</b><small><Face mine={m} />{times(c.n)}</small></a></li>)}</ul>}</div>
    </div>}
    <header><h2>Últimas ouvidas</h2></header>
    <Listens who="Você" mine user={lbMine} lastfm={fmMine} h={ha} /><Listens who={name} mine={false} user={lbTheirs} lastfm={fmTheirs} h={hb} />
    {more && shown && <Sheet title={who === 'both' ? 'O que vocês ouviram' : who === 'mine' ? 'O que você ouviu' : `O que ${name} ouviu`} onClose={() => setMore(undefined)}><div className="stack"><Pick label="Ver" value={more} options={KINDS} onPick={(k) => setMore(k ?? 'artists')} />
      <ol className="mu-list">{shown[more].slice(0, 30).map((c) => <li key={c.key} className="us-song"><Pic c={c} kind={more} /><div><b><a href={listen(c)} target="_blank" rel="noreferrer noopener">{c.name}</a></b>{c.artist && <span>{c.artist}</span>}</div><small>{times(c.n)}</small></li>)}</ol></div></Sheet>}
  </section>;
}
/** Um dos dois em um cartão: quanto ouviu, com o artista que mais tocou ao fundo. */
function Side({ r, mine = false, who, top, days }: { r: Report; mine?: boolean; who: string; top: boolean; days: number }) {
  const when = useWhen();
  const first = r.artists[0], face = useFace(first?.name), diff = r.before ? r.total - r.before : 0;
  return <div className={`mu-side ${mine ? '' : 'b'}`}>{face && <div className="mu-photo" aria-hidden="true"><img src={face} alt="" referrerPolicy="no-referrer" /></div>}
    <header><Face mine={mine} /><h3>{who}</h3>{top && <small>ouviu mais</small>}</header>
    <p className="mu-count"><b>{r.total}</b>{r.total === 1 ? 'música' : 'músicas'}</p>
    {first && <p>Mais ouviu <b>{first.name}</b></p>}
    <ul>{r.total >= 5 && <li>{PARTS[r.parts.indexOf(Math.max(...r.parts))]}</li>}{r.total > 0 && <li>{r.songs.length} {r.songs.length === 1 ? 'diferente' : 'diferentes'}</li>}{r.total > 0 && <li>{r.artists.length} {r.artists.length === 1 ? 'artista' : 'artistas'}</li>}{r.repeat && <li>{r.repeat.n} vezes em um dia: {r.repeat.name}</li>}{diff !== 0 && <li>{Math.abs(diff)} {diff > 0 ? 'a mais' : 'a menos'} que nos {days} dias antes</li>}{!r.total && r.last && <li>última música {when(r.last)}</li>}</ul></div>;
}
const More = ({ title, on, open }: { title: string; on: boolean; open: () => void }) => <header><h2>{title}</h2>{on && <button type="button" onClick={open} aria-label={`Ver mais ${title.toLowerCase()}`}>Ver mais<Icon name="depois" scale={1.5} /></button>}</header>;
/** O destaque: a música com a foto do artista. Sem foto, a capa. */
function Star({ c, tag, text, post }: { c: Count; tag: string; text: string; post: (s: Song) => void }) {
  const face = useFace(c.artist);
  return <div className="mu-star"><span className="mu-ghost" aria-hidden="true">{c.artist} {c.artist} {c.artist}</span>
    <div className="mu-photo" aria-hidden="true">{face ? <img src={face} alt="" referrerPolicy="no-referrer" /> : <Pic c={c} kind="songs" />}</div>
    <div className="mu-say"><small><Icon name="pontos" scale={1.6} full />{tag}</small><h2>{c.name}</h2><p>{c.artist}<br />{text}</p>
      <div><a className="btn" href={listen(c)} target="_blank" rel="noreferrer noopener">Ouvir</a><button type="button" className="icon-btn" aria-label={`Mandar ${c.name} no feed`} title="Mandar no feed" onClick={() => post({ type: 'track', title: c.name, artist: c.artist, link: listen(c) })}><Icon name="desejo" /></button></div></div></div>;
}
