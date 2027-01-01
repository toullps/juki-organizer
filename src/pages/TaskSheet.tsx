import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import * as A from '../core/actions';
import { roomOf, ROOMS } from '../core/house';
import { addDays, niceTime, relativeDay, shortDay, weekday, WEEKDAYS, type Day } from '../core/dates';
import { blockers, changedTimes, doneDay, isLive, itemByKey, nextItem, occurrenceOf } from '../core/items';
import { all, get, type Occurrence, type Task } from '../core/model';
import { describeRule, occursOn } from '../core/recurrence';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { usePatch, useUi } from '../app/ui';
import { AutoText, Button, DateInput, Field, Icon, Pick, Sheet, type IconName } from '../ui/kit';
import { PackField } from './Prontas';
import { BEFORE, RemindField, RuleEditor, StepsEditor, useTaskActions, TimesBox } from './parts';

const dayName = (d: Day) => `${WEEKDAYS[weekday(d)].slice(0, 3)}, ${shortDay(d)}`;
const SUGGESTED = ['Separar o que vou precisar', 'Fazer só os primeiros 5 minutos', 'Continuar até onde der', 'Guardar tudo'];

const MINUTES: [number, string][] = [[5, '5 min'], [15, '15 min'], [30, '30 min'], [60, '1 h'], [120, '2 h']];
const LEVEL = ['', 'Baixa', 'Média', 'Alta'], PRIORITY = ['', 'Alta', 'Média', 'Baixa'];

/** Uma linha com o que já está escolhido. Tocar abre só aquele pedaço para mudar. */
function Row({ icon, name, value, empty, open, onOpen, children }: { icon: IconName; name: string; value?: string; empty: string; open: boolean; onOpen: () => void; children: ReactNode }) {
  return <li className={open ? 'open' : ''}>
    <button type="button" aria-expanded={open} onClick={onOpen}><Icon name={icon} /><span>{name}</span><b className={value ? '' : 'none'}>{value || empty}</b><i aria-hidden="true">›</i></button>
    {open && <div className="stack">{children}</div>}
  </li>;
}

