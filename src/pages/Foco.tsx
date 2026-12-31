import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import * as A from '../core/actions';
import { itemByKey, nextStep } from '../core/items';
import { get } from '../core/model';
import { useDb, useSettings, useStore } from '../app/store';
import { Button, Icon, Pick, Ring } from '../ui/kit';
import { StepsEditor } from './parts';
import { usePatch } from '../app/ui';

const KEY = 'juki2027:foco';
interface Running { task: string; startedAt: number; pausedAt?: number; pausedMs: number; minutes: number }
const read = (): Running | undefined => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') ?? undefined; } catch { return undefined; } };
const write = (r?: Running) => { try { if (r) sessionStorage.setItem(KEY, JSON.stringify(r)); else sessionStorage.removeItem(KEY); } catch { /* sem armazenamento */ } };
/** Para quem ligou isso no us: o outro vê só que há alguém focando. */
function usePresence(until: number | undefined, minutes = 0) {
  const store = useStore();
  const on = !!useSettings().us?.focus;
  useEffect(() => {
    const { us } = store, id = `focus:${store.local.scope}`;
    if (!on || !until || us.snapshot().state !== 'on' || until < Date.now()) return;
    us.put('focus', { until: new Date(until).toISOString(), minutes, done: true }, {}, id);
    return () => { const row = us.snapshot().items.find((i) => i.id === id); if (row) us.remove(row); };
  }, [store, on, until, minutes]);
}
const spent = (r: Running, now: number) => Math.max(0, (r.pausedAt ?? now) - r.startedAt - r.pausedMs);

/** Uma coisa por vez. O tempo é medido pelo relógio, então continua certo se a tela apagar. */
export function Foco() {
  const { key = '' } = useParams();
  const db = useDb();
  const store = useStore();
  const patch = usePatch();
  const go = useNavigate();
  const item = itemByKey(db, key);
  const [run, setRun] = useState<Running | undefined>(() => { const r = read(); return r?.task === key ? r : undefined; });
  const [minutes, setMinutes] = useState(item?.task.minutes && item.task.minutes <= 60 ? item.task.minutes : 15);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!run || run.pausedAt) return; const t = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(t); }, [run]);
  useEffect(() => write(run), [run]);
  usePresence(run && !run.pausedAt ? run.startedAt + run.pausedMs + run.minutes * 60_000 : undefined, run?.minutes);
  if (!item) return <div className="focus"><h1>Essa tarefa não está mais aqui</h1><Button kind="main" onClick={() => go('/')}>Voltar para hoje</Button></div>;
  const t = item.task;
  const ms = run ? spent(run, now) : 0;
  const left = Math.max(0, (run?.minutes ?? minutes) * 60_000 - ms);
  const over = !!run && left === 0;
  const clock = `${Math.floor(Math.ceil(left / 1000) / 60)}:${String(Math.ceil(left / 1000) % 60).padStart(2, '0')}`;
  const start = () => {
    const at = Date.now();
    setNow(at);
    setRun({ task: key, startedAt: at, pausedMs: 0, minutes });
    if (t.status === 'open') store.run(() => A.setTaskStatus(t, 'doing'));
  };
  const pause = () => { const at = Date.now(); setNow(at); setRun((r) => r && (r.pausedAt ? { ...r, pausedMs: r.pausedMs + at - r.pausedAt, pausedAt: undefined } : { ...r, pausedAt: at })); };
  const finish = (complete: boolean) => {
    const done = run ? Math.min(Math.round(spent(run, Date.now()) / 60_000), run.minutes) : 0;
    write();
    setRun(undefined);
    store.run((d, c) => {
      const fresh = itemByKey(d, key);
      const session = A.logFocus(d, c, t.title, done, t.id);
      return [...session, ...(complete && fresh ? A.completeTask(d, c, fresh) : [])];
    }, complete ? 'Feito!' : done ? `${done} min de foco anotados` : undefined);
    go('/');
  };
  const steps = t.steps ?? [];
  const step = nextStep(t);
  return (
    <div className="focus">
      {!run && <Icon name="xicara" scale={6} />}
      <h1>{t.title}</h1>
      {step && <p className="lead">{over ? 'próximo passo' : 'agora'}: {step}</p>}
      {run ? <>
        <Ring left={left / (run.minutes * 60_000)}><p className="timer" role="timer" aria-label={over ? 'Tempo terminou' : `Faltam ${clock}`}>{over ? 'Tempo!' : clock}</p><small>de {run.minutes} minutos</small></Ring>
        {over && <p>Como ficou? Parar por aqui também vale.</p>}
        <div className="actions">
          <Button kind="main" onClick={() => finish(true)}>Terminei a tarefa</Button>
          {over ? <Button onClick={() => setRun({ ...run, minutes: run.minutes + 10 })}>Mais 10 min</Button> : <Button onClick={pause}>{run.pausedAt ? 'Continuar' : 'Pausar'}</Button>}
          <Button kind="text" onClick={() => finish(false)}>Parar por aqui</Button>
        </div>
      </> : <>
        <Pick label="Duração do foco" value={minutes} options={[[5, '5 min'], [15, '15 min'], [25, '25 min'], [45, '45 min']]} onPick={(m) => setMinutes(m ?? 15)} />
        <div className="actions"><Button kind="main" onClick={start}>Começar {minutes} min</Button><Button onClick={() => finish(true)}>Já terminei</Button><Button kind="text" onClick={() => go(-1)}>Voltar</Button></div>
      </>}
      {steps.length > 0 && <div className="focus-steps"><StepsEditor label="Etapa" steps={steps} onToggle={(s) => patch('task', t.id, { steps: get(db, 'task', t.id)!.steps!.map((x) => (x.id === s ? { ...x, done: !x.done } : x)) })} onChange={(s) => patch('task', t.id, { steps: s })} /></div>}
    </div>
  );
}
