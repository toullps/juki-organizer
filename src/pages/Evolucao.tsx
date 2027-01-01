import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MONTHS, relativeDay, shortDay, toDay, type Day } from '../core/dates';
import { balance } from '../core/ledger';
import { all, get, type Period } from '../core/model';
import * as P from '../core/progress';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { AutoText, Button, Card, Field, Icon, LineBow, Pick } from '../ui/kit';
import { Cover } from './Biblioteca';
import { Bar } from './moneyparts';
import { PageTitle } from './parts';
import { GoalRow } from './Metas';
import { MonthCard } from './MonthCard';

export function Evolucao() {
  const db = useDb();
  const { game } = useSettings();
  const { today } = useNow();
  const [closed, setClosed] = useState(false);
  const [card, setCard] = useState(false);
  const { xp, points } = balance(db);
  const l = P.levelOf(Math.max(0, xp));
  const y = today < '2027' ? '2027' : today.slice(0, 4);
  const s = P.summary(db, `${y}-01-01`, `${y}-12-31`);
  const list = P.badges(db);
  const got = list.filter((b) => b.on).sort((a, b) => b.on!.localeCompare(a.on!));
  const goals = all(db, 'goal').filter((g) => g.status === 'open');
  const by = (shelf: string) => s.media.filter((m) => m.shelf === shelf).length;
  const numbers: [string, number][] = [['tarefas feitas', s.tasks.length], ['dias com algum cuidado', new Set(all(db, 'habitLog').filter((x) => x.date.startsWith(y) && (x.level === 'full' || x.level === 'minimum')).map((x) => x.date)).size], ['minutos de foco', s.focus], ['projetos', s.projects.length], ['metas alcançadas', s.goals.length], ['livros', by('book')], ['fanfics', by('fic')], ['jogos', by('game')], ['séries e filmes', by('show')], ['recompensas', s.rewards.length]];
  const some = numbers.filter(([, n]) => n > 0);
  return (
    <>
      <PageTitle icon="pontos" title="Evolução"><Button onClick={() => setCard(true)}>Cartão do mês</Button><Link className="btn main" to="/revisoes">Revisões</Link></PageTitle>
      {card && <MonthCard onClose={() => setCard(false)} />}
      {game && <section className="card level"><span className={`medal m${l.n}`} aria-hidden="true">{l.level.icon === 'laco' ? <LineBow only="laco" className="medal-bow" /> : <Icon name={l.level.icon} scale={3.4} />}</span><div className="grow"><p className="fine">Nível {l.n} de 10</p><h2>{l.level.name}</h2><p>{l.level.text}</p><Bar value={l.part} total={1} label={`${xp} XP`} /><p className="fine">{xp} XP{l.next ? `, faltam ${l.left} para ${l.next.name}` : ''}</p></div></section>}
      <div className="columns">
        <Card title={`Seu ${y}`} icon="agenda">{some.length ? <dl className="facts">{some.map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}</dl> : <p className="fine blank">O que você fizer aparece aqui, sem precisar preencher nada.</p>}</Card>
        {goals.length > 0 && <Card title="Metas" icon="meta" action={<Link className="btn text" to="/metas">ver tudo →</Link>}><ul className="rows">{goals.slice(0, 5).map((g) => <GoalRow key={g.id} g={g} />)}</ul></Card>}
        <Card title="Conquistas" icon="favorito" action={got.length < list.length && <Button kind="text" onClick={() => setClosed(!closed)}>{closed ? 'só as minhas' : 'ver todas'}</Button>}>
          {got.length || closed ? <ul className="rows">{(closed ? [...got, ...list.filter((b) => !b.on)] : got).map((b) => <li key={b.name} className="row"><Icon name={b.on ? 'favorito' : 'soma'} /><div className="row-main"><b>{b.name}</b><small>{b.text}{b.on ? ` · ${shortDay(b.on)}` : ''}</small></div></li>)}</ul> : <p className="fine blank">Voltar depois de uma pausa e descansar também contam.</p>}</Card>
        {game && <Card title="Pontos" icon="loja"><p className="number">{points}</p><div className="actions"><Link className="btn" to="/loja">Abrir a loja</Link><Link className="btn text" to="/pontos">ver o extrato</Link></div></Card>}
      </div>
    </>
  );
}
const PERIODS: [Period, string][] = [['day', 'Dia'], ['week', 'Semana'], ['month', 'Mês'], ['quarter', 'Trimestre'], ['year', 'Ano']];
const FEEL: [number, string][] = [[1, 'Difícil'], [2, 'Cansativo'], [3, 'Normal'], [4, 'Bom'], [5, 'Muito bom']];
export function Revisoes() {
  const db = useDb();
  const store = useStore();
  const { game } = useSettings();
  const { today } = useNow();
  const [period, setPeriod] = useState<Period>('week');
  const [day, setDay] = useState<Day>(today);
  const p = P.periodOf(period, day);
  const s = P.summary(db, p.start, p.end);
  const r = get(db, 'review', P.reviewId(period, p.start));
  const save = (f: Parameters<typeof P.saveReview>[4], m?: string) => store.run((d, c) => P.saveReview(d, c, period, p.start, f), m);
  const past = all(db, 'review').filter((x) => x.done || x.text).sort((a, b) => b.start.localeCompare(a.start));
  const empty = !s.tasks.length && !s.habits.length && !s.focus && !s.media.length && !s.read.length && !s.goals.length && !s.projects.length;
  return (
    <>
      <PageTitle icon="revisao" title="Revisões" />
      <Pick className="one-row" label="Período" value={period} options={PERIODS} onPick={(v) => { setPeriod(v ?? 'week'); setDay(today); }} />
      <div className="agenda-nav"><Button aria-label="Período anterior" onClick={() => setDay(P.stepPeriod(period, day, -1))}>‹</Button><h2>{p.name}</h2><Button aria-label="Próximo período" disabled={p.end >= today} onClick={() => setDay(P.stepPeriod(period, day, 1))}>›</Button></div>
      {empty ? <Card><p className="fine blank">Um período quieto. Ele também faz parte.</p></Card> : <div className="columns">
        {period === 'year' && <Card className="wide" title="Mês a mês" icon="agenda"><Months year={p.start.slice(0, 4)} /></Card>}
        <Card title="O que aconteceu" icon="tarefas"><dl className="facts">
          <div><dt>dias com algo feito</dt><dd>{s.days}</dd></div>{s.tasks.length > 0 && <div><dt>tarefas feitas</dt><dd>{s.tasks.length}</dd></div>}{s.focus > 0 && <div><dt>foco</dt><dd>{s.focus} min</dd></div>}{s.read.map(([u, n]) => <div key={u}><dt>{u}</dt><dd>{n}</dd></div>)}{game && s.xp !== 0 && <div><dt>XP</dt><dd>{s.xp}</dd></div>}</dl>
          {s.tasks.length > 0 && <details className="plain-details"><summary>Ver as tarefas</summary><ul className="plain">{s.tasks.slice(0, 60).map((t, n) => <li key={n}>{t}</li>)}</ul></details>}</Card>
        {s.habits.length > 0 && <Card title="Cuidados" icon="habitos"><dl className="facts">{s.habits.map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v === 1 ? '1 vez' : `${v} vezes`}</dd></div>)}</dl></Card>}
        {s.goals.length + s.projects.length + s.rewards.length > 0 && <Card title="Marcos" icon="favorito"><ul className="plain">{[...s.goals.map((x) => `Meta: ${x}`), ...s.projects.map((x) => `Projeto: ${x}`), ...s.rewards.map((x) => `Recompensa: ${x}`)].map((x, n) => <li key={n}>{x}</li>)}</ul></Card>}
        {s.media.length > 0 && <Finished ids={s.media.map((m) => m.id)} />}
      </div>}
      <Card title="Quer dizer algo?" icon="nota"><div className="stack">
        <Field label="Como foi (opcional)">{() => <Pick label="Como foi" clearable value={r?.feel} options={FEEL} onPick={(feel) => save({ feel })} />}</Field>
        <Field label="Reflexão (opcional)">{(x) => <AutoText key={P.reviewId(period, p.start)} id={x} multiline value={r?.text ?? ''} onSave={(text) => save({ text: text || undefined })} />}</Field>
        {r?.done ? <p className="fine">Revisão guardada.</p> : <Button kind="main" onClick={() => save({ done: true }, 'Revisão guardada')}>Guardar revisão</Button>}
      </div></Card>
      {past.length > 0 && <details className="card"><summary>Revisões guardadas ({past.length})</summary><ul className="rows">{past.map((x) => <li key={x.id} className="row"><button type="button" className="row-main" onClick={() => { setPeriod(x.period); setDay(x.start); window.scrollTo(0, 0); }}><b>{P.periodOf(x.period, x.start).name}</b><small>{x.text?.slice(0, 80) || relativeDay(toDay(new Date(x.createdAt)), today)}</small></button></li>)}</ul></details>}
    </>
  );
}
function Finished({ ids }: { ids: string[] }) {
  const db = useDb();
  const ui = useUi();
  return <Card title="Terminei" icon="biblioteca"><ul className="rows">{ids.map((id) => get(db, 'media', id)).filter((m) => !!m).map((m) => <li key={m.id} className="row going"><Cover m={m} /><button type="button" className="row-main" onClick={() => ui.media(m.id)}><b>{m.title}</b>{m.rating && <small>nota {m.rating}</small>}</button></li>)}</ul></Card>;
}
function Months({ year }: { year: string }) {
  const days = P.activeDays(useDb()).filter((d) => d.startsWith(year));
  const count = MONTHS.map((_, i) => days.filter((d) => Number(d.slice(5, 7)) === i + 1).length);
  const top = Math.max(1, ...count);
  return <ul className="months" aria-label="Dias com algo feito em cada mês">{MONTHS.map((n, i) => <li key={n}><span className="fine">{count[i] || ''}</span><i style={{ height: `${(count[i] / top) * 84}px` }} aria-hidden="true" /><small>{n.slice(0, 3)}</small></li>)}</ul>;
}
