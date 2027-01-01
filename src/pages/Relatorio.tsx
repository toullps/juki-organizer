import { useEffect, useMemo, useState } from 'react';
import { addDays, longDay, shortDay, weekday, WEEKDAYS } from '../core/dates';
import { fuse, history, reportOf, together, type Count, type Listen, type Report } from '../core/listens';
import { local } from '../core/us';
import { useNow, useSettings, useStore } from '../app/store';
import { playsOf, useUs } from '../app/us';
import { Button, Pick } from '../ui/kit';
import { Capa } from './Capa';
import { Face, useWhen } from './Us';

type Kind = 'songs' | 'albums' | 'artists';
const KINDS: [Kind, string, string][] = [['songs', 'Músicas', 'Mais tocada'], ['albums', 'Álbuns', 'Álbum da vez'], ['artists', 'Artistas', 'Artista da vez']];
const PARTS = ['de madrugada', 'de manhã', 'à tarde', 'à noite'];
const times = (n: number) => `${n} ${n === 1 ? 'vez' : 'vezes'}`, plays = (n: number) => `${n} ${n === 1 ? 'música' : 'músicas'}`;

/** O histórico de um lado: o do ListenBrainz, se houver, mais o que o servidor anotou pelo Last.fm. */
function useHistory(own: boolean, user: string | undefined, lastfm: string | undefined, days: number): Listen[] | 'error' | undefined {
  const [got, set] = useState<Listen[] | 'error'>();
  useEffect(() => {
    if (!user && !lastfm) return;
    let on = true;
    const load = async () => {
      const [late, plays] = await Promise.all([user ? history(user, days).catch(() => undefined) : [], lastfm ? playsOf(days).then((l) => l.filter((p) => p.mine === own)) : []]);
      if (on) set((old) => (late ? fuse(late, plays) : Array.isArray(old) ? old : plays.length ? fuse([], plays) : 'error'));
    };
    void load();
    const t = window.setInterval(() => { if (!document.hidden) void load(); }, 120_000);
    return () => { on = false; window.clearInterval(t); };
  }, [own, user, lastfm, days]);
  return got;
}
const Pic = ({ c, kind }: { c: Count; kind: Kind }) => <Capa cover={c.cover} want={kind === 'artists' ? { kind: 'artist', title: '', artist: c.name } : { kind: kind === 'albums' ? 'album' : 'song', title: c.name, artist: c.artist }} />;