export function TaskSheet({ itemKey, onClose }: { itemKey: string; onClose: () => void }) {
  const db = useDb();
  const store = useStore();
  const patch = usePatch();
  const go = useNavigate();
  const ui = useUi();
  const act = useTaskActions();
  const { today } = useNow();
  const { areas } = useSettings();
  const [part, setPart] = useState<string>();
  const item = itemByKey(db, itemKey);
  if (!item) return null;
  const t = item.task;
  const save = (f: Partial<Task>) => patch('task', t.id, f);
  const live = isLive(t);
  const projects = all(db, 'project').filter((p) => p.status === 'open' || p.id === t.projectId), stages = get(db, 'project', t.projectId)?.stages ?? [];
  const goals = all(db, 'goal').filter((g) => g.status === 'open' || g.id === t.goalId);
  const topics = all(db, 'topic').filter((g) => g.status === 'open' || g.id === t.topicId);
  const others = all(db, 'task').filter((x) => x.id !== t.id && (isLive(x) || t.dependsOn?.includes(x.id)));
  const waiting = blockers(db, t);
  const steps = t.steps ?? [];
  const occ = item.occ ? occurrenceOf(db, t.id, item.occ) : undefined, skipped = occ?.status === 'skipped';
  const changed = live && t.rule ? changedTimes(db, t, today) : [];
  const reset = (o: Occurrence) => store.run(() => A.resetOccurrence(o), 'De volta ao normal');
  const duplicate = () => {
    const [copy] = store.run((_, c) => [A.duplicateTask(c, item)], 'Tarefa duplicada. Esta é a cópia');
    if (copy?.kind === 'task') ui.task(nextItem(db, copy, today)?.key ?? copy.id);
  };
  const chosenArea = areas.includes(t.area ?? '') || !t.area ? areas : [...areas, t.area];
  // Mudar o começo ou o ritmo pode tirar a vez que estava aberta: a janela segue na próxima.
  const reshape = (next: Task) => {
    save({ date: next.date, endDate: next.endDate, rule: next.rule });
    const key = next.rule && next.date && item.occ && occursOn(next.rule, next.date, item.occ) ? item.key : nextItem(db, next, today)?.key ?? t.id;
    if (key !== item.key) ui.task(key);
  };
  const row = (id: string) => ({ open: part === id, onOpen: () => setPart(part === id ? undefined : id) });
  const active = live && !item.done;
  const time = t.time && [niceTime(t.time), t.remind === 'off' ? 'sem aviso' : t.remind ? BEFORE.find(([v]) => v === t.remind)?.[1] : ''].filter(Boolean).join(', ');
  const repeat = t.rule && `${describeRule(t.rule)}, ${t.rule.until ? `de ${shortDay(t.date ?? today)} até ${shortDay(t.rule.until)}` : `desde ${shortDay(t.date ?? today)}`}`;
  const links = [projects.find((p) => p.id === t.projectId)?.name, stages.find((x) => x.id === t.stageId)?.title, goals.find((g) => g.id === t.goalId)?.name, topics.find((p) => p.id === t.topicId)?.name, waiting[0] && `depois de "${waiting[0].title}"`].filter(Boolean).join(', ');
  const already = active && <Field label="Já fiz em outro dia">{(id) => <DateInput id={id} max={today} value="" onPick={(on) => { if (on && on <= today) { store.run((d, c) => A.completeTask(d, c, item, on), 'Registrada com a data certa'); onClose(); } }} />}</Field>;
  return (
    <Sheet title={item.done ? 'Tarefa feita' : t.what ? { work: 'Entrega', exam: 'Prova', reading: 'Leitura' }[t.what] : 'Tarefa'} onClose={onClose}>
      <div className="stack">
        <AutoText className="big" aria-label="Título" required value={t.title} onSave={(title) => save({ title })} />
        {waiting.length > 0 && !item.done && <p className="note">Esta tarefa espera por "{waiting[0].title}".</p>}
        <div className="actions">
          {skipped && <Button kind="main" onClick={() => reset(occ)}>Trazer este dia de volta</Button>}
          {(live || item.done) && !skipped && <Button kind="main" onClick={() => { act.toggle(item); if (!item.done) onClose(); }}>{item.done ? 'Reabrir' : 'Concluir'}</Button>}
          {active && !skipped && <Button onClick={() => { onClose(); go(`/foco/${encodeURIComponent(item.key)}`); }}>Começar com foco</Button>}
          {!live && !item.done && <Button kind="main" onClick={() => store.run(() => A.setTaskStatus(t, 'open'), 'Tarefa de volta')}>Trazer de volta</Button>}
          {!skipped && <Button onClick={duplicate}>Duplicar</Button>}
        </div>
        {skipped && <p className="note">Pulada só em {dayName(item.occ!)}. As outras vezes continuam iguais.</p>}
        {item.done && <p className="note">Feita em {doneDay(db, item)?.split('-').reverse().join('/')}.</p>}
        <ul className="edit-rows">
          {active && !item.occ && <Row icon="agenda" name="Quando" empty="Sem data" value={item.day && `${relativeDay(item.day, today)}${!t.rule && t.endDate && t.endDate > item.day ? ` até ${relativeDay(t.endDate, today)}` : ''}`} {...row('when')}>
            <Pick label="Atalhos de data" value={item.day ?? 'none'} options={[[today, 'Hoje'], [addDays(today, 1), 'Amanhã'], ['none', 'Sem data']]} onPick={(d) => act.move(item, !d || d === 'none' ? undefined : d, today)} />
            <div className="two">
              <Field label="Começa em">{(id) => <DateInput id={id} value={item.day ?? ''} onPick={(d) => d && act.move(item, d, today)} />}</Field>
              {!t.rule && t.date && <Field label="Vai até (opcional)">{(id) => <DateInput id={id} min={t.date} value={t.endDate ?? ''} onPick={(d) => save({ endDate: d > t.date! ? d : undefined })} />}</Field>}
            </div>
            {already}
          </Row>}
          {active && item.occ && !skipped && <Row icon="agenda" name="Esta vez" empty="" value={[relativeDay(item.day!, today), item.time && item.time !== t.time && niceTime(item.time), item.day !== item.occ && `era ${dayName(item.occ)}`].filter(Boolean).join(', ')} {...row('once')}>
            <p className="fine">O que mudar aqui vale só desta vez.</p>
            <div className="two">
              <Field label="Passar para">{(id) => <DateInput id={id} value={item.day ?? ''} onPick={(d) => d && act.move(item, d, today)} />}</Field>
              <Field label="Horário neste dia">{(id) => <input id={id} type="time" value={item.time ?? ''} onChange={(e) => act.retime(item, e.target.value || undefined)} />}</Field>
            </div>
            <div className="actions"><Button onClick={() => { act.move(item, undefined, today); onClose(); }}>{item.day === today ? 'Pular hoje' : 'Pular este dia'}</Button>{item.day === today && <Button onClick={() => act.move(item, addDays(today, 1), today)}>Passar para amanhã</Button>}</div>
            {already}
          </Row>}
          <Row icon="repete" name="Repetir" empty="Não repete" value={repeat} {...row('repeat')}>
            <RuleEditor rule={t.rule} start={t.date ?? today} onStart={(d) => reshape(A.startOn(t, d))} onChange={(rule) => reshape({ ...t, rule, endDate: undefined, date: rule ? t.date ?? today : item.day ?? t.date })} />
            {changed.length > 0 && <Field label="Dias fora do padrão">{() => <ul className="rows">{changed.map((o) => <li key={o.id} className="row"><div className="row-main"><b>{dayName(o.date)}</b><small>{o.status === 'skipped' ? 'pulada' : [o.movedTo && o.movedTo !== o.date && `vai ser ${relativeDay(o.movedTo, today)}`, o.time && `às ${niceTime(o.time)}`].filter(Boolean).join(', ')}</small></div><Button kind="text" className="mini" aria-label={`Voltar ${dayName(o.date)} ao normal`} onClick={() => reset(o)}>voltar ao normal</Button></li>)}</ul>}</Field>}
          </Row>
          <Row icon="relogio" name="Horário" empty="Sem horário" value={time} {...row('time')}>
            <div className="two">
              <Field label={t.rule ? 'Horário de todas as vezes' : 'Horário'}>{(id) => <input id={id} type="time" value={t.time ?? ''} onChange={(e) => save({ time: e.target.value || undefined, ...(e.target.value && !t.date ? { date: today } : {}) })} />}</Field>
              {(t.time || item.time) && <RemindField value={t.remind} standard={0} onPick={(remind) => save({ remind })} />}
            </div>
          </Row>
          <Row icon="meta" name="Prazo" empty="Sem prazo" value={t.deadline && relativeDay(t.deadline, today)} {...row('deadline')}>
            <Field label="Até quando precisa ficar pronto">{(id) => <DateInput id={id} value={t.deadline ?? ''} onPick={(d) => save({ deadline: d || undefined })} />}</Field>
          </Row>
          <Row icon="timer" name="Duração" empty="Não sei ainda" value={t.minutes ? MINUTES.find(([m]) => m === t.minutes)?.[1] ?? `${t.minutes} min` : undefined} {...row('minutes')}>
            <Pick label="Duração" clearable value={t.minutes} options={[...(t.minutes && !MINUTES.some(([m]) => m === t.minutes) ? [[t.minutes, `${t.minutes} min`] as [number, string]] : []), ...MINUTES]} onPick={(minutes) => save({ minutes })} />
            {active && (t.area === 'Casa' || !!t.times?.length) && <TimesBox of={t} itemKey={item.key} name={t.title} />}
          </Row>
          <Row icon="areas" name="Área" empty="Sem área" value={t.area && (t.area === 'Casa' ? `${t.area}, ${ROOMS.find(([r]) => r === roomOf(t))![1]}` : t.area)} {...row('area')}>
            <Pick label="Área" clearable value={t.area} options={chosenArea.map((a) => [a, a] as const)} onPick={(area) => save({ area })} />
            {t.area === 'Casa' && <Field label="Cômodo">{() => <Pick label="Cômodo" value={roomOf(t)} options={ROOMS} onPick={(room) => room && save({ room })} />}</Field>}
          </Row>
          <Row icon="favorito" name="Prioridade" empty="Sem prioridade" value={t.priority && PRIORITY[t.priority]} {...row('priority')}>
            <Pick label="Prioridade" clearable value={t.priority} options={[[1, 'Alta'], [2, 'Média'], [3, 'Baixa']]} onPick={(priority) => save({ priority })} />
          </Row>
          <Row icon="energia" name="Energia" empty="Tanto faz" value={t.energy && LEVEL[t.energy]} {...row('energy')}>
            <Pick label="Energia" clearable value={t.energy} options={[[1, 'Baixa'], [2, 'Média'], [3, 'Alta']]} onPick={(energy) => save({ energy })} />
          </Row>
          <Row icon="seta" name="Primeiro passo" empty="O menor começo possível" value={t.firstStep} {...row('first')}>
            <AutoText aria-label="Primeiro passo" placeholder="O menor começo possível" value={t.firstStep ?? ''} onSave={(v) => save({ firstStep: v.trim() || undefined })} />
          </Row>
          {projects.length + goals.length + topics.length + others.length > 0 && <Row icon="link" name="Ligada a" empty="Nada" value={links} {...row('links')}>
            {projects.length > 0 && <Field label="Projeto">{(id) => <select id={id} value={t.projectId ?? ''} onChange={(e) => save({ projectId: e.target.value || undefined, stageId: undefined })}><option value="">Nenhum</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}</Field>}
            {stages.length > 0 && <Field label="Etapa do projeto">{(id) => <select id={id} value={stages.some((s) => s.id === t.stageId) ? t.stageId : ''} onChange={(e) => save({ stageId: e.target.value || undefined })}><option value="">Sem etapa</option>{stages.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>}</Field>}
            {goals.length > 0 && <Field label="Meta">{(id) => <select id={id} value={t.goalId ?? ''} onChange={(e) => save({ goalId: e.target.value || undefined })}><option value="">Nenhuma</option>{goals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}</Field>}
            {topics.length > 0 && <Field label="Estudo ou trabalho">{(id) => <select id={id} value={t.topicId ?? ''} onChange={(e) => save({ topicId: e.target.value || undefined })}><option value="">Nenhum</option>{topics.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}</Field>}
            {others.length > 0 && <Field label="Só depois de">{(id) => <select id={id} value={t.dependsOn?.[0] ?? ''} onChange={(e) => save({ dependsOn: e.target.value ? [e.target.value] : undefined })}><option value="">Nada</option>{others.filter((o) => !get(db, 'task', o.id)?.dependsOn?.includes(t.id)).map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}</select>}</Field>}
          </Row>}
        </ul>
        <Field label="Etapas">{() => <StepsEditor label="Etapa" steps={steps} onToggle={(sid) => save({ steps: steps.map((s) => (s.id === sid ? { ...s, done: !s.done } : s)) })} onChange={(s) => save({ steps: s })} />}</Field>
        {!steps.length && live && <div className="inline-note">Parece grande? <Button kind="text" onClick={() => store.run((_, c) => [{ ...t, steps: SUGGESTED.map((s) => A.step(c, s)) }], 'Etapas sugeridas, mude como quiser')}>Dividir em etapas</Button></div>}
        {active && <PackField task={t} save={save} />}
        <Field label="Descrição">{(id) => <AutoText id={id} multiline value={t.description ?? ''} onSave={(v) => save({ description: v || undefined })} />}</Field>
        <div className="actions quiet">
          {live && <Button kind="text" onClick={() => { store.run(() => A.setTaskStatus(t, 'archived'), 'Tarefa arquivada'); onClose(); }}>Arquivar</Button>}
          {live && <Button kind="text" onClick={() => { store.run(() => A.setTaskStatus(t, 'cancelled'), 'Tarefa cancelada'); onClose(); }}>Cancelar tarefa</Button>}
          <Button kind="text" onClick={() => { store.run((_, c) => A.remove(c, t), 'Tarefa apagada'); onClose(); }}>Apagar</Button>
        </div>
      </div>
    </Sheet>
  );
}
