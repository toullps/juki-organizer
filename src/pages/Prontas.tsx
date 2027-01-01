import { useState } from 'react';
import * as A from '../core/actions';
import { settingsOf, type Settings, type Task } from '../core/model';
import { useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { AutoText, Button, Field } from '../ui/kit';

type Pack = NonNullable<Settings['packs']>[number];
const lines = (t: string) => t.split('\n').map((x) => x.trim()).filter(Boolean);
function usePacks() {
  const store = useStore();
  const list = [...(useSettings().packs ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const set = (f: (l: Pack[]) => Pack[], m?: string) => store.run((d, c) => A.saveSettings(d, c, { packs: f(settingsOf(d).packs ?? []) }), m);
  return { list, set };
}
/** Dentro da tarefa: trazer as etapas de uma lista ou guardar as desta. */
export function PackField({ task: t, save }: { task: Task; save: (f: Partial<Task>) => void }) {
  const store = useStore();
  const { list, set } = usePacks();
  const steps = t.steps ?? [];
  const same = list.some((p) => p.name === t.title && p.steps.join('\n') === steps.map((s) => s.title).join('\n'));
  if (!list.length && !steps.length) return null;
  return <div className="inline-note">
    {list.length > 0 && <select aria-label="Usar uma lista pronta" value="" onChange={(e) => { const p = list.find((x) => x.id === e.target.value); if (p) { save({ steps: [...steps, ...p.steps.map((title) => ({ id: crypto.randomUUID(), title, done: false }))] }); store.say(`Etapas de "${p.name}" na tarefa`); } }}><option value="">Usar lista pronta</option>{list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
    {steps.length > 0 && !same && <Button kind="text" onClick={() => set((l) => [...l.filter((p) => p.name !== t.title), { id: crypto.randomUUID(), name: t.title, steps: steps.map((s) => s.title) }], 'Guardada nas listas prontas')}>Guardar como lista pronta</Button>}
  </div>;
}
/** Na página de tarefas: ver, mudar e começar uma tarefa a partir delas. */
export function Packs() {
  const store = useStore();
  const ui = useUi();
  const { list, set } = usePacks();
  const [name, setName] = useState(''), [text, setText] = useState('');
  const change = (id: string, f: Partial<Pack>) => set((l) => l.map((p) => (p.id === id ? { ...p, ...f } : p)));
  const use = (p: Pack) => { const [made] = store.run((_, c) => [A.newTask(c, p.name, { date: c.today, steps: p.steps.map((s) => A.step(c, s)) })], 'Tarefa criada para hoje'); ui.task(made.id); };
  const add = () => { if (!name.trim() || !lines(text).length) return; set((l) => [...l, { id: crypto.randomUUID(), name: name.trim(), steps: lines(text) }], 'Lista guardada'); setName(''); setText(''); };
  return <details className="card packs"><summary>Listas prontas{list.length ? ` (${list.length})` : ''}</summary>
    <p className="fine">Etapas que se repetem, como arrumar a mala. Escreva uma vez e use quando precisar.</p>
    {list.length > 0 && <ul className="rows">{list.map((p) => <li key={p.id}><details><summary><b>{p.name}</b><small>{p.steps.length === 1 ? '1 etapa' : `${p.steps.length} etapas`}</small></summary><div className="stack">
      <Field label="Nome">{(x) => <AutoText id={x} required value={p.name} onSave={(v) => change(p.id, { name: v.trim() })} />}</Field>
      <Field label="Etapas" hint="Uma por linha">{(x) => <AutoText id={x} multiline required value={p.steps.join('\n')} onSave={(v) => { if (lines(v).length) change(p.id, { steps: lines(v) }); }} />}</Field>
      <div className="actions"><Button kind="text" onClick={() => set((l) => l.filter((o) => o.id !== p.id), 'Lista apagada')}>Apagar</Button></div></div></details><Button className="mini" aria-label={`Usar ${p.name}`} onClick={() => use(p)}>usar</Button></li>)}</ul>}
    <details open={!list.length}><summary>Nova lista</summary><div className="stack">
      <Field label="Nome da lista">{(x) => <input id={x} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      <Field label="Etapas da lista" hint="Uma por linha">{(x) => <textarea id={x} rows={4} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      <div className="actions"><Button disabled={!name.trim() || !lines(text).length} onClick={add}>Guardar lista</Button></div></div></details>
  </details>;
}
