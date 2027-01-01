import { useState } from 'react';
import * as A from '../core/actions';
import { shortDay } from '../core/dates';
import { settingsOf } from '../core/model';
import { useNow, useSettings, useStore } from '../app/store';
import { Button, DateInput, Field, Toggle } from '../ui/kit';

/** Dias em que o horário fixo de trabalho não vale. */
export function Folgas() {
  const store = useStore(), s = useSettings(), { today } = useNow();
  const [from, setFrom] = useState(''), [to, setTo] = useState(''), [name, setName] = useState('');
  const list = [...(s.daysOff ?? [])].filter((o) => (o.to ?? o.from) >= today).sort((a, b) => a.from.localeCompare(b.from));
  const add = () => {
    if (!from) return;
    const off = { from, to: to > from ? to : undefined, name: name.trim() || undefined };
    store.run((d, c) => A.saveSettings(d, c, { daysOff: [...(settingsOf(d).daysOff ?? []).filter((o) => o.from !== from), off] }), 'Folga cadastrada');
    setFrom(''); setTo(''); setName('');
  };
  return <div className="stack">
    <Toggle label="Folgo nos feriados nacionais" hint="Carnaval, Corpus Christi e feriado da cidade não entram sozinhos" on={!s.workHolidays} onChange={(on) => store.run((d, c) => A.saveSettings(d, c, { workHolidays: on ? undefined : true }))} />
    <div className="two"><Field label="Folga em">{(x) => <DateInput id={x} value={from} onPick={setFrom} />}</Field><Field label="Até" hint="Só para mais de um dia">{(x) => <DateInput id={x} min={from || undefined} value={to} onPick={setTo} />}</Field></div>
    <Field label="Nome da folga">{(x) => <input id={x} maxLength={40} placeholder="Opcional" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
    <div className="actions"><Button disabled={!from} onClick={add}>Cadastrar folga</Button></div>
    {list.length > 0 && <ul className="rows">{list.map((o) => <li key={o.from} className="row"><b className="grow">{o.name ?? 'Folga'}</b><small>{shortDay(o.from)}{o.to ? ` a ${shortDay(o.to)}` : ''}</small><Button kind="text" className="mini" aria-label={`Tirar ${o.name ?? 'folga'} de ${shortDay(o.from)}`} onClick={() => store.run((d, c) => A.saveSettings(d, c, { daysOff: (settingsOf(d).daysOff ?? []).filter((x) => x.from !== o.from) }), 'Folga tirada')}>×</Button></li>)}</ul>}
  </div>;
}
