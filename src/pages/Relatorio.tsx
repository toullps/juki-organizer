import { useMemo, useState } from 'react';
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
export function Painel({ lbMine, lbTheirs, fmMine, fmTheirs, post }: { lbMine?: string; lbTheirs?: string; fmMine?: string; fmTheirs?: string; post: (s: Song) => void }) {
  const mine = lbMine ?? fmMine, theirs = lbTheirs ?? fmTheirs;
  const { us, name } = useUs();
  const store = useStore();
  const s = useSettings();
  const when = useWhen();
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
  const both = me && other ? together(me, other) : undefined, most = Math.max(1, ...list.map((x) => x.r.total)), peak = Math.max(1, ...list.flatMap((x) => x.r.days));
  // Sem ListenBrainz, a conta começa no dia em que o app passou a anotar.
  const young = (l: Listen[] | undefined, lb?: string) => { if (lb || !l?.length) return undefined; const d = local(new Date(Math.min(...l.map((x) => x.listened_at ?? Infinity)) * 1000).toISOString()).day; return d > from ? d : undefined; };
  const period = days === 7 ? 'nos últimos 7 dias' : 'nos últimos 30 dias', any = list.some((x) => x.r.total);
  const shown = who === 'both' ? all : who === 'mine' ? me : other, waiting = (who !== 'theirs' && ha.waiting) || (who !== 'mine' && hb.waiting);
  // Dos dois juntos, o destaque é a música em comum, quando existe.
  const shared = who === 'both' ? both?.songs[0] : undefined, star = shared ?? shown?.songs[0];
  const send = () => {
    const line = (r: Report, who: string) => r.total ? `${who}: ${plays(r.total)}. Mais tocada: ${r.songs[0].name}, de ${r.songs[0].artist}. Artista: ${r.artists[0].name}.` : '';
    us.put('post', { text: [`Relatório de músicas, ${shortDay(from)} a ${shortDay(today)}`, me && line(me, s.name || 'Eu'), other && line(other, name), both && both.match > 0 && `Combinação: ${both.match}%.`].filter(Boolean).join('\n') });
    store.say('Foi para o feed');
  };
  return <section className="us-report" aria-label="Painel das músicas">
    <div className="mu-pick">{mine && theirs && <Pick label="De quem" value={who} options={[['both', 'Os dois'], ['mine', 'Você'], ['theirs', name]]} onPick={(w) => setWho(w ?? 'both')} />}<Pick label="Período" value={days} options={[[7, '7 dias'], [30, '30 dias']]} onPick={(d) => setDays((d ?? 7) as 7 | 30)} /></div>
    {star ? <div className="mu-grid">
      <Star key={star.key} c={star} tag={shared ? 'A música de vocês dois' : days === 7 ? 'Mais tocada da semana' : 'Mais tocada do mês'} text={`${times(star.n)} ${period}`} post={post} />
      <div className="mu-artists"><More title="Artistas" on={shown!.artists.length > 6} open={() => setMore('artists')} /><ul>{shown!.artists.slice(0, 6).map((c) => <li key={c.key}><a href={listen(c)} target="_blank" rel="noreferrer noopener"><Pic c={c} kind="artists" /><span><b>{c.name}</b><small>{times(c.n)}</small></span></a></li>)}</ul></div>
      {shown!.albums.length > 0 && <div className="mu-albums"><More title="Álbuns" on={shown!.albums.length > 4} open={() => setMore('albums')} /><ul>{shown!.albums.slice(0, 4).map((c) => <li key={c.key}><a href={listen(c)} target="_blank" rel="noreferrer noopener"><Pic c={c} kind="albums" /><b>{c.name}</b><small>{c.artist}</small></a></li>)}</ul></div>}
    </div> : waiting ? <div className="mu-grid mu-wait" role="status"><span className="sr">Carregando as músicas</span><i className="mu-star" /><i /><i /></div> : <p className="card fine">{ha.error || hb.error ? 'O serviço de música não respondeu agora.' : `Nenhuma música ${period}.`}</p>}
    <Agora post={post} sides={[{ mine: true, who: 'Você', on: !!mine, h: ha }, { mine: false, who: name, on: !!theirs, h: hb }]} />
    <header><h2>Relatório</h2>{any && <Button onClick={send}>Mandar no feed</Button>}</header>
    <p className="fine">De {shortDay(from)} até hoje, {shortDay(today)}.{(!mine || !theirs) && ` ${mine ? `${name} ainda não ligou as músicas` : 'Você ainda não ligou as suas músicas'}, então só dá para contar um lado.`}{(ha.error || hb.error) && any && ' O ListenBrainz não respondeu agora, então pode faltar alguma.'}{young(a, lbMine) && ` As suas contam desde ${shortDay(young(a, lbMine)!)}.`}{young(b, lbTheirs) && ` As de ${name} contam desde ${shortDay(young(b, lbTheirs)!)}.`}</p>
    {any && <div className="us-both">
      <div className="card"><h3>{!both ? 'Quanto ouviu' : me!.total === other!.total ? 'Empate' : `${me!.total > other!.total ? 'Você' : name} ouviu mais`}</h3><ul className="us-more">{list.map((x) => <li key={x.who}><Face mine={x.mine} /><div><p><span>{x.who}</span><b>{x.r.total}</b></p><i className={`us-meter ${x.mine ? '' : 'b'}`} style={{ width: `${(x.r.total / most) * 100}%` }} /></div></li>)}</ul>
        {list.map((x) => x.r.before !== undefined && x.r.total !== x.r.before && <p key={x.who} className="fine">{x.who}: {Math.abs(x.r.total - x.r.before)} {x.r.total > x.r.before ? 'a mais' : 'a menos'} que nos {days} dias antes.</p>)}
        {list.map((x) => !x.r.total && x.r.last && <p key={x.who} className="fine">{x.who}: a última música chegou {when(x.r.last)}.</p>)}</div>
      <div className="card"><h3>Dia por dia</h3>{list.length > 1 && <p className="us-legend">{list.map((x) => <span key={x.who}><i className={x.mine ? '' : 'b'} />{x.who}</span>)}</p>}
        <div className="us-days" role="list" aria-label={`Músicas por dia ${period}`}>{Array.from({ length: days }, (_, i) => { const d = addDays(from, i), text = `${longDay(d)}\n${list.map((x) => `${x.who}: ${x.r.days[i]}`).join('\n')}`; return <span key={d} role="listitem" tabIndex={0} aria-label={text}>{list.map((x) => x.r.days[i] > 0 && <i key={x.who} className={x.mine ? '' : 'b'} style={{ height: `${(x.r.days[i] / peak) * 92}%` }} />)}<em aria-hidden="true">{text}</em></span>; })}</div>
        <div className="us-axis" aria-hidden="true">{Array.from({ length: days }, (_, i) => { const d = addDays(from, i); return <small key={d}>{days === 7 ? WEEKDAYS[weekday(d)].slice(0, 3) : (days - 1 - i) % 7 === 0 ? shortDay(d) : ''}</small>; })}</div></div>
    </div>}
    {any && <div className="us-tiles">
        {both && <div className="card"><small>Combinação</small><b className="big">{both.match}%</b><span>{both.artists.length ? `Em comum: ${both.artists.slice(0, 3).map((c) => c.name).join(', ')}` : 'Nenhum artista em comum desta vez'}</span></div>}
        {both?.songs[0] && <div className="card"><small>A música dos dois</small><b>{both.songs[0].name}</b><span>{both.songs[0].artist}, {times(both.songs[0].n)} somando os dois</span></div>}
        {list.map(({ r, who }) => r.repeat && <div key={`r${who}`} className="card"><small>{who} no repeat</small><b>{r.repeat.name}</b><span>{times(r.repeat.n)} no mesmo dia, {longDay(r.repeat.day)}</span></div>)}
        {list.map(({ r, who }) => r.total >= 5 && <div key={`p${who}`} className="card"><small>{who === 'Você' ? 'Sua hora' : `Hora de ${who}`}</small><b>Ouve mais {PARTS[r.parts.indexOf(Math.max(...r.parts))]}</b><span>{Math.max(...r.parts)} de {r.total}</span></div>)}
        {list.map(({ r, who }) => r.fresh.length > 0 && <div key={`f${who}`} className="card"><small>Novidade para {who === 'Você' ? 'você' : who}</small><b>{r.fresh[0]}</b><span>{r.fresh.length > 1 ? `Também: ${r.fresh.slice(1, 4).join(', ')}` : 'Não aparecia nas semanas antes'}</span></div>)}
        {list.map(({ r, who }) => r.total >= 5 && <div key={`v${who}`} className="card"><small>{who === 'Você' ? 'Sua variedade' : `Variedade de ${who}`}</small><b>{r.songs.length} diferentes</b><span>de {r.artists.length} {r.artists.length === 1 ? 'artista' : 'artistas'}</span></div>)}</div>}
    <div className="us-both"><Listens who="Você" mine user={lbMine} lastfm={fmMine} h={ha} /><Listens who={name} mine={false} user={lbTheirs} lastfm={fmTheirs} h={hb} /></div>
    {more && shown && <Sheet title={who === 'both' ? 'O que vocês ouviram' : who === 'mine' ? 'O que você ouviu' : `O que ${name} ouviu`} onClose={() => setMore(undefined)}><div className="stack"><Pick label="Ver" value={more} options={KINDS} onPick={(k) => setMore(k ?? 'artists')} />
      <ol className="mu-list">{shown[more].slice(0, 30).map((c) => <li key={c.key} className="us-song"><Pic c={c} kind={more} /><div><b><a href={listen(c)} target="_blank" rel="noreferrer noopener">{c.name}</a></b>{c.artist && <span>{c.artist}</span>}</div><small>{times(c.n)}</small></li>)}</ol></div></Sheet>}
  </section>;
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