/** O relatório das músicas: de hoje para trás, com os números de cada um. */
export function Relatorio({ mine: lbMine, theirs: lbTheirs, fmMine, fmTheirs }: { mine?: string; theirs?: string; fmMine?: string; fmTheirs?: string }) {
  const mine = lbMine ?? fmMine, theirs = lbTheirs ?? fmTheirs;
  const { us, name } = useUs();
  const store = useStore();
  const s = useSettings();
  const when = useWhen();
  const { today } = useNow();
  const [days, setDays] = useState<7 | 30>(7);
  const [kind, setKind] = useState<Kind>('songs');
  const span = days === 7 ? 35 : 60, a = useHistory(true, lbMine, fmMine, span), b = useHistory(false, lbTheirs, fmTheirs, span);
  const me = useMemo(() => (mine && Array.isArray(a) ? reportOf(a, mine, today, days) : undefined), [a, mine, today, days]);
  const other = useMemo(() => (theirs && Array.isArray(b) ? reportOf(b, theirs, today, days) : undefined), [b, theirs, today, days]);
  const from = addDays(today, 1 - days), list = [me && { r: me, who: 'Você', mine: true }, other && { r: other, who: name, mine: false }].filter((x): x is { r: Report; who: string; mine: boolean } => !!x);
  const both = me && other ? together(me, other) : undefined, most = Math.max(1, ...list.map((x) => x.r.total)), peak = Math.max(1, ...list.flatMap((x) => x.r.days));
  // Sem ListenBrainz, a conta começa no dia em que o app passou a anotar.
  const young = (l: Listen[] | 'error' | undefined, lb?: string) => { if (lb || !Array.isArray(l) || !l.length) return undefined; const d = local(new Date(Math.min(...l.map((x) => x.listened_at ?? Infinity)) * 1000).toISOString()).day; return d > from ? d : undefined; };
  const period = days === 7 ? 'nos últimos 7 dias' : 'nos últimos 30 dias', any = list.some((x) => x.r.total);
  const send = () => {
    const line = (r: Report, who: string) => r.total ? `${who}: ${plays(r.total)}. Mais tocada: ${r.songs[0].name}, de ${r.songs[0].artist}. Artista: ${r.artists[0].name}.` : '';
    us.put('post', { text: [`Relatório de músicas, ${shortDay(from)} a ${shortDay(today)}`, me && line(me, s.name || 'Eu'), other && line(other, name), both && both.match > 0 && `Combinação: ${both.match}%.`].filter(Boolean).join('\n') });
    store.say('Foi para o feed');
  };
  return <section className="us-report" aria-label="Relatório">
    <header><h2>Relatório</h2><Pick label="Período" value={days} options={[[7, '7 dias'], [30, '30 dias']]} onPick={(d) => setDays((d ?? 7) as 7 | 30)} />{any && <Button onClick={send}>Mandar no feed</Button>}</header>
    <p className="fine">De {shortDay(from)} até hoje, {shortDay(today)}.{(!mine || !theirs) && ` ${mine ? `${name} ainda não ligou as músicas` : 'Você ainda não ligou as suas músicas'}, então só dá para contar um lado.`}{(a === 'error' || b === 'error') && ' O serviço de música não respondeu agora.'}{((mine && !a) || (theirs && !b)) && ' Contando…'}{young(a, lbMine) && ` As suas contam desde ${shortDay(young(a, lbMine)!)}.`}{young(b, lbTheirs) && ` As de ${name} contam desde ${shortDay(young(b, lbTheirs)!)}.`}</p>
    {list.length > 0 && <div className="us-both">
      <div className="card"><h3>{!both ? 'Quanto ouviu' : me!.total === other!.total ? 'Empate' : `${me!.total > other!.total ? 'Você' : name} ouviu mais`}</h3><ul className="us-more">{list.map((x) => <li key={x.who}><Face mine={x.mine} /><div><p><span>{x.who}</span><b>{x.r.total}</b></p><i className={`us-meter ${x.mine ? '' : 'b'}`} style={{ width: `${(x.r.total / most) * 100}%` }} /></div></li>)}</ul>
        {list.map((x) => x.r.before !== undefined && x.r.total !== x.r.before && <p key={x.who} className="fine">{x.who}: {Math.abs(x.r.total - x.r.before)} {x.r.total > x.r.before ? 'a mais' : 'a menos'} que nos {days} dias antes.</p>)}
        {list.map((x) => !x.r.total && x.r.last && <p key={x.who} className="fine">{x.who}: a última música chegou {when(x.r.last)}.</p>)}</div>
      <div className="card"><h3>Dia por dia</h3>{list.length > 1 && <p className="us-legend">{list.map((x) => <span key={x.who}><i className={x.mine ? '' : 'b'} />{x.who}</span>)}</p>}
        <div className="us-days" role="list" aria-label={`Músicas por dia ${period}`}>{Array.from({ length: days }, (_, i) => { const d = addDays(from, i), text = `${longDay(d)}\n${list.map((x) => `${x.who}: ${x.r.days[i]}`).join('\n')}`; return <span key={d} role="listitem" tabIndex={0} aria-label={text}>{list.map((x) => x.r.days[i] > 0 && <i key={x.who} className={x.mine ? '' : 'b'} style={{ height: `${(x.r.days[i] / peak) * 92}%` }} />)}<em aria-hidden="true">{text}</em></span>; })}</div>
        <div className="us-axis" aria-hidden="true">{Array.from({ length: days }, (_, i) => { const d = addDays(from, i); return <small key={d}>{days === 7 ? WEEKDAYS[weekday(d)].slice(0, 3) : (days - 1 - i) % 7 === 0 ? shortDay(d) : ''}</small>; })}</div></div>
    </div>}
    {any && <><Pick label="Ver" value={kind} options={KINDS.map(([k, n]) => [k, n] as const)} onPick={(k) => setKind(k ?? 'songs')} />
      <div className="us-both">{list.map((x) => <Top key={x.who} who={x.who} mine={x.mine} list={x.r[kind].slice(0, 5)} kind={kind} label={KINDS.find(([k]) => k === kind)![2]} />)}</div>
      <div className="us-tiles">
        {both && <div className="card"><small>Combinação</small><b className="big">{both.match}%</b><span>{both.artists.length ? `Em comum: ${both.artists.slice(0, 3).map((c) => c.name).join(', ')}` : 'Nenhum artista em comum desta vez'}</span></div>}
        {both?.songs[0] && <div className="card"><small>A música dos dois</small><b>{both.songs[0].name}</b><span>{both.songs[0].artist}, {times(both.songs[0].n)} somando os dois</span></div>}
        {list.map(({ r, who }) => r.repeat && <div key={`r${who}`} className="card"><small>{who} no repeat</small><b>{r.repeat.name}</b><span>{times(r.repeat.n)} no mesmo dia, {longDay(r.repeat.day)}</span></div>)}
        {list.map(({ r, who }) => r.total >= 5 && <div key={`p${who}`} className="card"><small>{who === 'Você' ? 'Sua hora' : `Hora de ${who}`}</small><b>Ouve mais {PARTS[r.parts.indexOf(Math.max(...r.parts))]}</b><span>{Math.max(...r.parts)} de {r.total}</span></div>)}
        {list.map(({ r, who }) => r.fresh.length > 0 && <div key={`f${who}`} className="card"><small>Novidade para {who === 'Você' ? 'você' : who}</small><b>{r.fresh[0]}</b><span>{r.fresh.length > 1 ? `Também: ${r.fresh.slice(1, 4).join(', ')}` : 'Não aparecia nas semanas antes'}</span></div>)}
        {list.map(({ r, who }) => r.total >= 5 && <div key={`v${who}`} className="card"><small>{who === 'Você' ? 'Sua variedade' : `Variedade de ${who}`}</small><b>{r.songs.length} diferentes</b><span>de {r.artists.length} {r.artists.length === 1 ? 'artista' : 'artistas'}</span></div>)}
      </div></>}
  </section>;
}
function Top({ who, mine, list, label, kind }: { who: string; mine: boolean; list: Count[]; label: string; kind: Kind }) {
  const [first, ...rest] = list;
  return <div className="card us-hear"><header><Face mine={mine} /><h3>{who}</h3></header>
    {!first ? <p className="fine">Nada neste período.</p> : <><div className="us-first"><Pic c={first} kind={kind} /><div><small>{label}</small><b>{first.link ? <a href={first.link} target="_blank" rel="noreferrer noopener">{first.name}</a> : first.name}</b>{first.artist && <span>{first.artist}</span>}<small>{times(first.n)}</small></div></div>
      <ul>{rest.map((c) => <li key={c.key} className="us-song"><Pic c={c} kind={kind} /><div><b>{c.name}</b>{c.artist && <span>{c.artist}</span>}</div><small>{times(c.n)}</small></li>)}</ul></>}</div>;
}
