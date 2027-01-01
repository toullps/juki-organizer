import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import * as A from '../core/actions';
import { itemByKey, nextStep } from '../core/items';
import { get, settingsOf } from '../core/model';
import { addTime } from '../core/timing';
import { useDb, useSettings, useStore } from '../app/store';
import { Button, Icon, Pick, Ring } from '../ui/kit';
import { StepsEditor } from './parts';
import { usePatch } from '../app/ui';
import { useStep } from '../app/nook';

const KEY = 'juki2027:foco';
interface Running { task: string; startedAt: number; pausedAt?: number; pausedMs: number; minutes: number }
const read = (): Running | undefined => { try { const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Running | null; return r && Date.now() - r.startedAt < 12 * 3_600_000 ? r : undefined; } catch { return undefined; } };
const write = (r?: Running) => { try { if (r) localStorage.setItem(KEY, JSON.stringify(r)); else localStorage.removeItem(KEY); } catch { /* sem armazenamento */ } };
const spent = (r: Running, now: number) => Math.max(0, (r.pausedAt ?? now) - r.startedAt - r.pausedMs);

/** Uma coisa por vez. O tempo é medido pelo relógio, então continua certo se a tela apagar. */
export function Foco() {
  const { key = '' } = useParams();
  const db = useDb();
  const store = useStore();
  const patch = usePatch();
  const { remind } = useSettings();
  const go = useNavigate();
  const item = itemByKey(db, key), part = useStep(key), [params] = useSearchParams(), asked = Number(params.get('min')) || 0;
  const [run, setRun] = useState<Running | undefined>(() => { const r = read(); return r?.task === key ? r : asked > 0 && asked <= 60 && (item || part) ? { task: key, startedAt: Date.now(), pausedMs: 0, minutes: asked } : undefined; });
  const [minutes, setMinutes] = useState(item?.task.minutes && item.task.minutes <= 60 ? item.task.minutes : 15);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!run || run.pausedAt) return; const t = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(t); }, [run]);
  useEffect(() => write(run), [run]);
  // O fim do tempo vai para a lista de avisos do servidor: o celular toca mesmo com outro app aberto.
  const title = item?.task.title ?? part?.title ?? '', ends = run && !run.pausedAt ? new Date(run.startedAt + run.pausedMs + run.minutes * 60_000).toISOString() : undefined;
  useEffect(() => { if (ends) store.run((d, c) => (settingsOf(d).focusEnd?.at === ends ? [] : A.saveSettings(d, c, { focusEnd: { key, title, at: ends } }))); }, [ends, key, title, store]);
  const quiet = () => store.run((d, c) => (settingsOf(d).focusEnd ? A.saveSettings(d, c, { focusEnd: undefined }) : []));
  // Aberto já contando: a tarefa passa a estar em andamento, como no botão Começar.
  useEffect(() => { if (run && item?.task.status === 'open' && !item.occ) store.run(() => A.setTaskStatus(item.task, 'doing')); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!item && !part) return <div className="focus"><h1>Essa tarefa não está mais aqui</h1><Button kind="main" onClick={() => go('/')}>Voltar para hoje</Button></div>;
  const t = item?.task;
  const ms = run ? spent(run, now) : 0;
  const left = Math.max(0, (run?.minutes ?? minutes) * 60_000 - ms);
  const over = !!run && left === 0;
  const clock = `${Math.floor(Math.ceil(left / 1000) / 60)}:${String(Math.ceil(left / 1000) % 60).padStart(2, '0')}`;
  const start = () => {
    const at = Date.now();
    setNow(at);
    setRun({ task: key, startedAt: at, pausedMs: 0, minutes });
    if (t?.status === 'open') store.run(() => A.setTaskStatus(t, 'doing'));
  };
  const pause = () => { if (!run?.pausedAt) quiet(); const at = Date.now(); setNow(at); setRun((r) => r && (r.pausedAt ? { ...r, pausedMs: r.pausedMs + at - r.pausedAt, pausedAt: undefined } : { ...r, pausedAt: at })); };
  const finish = (complete: boolean) => {
    const done = run ? Math.min(Math.round(spent(run, Date.now()) / 60_000), run.minutes) : 0;
    const seconds = run ? spent(run, Date.now()) / 1000 : 0;
    write();
    quiet();
    setRun(undefined);
    store.run((d, c) => {
      const fresh = itemByKey(d, key);
      const session = A.logFocus(d, c, title, done, t?.id, part?.project);
      return [...session, ...(complete && fresh ? (fresh.task.area === 'Casa' ? addTime(d, A.completeTask(d, c, fresh), fresh.task.id, seconds) : A.completeTask(d, c, fresh)) : [])];
    }, complete ? 'Feito!' : done ? `${done} min de foco anotados` : undefined);
    if (complete && !item) part?.finish();
    go(part?.to ?? (params.get('p') ? `/projetos/${params.get('p')}` : params.get('de') === 'casa' ? '/casa' : '/'), { state: { back: true } });
  };
  const steps = t?.steps ?? [];
  const step = t && nextStep(t);
  return (
    <div className="focus">
      {!run && <Icon name="xicara" scale={6} />}
      <h1>{title}</h1>
      {step && <p className="lead">{over ? 'próximo passo' : 'agora'}: {step}</p>}
      {run ? <>
        <Ring left={left / (run.minutes * 60_000)}><p className="timer" role="timer" aria-label={over ? 'Tempo terminou' : `Faltam ${clock}`}>{over ? 'Tempo!' : clock}</p><small>de {run.minutes} minutos</small></Ring>
        {!over && !run.pausedAt && <p className="fine">{remind.on ? 'O celular avisa no fim, mesmo com outro app aberto.' : <>Quer um aviso no fim? <Link to="/lembretes">Ligue os lembretes</Link>.</>}</p>}
        {over && <p>Como ficou? Parar por aqui também vale.</p>}
        <div className="actions">
          <Button kind="main" onClick={() => finish(true)}>Terminei {t ? 'a tarefa' : 'este passo'}</Button>
          {over ? <Button onClick={() => setRun({ ...run, minutes: run.minutes + 10 })}>Mais 10 min</Button> : <Button onClick={pause}>{run.pausedAt ? 'Continuar' : 'Pausar'}</Button>}
          <Button kind="text" onClick={() => finish(false)}>Parar por aqui</Button>
        </div>
      </> : <>
        <Pick label="Duração do foco" value={minutes} options={[[5, '5 min'], [10, '10 min'], [15, '15 min'], [25, '25 min'], [45, '45 min']]} onPick={(m) => setMinutes(m ?? 15)} />
        <div className="actions"><Button kind="main" onClick={start}>Começar {minutes} min</Button><Button onClick={() => finish(true)}>Já terminei</Button><Button kind="text" onClick={() => go(-1)}>Voltar</Button></div>
      </>}
      {t && steps.length > 0 && <div className="focus-steps"><StepsEditor label="Etapa" steps={steps} onToggle={(s) => patch('task', t.id, { steps: get(db, 'task', t.id)!.steps!.map((x) => (x.id === s ? { ...x, done: !x.done } : x)) })} onChange={(s) => patch('task', t.id, { steps: s })} /></div>}
    </div>
  );
}
