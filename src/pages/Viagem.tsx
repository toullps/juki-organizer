import { useState } from 'react';
import * as A from '../core/actions';
import { addDays, shortDay } from '../core/dates';
import { tripOn } from '../core/items';
import { settingsOf } from '../core/model';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { Button, DateInput, Field } from '../ui/kit';

function useTrips() {
  const store = useStore();
  const { today } = useNow();
  const set = (f: (t: { from: string; to: string }[]) => { from: string; to: string }[], m: string) => store.run((d, c) => A.saveSettings(d, c, { trips: f(settingsOf(d).trips ?? []) }), m);
  return {
    // Os dias já viajados ficam guardados, para a sequência dos hábitos não quebrar.
    back: () => set((l) => l.flatMap((t) => (today < t.from || today > t.to ? [t] : t.from < today ? [{ ...t, to: addDays(today, -1) }] : [])), 'Hábitos e casa de volta'),
    add: (from: string, to: string) => set((l) => [...l.filter((t) => t.to < from || t.from > to), { from, to }], 'Viagem marcada'),
    drop: (from: string) => set((l) => l.filter((t) => t.from !== from), 'Viagem tirada'),
  };
}
/** Uma linha discreta enquanto a viagem dura. */
export function EmViagem() {
  const db = useDb();
  const { today } = useNow();
  const { back } = useTrips();
  const trip = tripOn(db, today);
  return trip ? <p className="fine center">Modo viagem até {shortDay(trip.to)}. Hábitos e casa em pausa. <button type="button" className="linkish" onClick={back}>Já voltei</button></p> : null;
}
export function Viagem() {
  const { trips } = useSettings();
  const { today } = useNow();
  const act = useTrips();
  const [from, setFrom] = useState(today), [to, setTo] = useState('');
  const list = (trips ?? []).filter((t) => t.to >= today).sort((a, b) => a.from.localeCompare(b.from));
  return <div className="stack">
    <p className="fine">Hábitos e rotinas da casa ficam em pausa nesses dias e voltam sozinhos. Nada fica para trás.</p>
    {list.length > 0 && <ul className="rows">{list.map((t) => { const now = t.from <= today; return <li key={t.from} className="row"><b className="grow">{now ? 'Viajando agora' : 'Viagem marcada'}</b><small>{shortDay(t.from)} a {shortDay(t.to)}</small><Button kind="text" className="mini" onClick={() => (now ? act.back() : act.drop(t.from))}>{now ? 'já voltei' : 'tirar'}</Button></li>; })}</ul>}
    <div className="two"><Field label="Saio em">{(x) => <DateInput id={x} min={today} value={from} onPick={setFrom} />}</Field><Field label="Último dia fora">{(x) => <DateInput id={x} min={from || today} value={to} onPick={setTo} />}</Field></div>
    <div className="actions"><Button disabled={!from || !to || to < from} onClick={() => { act.add(from, to); setTo(''); }}>Marcar viagem</Button></div>
  </div>;
}
