import { useNavigate } from 'react-router-dom';
import * as A from '../core/actions';
import { roomOf, ROOMS } from '../core/house';
import { addDays } from '../core/dates';
import { blockers, doneDay, isLive, itemByKey } from '../core/items';
import { all, get, type Task } from '../core/model';
import { describeRule } from '../core/recurrence';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { usePatch } from '../app/ui';
import { AutoText, Button, DateInput, Field, Pick, Sheet } from '../ui/kit';
import { PackField } from './Prontas';
import { RemindField, RuleEditor, StepsEditor, useTaskActions, TimesBox } from './parts';

const SUGGESTED = ['Separar o que vou precisar', 'Fazer só os primeiros 5 minutos', 'Continuar até onde der', 'Guardar tudo'];

export function TaskSheet({ itemKey, onClose }: { itemKey: string; onClose: () => void }) {
  const db = useDb();
  const store = useStore();
  const patch = usePatch();
  const go = useNavigate();
  const act = useTaskActions();
  const { today } = useNow();
  const { areas } = useSettings();
  const item = itemByKey(db, itemKey);
  if (!item) return null;
  const t = item.task;
  const save = (f: Partial<Task>) => patch('task', t.id, f);
  const live = isLive(t);
  const projects = all(db, 'project').filter((p) => p.status === 'open' || p.id === t.projectId);
  const goals = all(db, 'goal').filter((g) => g.status === 'open' || g.id === t.goalId);
  const topics = all(db, 'topic').filter((g) => g.status === 'open' || g.id === t.topicId);
  const others = all(db, 'task').filter((x) => x.id !== t.id && (isLive(x) || t.dependsOn?.includes(x.id)));
  const waiting = blockers(db, t);
  const steps = t.steps ?? [];
  const chosenArea = areas.includes(t.area ?? '') || !t.area ? areas : [...areas, t.area];
  return (
    <Sheet title={item.done ? 'Tarefa feita' : t.what ? { work: 'Entrega', exam: 'Prova', reading: 'Leitura' }[t.what] : 'Tarefa'} onClose={onClose}>
      <div className="stack">
        <AutoText className="big" aria-label="Título" required value={t.title} onSave={(title) => save({ title })} />
        {waiting.length > 0 && !item.done && <p className="note">Esta tarefa espera por "{waiting[0].title}".</p>}
        <div className="actions">
          {(live || item.done) && <Button kind="main" onClick={() => { act.toggle(item); if (!item.done) onClose(); }}>{item.done ? 'Reabrir' : 'Concluir'}</Button>}
          {live && !item.done && <Button onClick={() => { onClose(); go(`/foco/${encodeURIComponent(item.key)}`); }}>Começar com foco</Button>}
          {!live && !item.done && <Button kind="main" onClick={() => store.run(() => A.setTaskStatus(t, 'open'), 'Tarefa de volta')}>Trazer de volta</Button>}
        </div>
        {live && !item.done && (
          <Field label={item.occ ? 'Quando fazer desta vez' : 'Quando fazer'}>{(id) => (
            <div className="when">
              <Pick label="Atalhos de data" value={item.day ?? 'none'} options={[[today, 'Hoje'], [addDays(today, 1), 'Amanhã'], ['none', item.occ ? 'Pular desta vez' : 'Sem data']]} onPick={(d) => { act.move(item, !d || d === 'none' ? undefined : d, today); if (item.occ && d === 'none') onClose(); }} />
              <DateInput id={id} value={item.day ?? ''} onPick={(d) => d && act.move(item, d, today)} />
            </div>)}
          </Field>
        )}
        {live && !item.done && !t.rule && t.date && <Field label="Até que dia vai (opcional)">{(id) => <DateInput id={id} min={t.date} value={t.endDate ?? ''} onPick={(d) => save({ endDate: d > t.date! ? d : undefined })} />}</Field>}
        {!steps.length && live && <div className="inline-note">Parece grande? <Button kind="text" onClick={() => store.run((_, c) => [{ ...t, steps: SUGGESTED.map((s) => A.step(c, s)) }], 'Etapas sugeridas, mude como quiser')}>Dividir em etapas</Button></div>}
        {steps.length > 0 && <Field label="Etapas">{() => <StepsEditor label="Etapa" steps={steps} onToggle={(sid) => save({ steps: steps.map((s) => (s.id === sid ? { ...s, done: !s.done } : s)) })} onChange={(s) => save({ steps: s })} />}</Field>}

        {t.area === 'Casa' && <Field label="Cômodo">{() => <Pick label="Cômodo" value={roomOf(t)} options={ROOMS} onPick={(room) => room && save({ room })} />}</Field>}
        {live && !item.done && <PackField task={t} save={save} />}
        {live && !item.done && (t.area === 'Casa' || !!t.times?.length) && <TimesBox of={t} itemKey={item.key} name={t.title} />}
        <details>
          <summary>Mais opções</summary>
          <div className="stack">
            <Field label="Primeiro passo">{(id) => <AutoText id={id} placeholder="O menor começo possível" value={t.firstStep ?? ''} onSave={(v) => save({ firstStep: v.trim() || undefined })} />}</Field>
            {!steps.length && <Field label="Etapas">{() => <StepsEditor label="Etapa" steps={steps} onToggle={() => undefined} onChange={(s) => save({ steps: s })} />}</Field>}
            <div className="two">
              <Field label="Horário">{(id) => <input id={id} type="time" value={t.time ?? ''} onChange={(e) => save({ time: e.target.value || undefined, ...(e.target.value && !t.date ? { date: today } : {}) })} />}</Field>
              <Field label="Prazo final" hint="Até quando precisa ficar pronto">{(id) => <DateInput id={id} value={t.deadline ?? ''} onPick={(d) => save({ deadline: d || undefined })} />}</Field>
            </div>
            {t.time && <RemindField value={t.remind} standard={0} onPick={(remind) => save({ remind })} />}
            <Field label={t.rule ? `Repete ${describeRule(t.rule)}` : 'Repetir'}>{() => <RuleEditor rule={t.rule} start={t.date ?? today} onChange={(rule) => { save({ rule, endDate: undefined, ...(rule && !t.date ? { date: today } : {}) }); if (!!rule !== !!t.rule) onClose(); }} />}</Field>
            <Field label="Quanto tempo leva">{() => <Pick label="Duração" clearable value={t.minutes} options={[...(t.minutes && ![5, 15, 30, 60, 120].includes(t.minutes) ? [[t.minutes, `${t.minutes} min`] as [number, string]] : []), [5, '5 min'], [15, '15 min'], [30, '30 min'], [60, '1 h'], [120, '2 h']]} onPick={(minutes) => save({ minutes })} />}</Field>
            <Field label="Energia que pede">{() => <Pick label="Energia" clearable value={t.energy} options={[[1, 'Baixa'], [2, 'Média'], [3, 'Alta']]} onPick={(energy) => save({ energy })} />}</Field>
            <Field label="Prioridade">{() => <Pick label="Prioridade" clearable value={t.priority} options={[[1, 'Alta'], [2, 'Média'], [3, 'Baixa']]} onPick={(priority) => save({ priority })} />}</Field>
            <Field label="Área">{() => <Pick label="Área" clearable value={t.area} options={chosenArea.map((a) => [a, a] as const)} onPick={(area) => save({ area })} />}</Field>
            {projects.length > 0 && <Field label="Projeto">{(id) => <select id={id} value={t.projectId ?? ''} onChange={(e) => save({ projectId: e.target.value || undefined })}><option value="">Nenhum</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}</Field>}
            {goals.length > 0 && <Field label="Meta">{(id) => <select id={id} value={t.goalId ?? ''} onChange={(e) => save({ goalId: e.target.value || undefined })}><option value="">Nenhuma</option>{goals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}</Field>}
            {topics.length > 0 && <Field label="Estudo ou trabalho">{(id) => <select id={id} value={t.topicId ?? ''} onChange={(e) => save({ topicId: e.target.value || undefined })}><option value="">Nenhum</option>{topics.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}</Field>}
            {others.length > 0 && <Field label="Só depois de">{(id) => <select id={id} value={t.dependsOn?.[0] ?? ''} onChange={(e) => save({ dependsOn: e.target.value ? [e.target.value] : undefined })}><option value="">Nada</option>{others.filter((o) => !get(db, 'task', o.id)?.dependsOn?.includes(t.id)).map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}</select>}</Field>}
            <Field label="Descrição">{(id) => <AutoText id={id} multiline value={t.description ?? ''} onSave={(v) => save({ description: v || undefined })} />}</Field>
            {live && !item.done && <Field label="Já fiz em outro dia">{(id) => <DateInput id={id} max={today} value="" onPick={(on) => { if (on && on <= today) { store.run((d, c) => A.completeTask(d, c, item, on), 'Registrada com a data certa'); onClose(); } }} />}</Field>}
            {item.done && <p className="note">Feita em {doneDay(db, item)?.split('-').reverse().join('/')}.</p>}
            <div className="actions quiet">
              {live && <Button kind="text" onClick={() => { store.run(() => A.setTaskStatus(t, 'archived'), 'Tarefa arquivada'); onClose(); }}>Arquivar</Button>}
              {live && <Button kind="text" onClick={() => { store.run(() => A.setTaskStatus(t, 'cancelled'), 'Tarefa cancelada'); onClose(); }}>Cancelar tarefa</Button>}
              <Button kind="text" onClick={() => { store.run((_, c) => A.remove(c, t), 'Tarefa apagada'); onClose(); }}>Apagar</Button>
            </div>
          </div>
        </details>
      </div>
    </Sheet>
  );
}
