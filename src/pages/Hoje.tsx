import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import * as A from '../core/actions';
import { longDay, shortDay } from '../core/dates';
import { habitCounts, habitsOn, itemsOn, logOf, taskView } from '../core/items';
import { get, type Energy, type Mode } from '../core/model';
import { defaultEnergy } from '../core/suggest';
import { flipTheme, isDark } from '../core/themes';
import * as W from '../core/widgets';
import { useDb, useNow, useSettings, useSnap, useStore } from '../app/store';
import { Button, Card, Icon, LineBow, Pick } from '../ui/kit';
import { usePhoto } from '../ui/photos';
import { Board } from './Quadro';
import { Waiting } from './Lembretes';
import { UsPins } from './Us';

const hello = (time: string) => (time < '05:00' ? 'Boa madrugada' : time < '12:00' ? 'Bom dia' : time < '18:00' ? 'Boa tarde' : 'Boa noite');
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

export function Hoje() {
  const db = useDb();
  const store = useStore();
  const { away } = useSnap();
  const s = useSettings();
  const { today, time } = useNow();
  const phone = useNarrow();
  const state = get(db, 'day', A.dayId(today));
  const energy = state?.energy ?? defaultEnergy(time);
  const mode = state?.mode ?? 'complete';
  const [minutes, setMinutes] = useState<number>();
  const [asking, ask] = useState(false);
  const [editing, edit] = useState(false);
  const cover = usePhoto('topo');
  const dark = isDark(s, today, time);
  const list = itemsOn(db, today), care = habitsOn(db, today);
  const total = list.length + care.length;
  const did = list.filter((i) => i.done).length + care.filter((h) => habitCounts(logOf(db, h.id, today))).length;
  const start = () => {
    // Guarda a ordem que está na tela, para nada pular de lugar ao começar.
    if (!s.home) store.run((d, c) => W.saveHome(d, c, W.homeOf(s, phone)));
    edit(true);
  };
  return (
    <>
      {away >= 4 && (
        <Card className="tile"><div className="spot-row"><Icon name="xicara" scale={4} /><div className="grow"><h2>Que bom te ver por aqui</h2><p>Nada se perdeu. Quer escolher junto o que ainda importa?</p></div>
          <div className="actions"><Link className="btn main" to="/retorno">Rever com calma</Link><Button kind="text" onClick={store.welcomeBack}>Agora não</Button></div></div></Card>
      )}
      {cover['data-photo'] && <div className="hero" {...cover} />}
      <header className="day-title">
        <span className="emblem" aria-hidden="true"><LineBow className="" /></span>
        <div className="grow"><p>{cap(longDay(today))}</p><h1>{hello(time)}{s.name ? `, ${s.name}` : ''}</h1></div>
        <div className="hero-tools">
          <button type="button" className="icon-btn" aria-label="Como estou agora" title="Como estou agora" aria-expanded={asking} onClick={() => ask(!asking)}><Icon name="energia" /></button>
          <Link to="/busca" className="icon-btn" aria-label="Buscar"><Icon name="busca" /></Link>
          {!store.guest && <button type="button" className="icon-btn" aria-label={dark ? 'Usar tema claro' : 'Usar tema escuro'} onClick={() => store.run((d, c) => A.saveSettings(d, c, flipTheme(s, today, time)))}><Icon name={dark ? 'dia' : 'lua'} /></button>}
          {!editing && <button type="button" className="icon-btn" aria-label="Arrumar os cartões" title="Arrumar os cartões" onClick={start}><Icon name="arrumar" /></button>}
        </div>
      </header>
      {(asking || !!state?.energy || !!minutes || mode !== 'complete') && <Now energy={energy} mode={mode} minutes={minutes} setMinutes={setMinutes} />}
      <Waiting />
      <UsPins />
      <Board now={{ energy, minutes, mode }} phone={phone} editing={editing} done={() => edit(false)} />
      {s.showProgress && total > 0 && mode !== 'light' && <p className="fine center">{did} de {total} feitas hoje, {longDay(today)}</p>}
      {s.showOverdue && taskView(db, 'review', today).length > 0 && <p className="fine center"><Link to="/retorno">{taskView(db, 'review', today).length} para rever</Link></p>}
      {today < '2027-01-01' && s.game && <p className="fine center">XP e pontos começam em {shortDay('2027-01-01')}</p>}
    </>
  );
}
function useNarrow() {
  const [query] = useState(() => window.matchMedia('(max-width: 700px)'));
  const [narrow, set] = useState(query.matches);
  useEffect(() => { const on = () => set(query.matches); query.addEventListener('change', on); return () => query.removeEventListener('change', on); }, [query]);
  return narrow;
}

const MODES: [Mode, string][] = [['complete', 'Tudo'], ['essential', 'Essencial'], ['light', 'Leve']];
const TIMES: [number, string][] = [[5, '5 min'], [15, '15 min'], [30, '30 min'], [60, '1 h']];
const ENERGY: [Energy, string][] = [[1, 'Baixa'], [2, 'Média'], [3, 'Alta']];
/** Como a pessoa está agora: três etiquetas, e cada uma abre só as suas opções. */
function Now({ energy, mode, minutes, setMinutes }: { energy: Energy; mode: Mode; minutes?: number; setMinutes: (m?: number) => void }) {
  const store = useStore();
  const [open, set] = useState<'energy' | 'time' | 'mode'>();
  const name = <T,>(list: [T, string][], v: T) => list.find(([k]) => k === v)?.[1] ?? '';
  const pill = (id: 'energy' | 'time' | 'mode', tone: string, text: ReactNode) => <button type="button" className="pill" aria-expanded={open === id} onClick={() => set(open === id ? undefined : id)}><span className={`tag ${tone}`}>{text}</span></button>;
  return (
    <div className="prop"><span><Icon name="energia" />Agora</span><div>
      {pill('energy', 't3', `Energia ${name(ENERGY, energy).toLowerCase()}`)}{pill('time', 't1', minutes ? `Tenho ${name(TIMES, minutes)}` : 'Sem pressa')}{pill('mode', 't5', `Ver ${name(MODES, mode).toLowerCase()}`)}
      {open === 'energy' && <Pick label="Minha energia agora" value={energy} options={ENERGY} onPick={(e) => { store.run((d, c) => A.setDay(d, c, { energy: e as Energy })); set(undefined); }} />}
      {open === 'time' && <Pick label="Tempo disponível" clearable value={minutes} options={TIMES} onPick={(m) => { setMinutes(m); set(undefined); }} />}
      {open === 'mode' && <Pick label="Quanto mostrar" value={mode} options={MODES} onPick={(m) => { store.run((d, c) => A.setDay(d, c, { mode: m })); set(undefined); }} />}
    </div></div>
  );
}
