import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import * as A from '../core/actions';
import { niceTime } from '../core/dates';
import { settingsOf, type Reminders } from '../core/model';
import * as R from '../core/reminders';
import * as push from '../data/push';
import { useDb, useNow, useSettings, useSnap, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card, Field, Icon, Pick, Toggle } from '../ui/kit';
import { BEFORE, PageTitle } from './parts';

const HELP: Record<Exclude<push.DeviceState, 'on' | 'off'>, string> = {
  'no-account': 'Para receber avisos com o app fechado, entre na sua conta em Ajustes. Eles saem do servidor, por isso precisam dela.',
  install: 'No iPhone e no iPad, abra este site no Safari, toque em Compartilhar e em Adicionar à Tela de Início. Depois abra pelo ícone novo e volte aqui.',
  unsupported: 'Este navegador não recebe avisos. Tente no Chrome, no Edge, no Firefox ou no Safari atualizados.',
  blocked: 'Os avisos deste site estão bloqueados. Libere nas configurações do navegador ou do aparelho e abra esta página de novo.',
};
export function Lembretes() {
  const store = useStore();
  const r = useSettings().remind;
  const work = useSettings().work;
  const [state, setState] = useState<push.DeviceState>();
  const [busy, setBusy] = useState(false);
  const [where, setWhere] = useState<string[]>([]);
  useEffect(() => { let on = true; if (store.online && state) push.devices().then((l) => on && setWhere(l), () => undefined); return () => { on = false; }; }, [store, state]);
  useEffect(() => { let on = true; push.deviceState(store.online).then((s) => on && setState(s), () => on && setState('unsupported')); return () => { on = false; }; }, [store]);
  const save = (f: Partial<Reminders>) => store.run((d, c) => A.saveSettings(d, c, { remind: { ...settingsOf(d).remind, ...f } }));
  const time = (key: 'summaryAt' | 'noticeAt' | 'from' | 'to', label: string) => <Field label={label}>{(id) => <input id={id} type="time" value={r[key]} onChange={(e) => e.target.value && save({ [key]: e.target.value })} />}</Field>;
  const turn = async () => {
    setBusy(true);
    try {
      if (state === 'on') { const left = await push.turnOff(); if (!left) save({ on: false }); setState('off'); }
      else if (await push.turnOn()) { save({ on: true }); setState('on'); }
      else setState(await push.deviceState(true));
    } catch { store.say('O envio de avisos não respondeu. Tente de novo mais tarde.'); }
    setBusy(false);
  };
  const tryIt = async () => {
    setBusy(true);
    const ok = await push.test().catch(() => false);
    store.say(ok ? 'Aviso enviado. Ele deve aparecer em alguns segundos.' : 'O aviso não saiu. Desligue e ligue os avisos deste aparelho.');
    setBusy(false);
  };
  return (
    <>
      <PageTitle icon="aviso" title="Lembretes" />
      <Card title="Neste aparelho"><div className="stack">
        {!state ? <p className="fine">Verificando.</p> : state === 'on' ? <><p>Os avisos chegam aqui, mesmo com o app fechado.</p><div className="actions"><Button disabled={busy} onClick={tryIt}>Testar aviso</Button><Button kind="text" disabled={busy} onClick={turn}>Desligar neste aparelho</Button></div></>
          : state === 'off' ? <><p>Ligue em cada aparelho onde quiser receber.</p><div className="actions"><Button kind="main" disabled={busy} onClick={turn}>{busy ? 'Ligando' : 'Ligar avisos'}</Button></div></> : <p>{HELP[state]}</p>}
        {where.length > 0 && <p className="fine">Recebendo agora: {where.join(', ')}.</p>}
      </div></Card>
      <div className="columns">
        <Card title="Resumo do dia"><div className="stack">
          <Toggle label="Mandar um resumo todo dia" on={r.summary} onChange={(summary) => save({ summary })} />
          {r.summary && time('summaryAt', 'Horário')}
        </div></Card>
        <Card title="Insistir"><div className="stack">
          <Toggle label="Repetir até eu responder" on={r.insist} onChange={(insist) => save({ insist })} />
          {r.insist && <><Field label="Repetir a cada">{() => <Pick label="Repetir a cada" value={r.every} options={[[5, '5 min'], [15, '15 min'], [30, '30 min'], [60, '1 h']]} onPick={(every) => every && save({ every })} />}</Field>
            <Field label="No máximo">{() => <Pick label="No máximo" value={r.times} options={[[3, '3 vezes'], [6, '6 vezes'], [12, '12 vezes']]} onPick={(times) => times && save({ times })} />}</Field></>}
        </div></Card>
        <Card title="Silêncio"><div className="stack">
          <Toggle label="Horário silencioso" hint="Só passa o que você marcou com hora, uma vez" on={r.quiet} onChange={(quiet) => save({ quiet })} />
          {r.quiet && <div className="two">{time('from', 'Das')}{time('to', 'Às')}</div>}
          {work && <Toggle label="Avisar também durante o trabalho" hint={`Das ${niceTime(work.start)} às ${niceTime(work.end)}`} on={r.atWork} onChange={(atWork) => save({ atWork })} />}
          <Toggle label="Sem som" hint="O aviso aparece quieto na tela" on={r.silent} onChange={(silent) => save({ silent })} />
          <Toggle label="Esconder o conteúdo" hint="Mostra só que há um aviso" on={r.discreet} onChange={(discreet) => save({ discreet })} />
        </div></Card>
        <Card title="O que avisar"><div className="stack">
          <Toggle label="Compromissos e datas de K-pop" hint="O que não tem hora avisa na véspera" on={r.events} onChange={(events) => save({ events })} />
          {r.events && <Field label="Quanto antes">{(id) => <select id={id} value={r.before} onChange={(e) => save({ before: Number(e.target.value) as Reminders['before'] })}>{BEFORE.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>}</Field>}
          <Toggle label="Tarefas com horário" on={r.tasks} onChange={(tasks) => save({ tasks })} />
          <Toggle label="Hábitos com horário" on={r.habits} onChange={(habits) => save({ habits })} />
          <Toggle label="Contas e prazos" hint="De tarefas, projetos e metas" on={r.dues} onChange={(dues) => save({ dues })} />
          <Toggle label="Estreias que acompanho" on={r.releases} onChange={(releases) => save({ releases })} />
          <Toggle label="Anotações com dia marcado" on={r.notes} onChange={(notes) => save({ notes })} />
          {(r.events || r.dues || r.releases || r.notes) && time('noticeAt', 'Hora do que não tem horário')}
          <Field label="Água, das 9h às 21h">{() => <Pick label="Água, das 9h às 21h" value={r.water} options={[[0, 'não avisar'], [2, 'a cada 2 h'], [3, 'a cada 3 h'], [4, 'a cada 4 h']]} onPick={(water) => water !== undefined && save({ water })} />}</Field>
        </div></Card>
      </div>
      {store.guest && <><details className="card"><summary>Pôr o app na tela do celular</summary><ul className="plain"><li>Android: abra no Chrome, toque nos três pontinhos e em Instalar app ou Adicionar à tela inicial. Se os avisos atrasarem, deixe a bateria do app em Sem restrições nas configurações do aparelho.</li><li>iPhone e iPad: abra no Safari, toque em Compartilhar e em Adicionar à Tela de Início.</li></ul></details>
      <details className="card"><summary>Até onde os avisos vão</summary><ul className="plain">
        <li>Eles são preparados para os próximos {R.HORIZON} dias. Abrir o app de vez em quando renova a lista.</li>
        <li>O que você muda sem internet só vale para os avisos quando o app sincronizar.</li>
        <li>Podem atrasar um ou dois minutos. Modo Foco, Não Perturbe e economia de bateria do aparelho podem segurar.</li>
        <li>Os botões Feito e Daqui a 1 h aparecem no Android e no computador. No iPhone e no iPad, toque no aviso para responder.</li>
        <li>Do us chegam recados importantes, planos, respostas aos seus posts e coisas novas em projetos, drs e listas. Posts comuns e reações não avisam.</li>
        <li>O computador só recebe com o navegador aberto, ainda que em segundo plano.</li>
        <li>Para remédios ou algo que não pode falhar, use também o alarme do aparelho.</li>
      </ul></details></>}
    </>
  );
}
/** Onde a pessoa responde a um aviso. */
export function Aviso() {
  const { ref = '' } = useParams();
  const [params] = useSearchParams();
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const go = useNavigate();
  const { sync } = useSnap();
  const { today } = useNow();
  const once = useRef(false);
  const n = R.noticeOf(db, ref);
  const leave = () => go('/', { replace: true });
  const run = (make: Parameters<typeof store.run>[0], message: string) => { store.run(make, message); leave(); };
  const done = () => run((d, c) => R.markDone(d, c, ref), 'Feito!');
  const later = (m: number, name: string) => run((d, c) => R.snooze(d, c, ref, m), `Aviso de novo ${name}`);
  const action = params.get('a');
  useEffect(() => {
    if (!n || once.current || !action) return;
    once.current = true;
    if (action === 'feito') done(); else if (action === 'adiar') later(60, 'daqui a 1 hora');
  });
  if (!n) return <Card><p>{sync === 'syncing' ? 'Procurando.' : 'Isso já não está mais aqui.'} <Link to="/">Voltar para hoje</Link></p></Card>;
  const open = () => { store.run((d, c) => R.seen(d, c, ref)); if (n.kind === 'event') { leave(); ui.event(n.id); } else if (n.kind === 'media') { leave(); ui.media(n.id); } else if (n.kind === 'note') go(`/notas/${n.id}`, { replace: true }); else if (n.kind === 'water') go('/habitos', { replace: true }); else if (ref.startsWith('goal|')) go(`/metas/${n.id}`, { replace: true }); else if (n.kind === 'bill') go('/dinheiro', { replace: true }); else if (ref.startsWith('project|')) go(`/projetos/${n.id}`, { replace: true }); else { leave(); ui.task(n.id); } };
  const doable = n.kind === 'task' || n.kind === 'habit' || n.kind === 'water';
  return (
    <Card className="answer">
      <Icon name="aviso" scale={3} />
      <h1>{n.title}</h1>
      <p>{n.open ? n.body : 'Já está feito.'}</p>
      {n.open ? <>
        <div className="actions">{doable ? <Button kind="main" onClick={done}>{n.kind === 'water' ? 'Bebi um copo' : 'Feito'}</Button> : <Button kind="main" onClick={() => run((d, c) => R.seen(d, c, ref), 'Combinado')}>Já vi</Button>}
          {n.kind !== 'habit' && <Button onClick={open}>Abrir</Button>}</div>
        <p className="fine">Me avise de novo</p>
        <div className="actions"><Button onClick={() => later(10, 'daqui a 10 minutos')}>10 min</Button><Button onClick={() => later(60, 'daqui a 1 hora')}>1 h</Button><Button onClick={() => later(180, 'daqui a 3 horas')}>3 h</Button>
          {n.kind === 'task' && <Button onClick={() => run((d, c) => R.toTomorrow(d, c, ref), 'Foi para amanhã')}>Amanhã</Button>}</div>
        {doable && n.kind !== 'water' && <Button kind="text" onClick={() => run((d, c) => R.seen(d, c, ref), 'Sem mais avisos disso hoje')}>{ref.split('|')[2] === today ? 'Hoje não' : 'Parar de avisar'}</Button>}
      </> : <Button kind="main" onClick={leave}>Ir para hoje</Button>}
    </Card>
  );
}
/** Aviso sem resposta, dentro do app. Um por vez. */
export function Waiting() {
  const db = useDb();
  const store = useStore();
  useNow();
  const n = R.waiting(db, new Date());
  if (!n) return null;
  return (
    <div className="waiting" role="status"><Icon name="aviso" /><Link className="row-main" to={`/aviso/${encodeURIComponent(n.ref)}`}><b>{n.title}</b><small>{n.body}</small></Link>
      <Button onClick={() => store.run((d, c) => R.markDone(d, c, n.ref), n.kind === 'task' || n.kind === 'habit' ? 'Feito!' : 'Combinado')}>{n.kind === 'task' || n.kind === 'habit' ? 'Feito' : 'Já vi'}</Button></div>
  );
}
