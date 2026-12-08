import { useEffect, useState } from 'react';
import { Archive, ArchiveRestore, CalendarClock, CalendarOff, ChevronDown, Palmtree, Undo2, Plus, Repeat, Timer, Trash2, X, Bell, ListTree, Paperclip, AlignLeft } from 'lucide-react';
import type { Task } from '@/types';
import { useApp } from '@/state/store';
import { useUI } from '@/state/ui';
import { addPause, cancelInstance, deleteTask, patchTask, removePause, restoreOccurrence, toggleInstance } from '@/state/actions';
import { ACADEMIC_LABEL, CATEGORY_META, subtaskProgress } from '@/state/selectors';
import { Button, CheckCircle, Field, IconButton, Input, Modal, ProgressBar, Select, Tag, Textarea, confirmAction } from '@/components/ui';
import { RecurrenceEditor, ReminderEditor } from './Editors';
import { FocusTimer } from './Timer';
import { Attachments } from '@/components/files/Attachments';
import { describeRecurrence } from '@/domain/recurrence';
import { fmtDate, fmtLongDate, today } from '@/domain/dates';
import { uid } from '@/lib/id';
import { cn } from '@/lib/cn';
import { useIsWide } from '@/lib/hooks';
import { useLocation } from 'react-router-dom';

function Section({ icon: Icon, title, summary, children, defaultOpen }: { icon: typeof Bell; title: string; summary?: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <div className="border-t border-line">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-3 py-3 text-left">
        <Icon className="size-4 text-accent-600" aria-hidden />
        <span className="flex-1 text-sm font-medium text-ink">{title}</span>
        {summary && !open && <span className="max-w-[50%] truncate text-xs text-muted">{summary}</span>}
        <ChevronDown className={cn('size-4 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && <div className="pb-4">{children}</div>}
    </div>
  );
}

export function TaskDetailBody({ taskId, occurrence, onClose }: { taskId: string; occurrence?: string; onClose: () => void }) {
  const { data, update } = useApp();
  const { openReschedule } = useUI();
  const task = data.tasks.find((t) => t.id === taskId);
  const [title, setTitle] = useState(task?.title ?? '');
  const [newSub, setNewSub] = useState('');
  const [timer, setTimer] = useState(false);
  useEffect(() => setTitle(task?.title ?? ''), [task?.id, task?.title]);
  if (!task) return <p className="p-4 text-sm text-muted">Essa tarefa não existe mais.</p>;

  const patch = (p: Partial<Task>) => update((d) => patchTask(d, task.id, p));
  const occState = occurrence ? task.occurrences?.[occurrence] : undefined;
  const done = occurrence && task.recurrence ? occState?.status === 'concluida' : task.status === 'concluida';
  const sp = subtaskProgress(task);
  const subjects = data.subjects;
  const lists = data.lists.filter((l) => l.area === task.category || task.category === 'outra');
  const ev = task.eventId ? data.events.find((e) => e.id === task.eventId) : undefined;
  const instDate = occState?.movedTo ?? occurrence ?? task.date;

  return (
    <div className="flex flex-col">
      <div className="flex items-start gap-3">
        <div className="pt-2.5">
          <CheckCircle checked={!!done} onChange={() => update((d) => toggleInstance(d, task.id, task.recurrence ? occurrence ?? task.date : undefined), { undo: done ? 'Tarefa reaberta' : 'Tarefa concluída' })} label="Concluir" />
        </div>
        <Textarea
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => title.trim() && title !== task.title && patch({ title: title.trim() })}
          rows={1}
          aria-label="Título da tarefa"
          className="min-h-0 resize-none border-transparent bg-transparent px-1 text-lg font-semibold focus:border-line-strong"
        />
      </div>
      <div className="mt-1 mb-3 flex flex-wrap gap-1.5 pl-10">
        {instDate && <Tag tone="accent">{fmtLongDate(instDate)}</Tag>}
        {task.recurrence && <Tag icon={Repeat}>{describeRecurrence(task.recurrence)}</Tag>}
        {ev && <Tag tone="info">{ev.name}</Tag>}
        {task.demo && <Tag tone="info">exemplo fictício</Tag>}
      </div>

      <div className="grid grid-cols-2 gap-3 pb-4">
        <Field label="Data">
          <Input type="date" value={task.date ?? ''} onChange={(e) => patch({ date: e.target.value || undefined })} />
        </Field>
        <Field label="Horário">
          <Input type="time" value={task.time ?? ''} onChange={(e) => patch({ time: e.target.value || undefined })} />
        </Field>
        <Field label="Categoria">
          <Select value={task.category} onChange={(e) => patch({ category: e.target.value as Task['category'], listId: undefined })}>
            {Object.entries(CATEGORY_META).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Tipo">
          <Select value={task.kind} onChange={(e) => patch({ kind: e.target.value as Task['kind'] })}>
            <option value="tarefa">Tarefa</option>
            <option value="lembrete">Lembrete</option>
            <option value="compromisso">Compromisso</option>
          </Select>
        </Field>
        {task.category === 'faculdade' && (
          <>
            <Field label="Matéria">
              <Select value={task.subjectId ?? ''} onChange={(e) => patch({ subjectId: e.target.value || undefined })}>
                <option value="">Nenhuma</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Tipo acadêmico">
              <Select value={task.academicType ?? ''} onChange={(e) => patch({ academicType: (e.target.value || undefined) as Task['academicType'] })}>
                <option value="">—</option>
                {Object.entries(ACADEMIC_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
            </Field>
          </>
        )}
        <Field label="Prioridade">
          <Select value={task.priority ?? ''} onChange={(e) => patch({ priority: (e.target.value || undefined) as Task['priority'] })}>
            <option value="">Sem prioridade</option>
            <option value="baixa">Baixa</option>
            <option value="media">Média</option>
            <option value="alta">Alta</option>
          </Select>
        </Field>
        <Field label="Lista ou projeto">
          <Select value={task.listId ?? ''} onChange={(e) => patch({ listId: e.target.value || undefined })}>
            <option value="">Nenhum</option>
            {lists.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </Select>
        </Field>
      </div>

      <Section icon={AlignLeft} title="Descrição e notas" summary={task.description ? 'Com descrição' : undefined} defaultOpen={!!task.description}>
        <Textarea defaultValue={task.description ?? ''} onBlur={(e) => e.target.value !== (task.description ?? '') && patch({ description: e.target.value || undefined })} placeholder="Detalhes, etapas, observações…" />
      </Section>

      <Section icon={ListTree} title="Subtarefas" summary={sp.total ? `${sp.done}/${sp.total}` : undefined} defaultOpen={sp.total > 0}>
        {sp.total > 0 && <ProgressBar value={sp.ratio} className="mb-3" label="Progresso das subtarefas" />}
        <div className="flex flex-col">
          {task.subtasks.map((s) => (
            <div key={s.id} className="group flex items-center gap-3 py-1.5">
              <CheckCircle size="sm" checked={s.done} onChange={() => patch({ subtasks: task.subtasks.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })} label={`Concluir ${s.title}`} />
              <span className={cn('flex-1 text-sm', s.done ? 'text-muted line-through' : 'text-ink')}>{s.title}</span>
              <IconButton size="sm" icon={X} label="Remover subtarefa" onClick={() => patch({ subtasks: task.subtasks.filter((x) => x.id !== s.id) })} />
            </div>
          ))}
        </div>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newSub.trim()) return;
            patch({ subtasks: [...task.subtasks, { id: uid(), title: newSub.trim(), done: false }] });
            setNewSub('');
          }}
        >
          <Input value={newSub} onChange={(e) => setNewSub(e.target.value)} placeholder="Nova etapa" aria-label="Nova subtarefa" />
          <Button type="submit" icon={Plus} aria-label="Adicionar subtarefa" />
        </form>
      </Section>

      <Section icon={Repeat} title="Repetição" summary={task.recurrence ? describeRecurrence(task.recurrence) : 'Não se repete'} defaultOpen={false}>
        {!task.date && <p className="mb-2 text-xs text-muted">Defina uma data para a primeira ocorrência.</p>}
        <RecurrenceEditor value={task.recurrence} onChange={(r) => patch({ recurrence: r, date: task.date ?? (r ? new Date().toISOString().slice(0, 10) : undefined) })} />
        {task.recurrence && <p className="mt-2 text-xs text-muted">Cada data vira uma ocorrência própria. Concluir uma não encerra a rotina.</p>}
      </Section>

      {task.recurrence && task.date && <PausesSection task={task} />}

      <Section icon={Bell} title="Lembretes" summary={task.reminder ? `${task.reminder.offsets.length} aviso(s)` : 'Nenhum'}>
        {!task.time && <p className="mb-2 text-xs text-muted">Sem horário definido, o aviso usa 09:00 como referência.</p>}
        <ReminderEditor value={task.reminder} onChange={(r) => patch({ reminder: r })} />
      </Section>

      <Section icon={Timer} title="Tempo estimado e temporizador" summary={task.estimateMin ? `${task.estimateMin} min` : undefined}>
        <div className="flex flex-col gap-3">
          <label className="flex items-center gap-2 text-sm text-muted">
            Tempo estimado
            <Input type="number" min={0} step={5} value={task.estimateMin ?? ''} onChange={(e) => patch({ estimateMin: Number(e.target.value) || undefined })} className="w-24" aria-label="Minutos estimados" />
            minutos
          </label>
          {timer ? <FocusTimer minutes={Math.min(90, task.estimateMin ?? 25)} label={task.title} /> : <Button size="sm" variant="soft" icon={Timer} onClick={() => setTimer(true)}>Abrir temporizador</Button>}
        </div>
      </Section>

      <Section icon={Paperclip} title="Anexos" summary={task.attachmentIds.length ? `${task.attachmentIds.length}` : undefined}>
        <Attachments ids={task.attachmentIds} owner={{ kind: 'task', id: task.id }} onChange={(ids) => patch({ attachmentIds: ids })} />
      </Section>

      <div className="mt-2 flex flex-wrap gap-2 border-t border-line pt-4">
        {instDate && !done && (
          <Button size="sm" icon={CalendarClock} onClick={() => openReschedule({ task, date: instDate, occurrence: task.recurrence ? occurrence ?? task.date : undefined, done: false, cancelled: false, key: task.id })}>
            Reorganizar
          </Button>
        )}
        {task.recurrence && instDate && !done && occState?.status !== 'cancelada' && (
          <Button size="sm" icon={CalendarOff} onClick={() => { const occ = occurrence ?? task.date!; onClose(); update((d) => cancelInstance(d, task.id, occ), { undo: `Pulou ${fmtDate(occ)}` }); }}>
            Pular este dia
          </Button>
        )}
        <Button size="sm" icon={task.archived ? ArchiveRestore : Archive} onClick={() => update((d) => patchTask(d, task.id, { archived: !task.archived }), { undo: task.archived ? 'Tarefa restaurada' : 'Tarefa arquivada' })}>
          {task.archived ? 'Desarquivar' : 'Arquivar'}
        </Button>
        <Button
          size="sm"
          variant="danger"
          icon={Trash2}
          onClick={async () => {
            const ok = await confirmAction({ title: 'Excluir esta tarefa?', text: task.recurrence ? 'A rotina inteira e o histórico das ocorrências serão excluídos. Você pode desfazer logo em seguida.' : 'Você pode desfazer logo em seguida.', confirmLabel: 'Excluir', danger: true });
            if (!ok) return;
            onClose();
            update((d) => deleteTask(d, task.id), { undo: 'Tarefa excluída' });
          }}
        >
          Excluir
        </Button>
      </div>
      <p className="mt-3 text-xs text-faint">Criada em {fmtDate(task.createdAt.slice(0, 10))}. As alterações são salvas automaticamente.</p>
    </div>
  );
}

/** Abre os detalhes da tarefa em uma janela (ou painel lateral na página de tarefas em telas largas). */
/** Feriados e férias: pular um período inteiro da rotina, e desfazer dias pulados. */
function PausesSection({ task }: { task: Task }) {
  const { update } = useApp();
  const ref = today();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [label, setLabel] = useState('');
  const pauses = (task.pauses ?? []).filter((p) => p.to >= ref);
  const skipped = Object.entries(task.occurrences ?? {}).filter(([d, st]) => st.status === 'cancelada' && d >= ref).map(([d]) => d).sort();
  const n = pauses.length + skipped.length;
  return (
    <Section icon={Palmtree} title="Feriados e férias" summary={n ? `${n} pausa${n > 1 ? 's' : ''}` : 'Nenhuma'}>
      <p className="mb-3 text-xs text-muted">Nesses dias a rotina não aparece, não avisa e não conta como atrasada. O resto continua igual.</p>
      {(pauses.length > 0 || skipped.length > 0) && (
        <ul className="mb-3 flex flex-col gap-1.5">
          {pauses.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-xl bg-sunken px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 text-ink">{p.label ? <b className="font-medium">{p.label}: </b> : null}{p.from === p.to ? fmtDate(p.from) : `${fmtDate(p.from)} a ${fmtDate(p.to)}`}</span>
              <IconButton size="sm" icon={X} label="Tirar pausa" onClick={() => update((d) => removePause(d, task.id, p.id), { undo: 'Pausa removida' })} />
            </li>
          ))}
          {skipped.map((d) => (
            <li key={d} className="flex items-center gap-2 rounded-xl bg-sunken px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 text-ink">Dia pulado: {fmtDate(d)}</span>
              <Button size="sm" variant="ghost" icon={Undo2} onClick={() => update((x) => restoreOccurrence(x, task.id, d), { undo: 'Dia de volta' })}>Voltar</Button>
            </li>
          ))}
        </ul>
      )}
      <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (!from) return; update((d) => addPause(d, task.id, from, to || from, label), { undo: 'Pausa adicionada' }); setFrom(''); setTo(''); setLabel(''); }}>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-xs text-muted">De<Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="flex flex-col gap-1 text-xs text-muted">Até<Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Nome (opcional): Férias, Feriado…" aria-label="Nome da pausa" />
        <div><Button type="submit" size="sm" variant="soft" icon={Plus} disabled={!from}>Adicionar pausa</Button></div>
      </form>
    </Section>
  );
}

export function TaskDetailHost() {
  const { taskOpen, closeTask } = useUI();
  const wide = useIsWide();
  const { pathname } = useLocation();
  if (!taskOpen) return null;
  if (wide && pathname.startsWith('/tarefas')) return null; // a própria página mostra o painel
  return (
    <Modal open onClose={closeTask} title="Detalhes" size="lg">
      <TaskDetailBody taskId={taskOpen.id} occurrence={taskOpen.occurrence} onClose={closeTask} />
    </Modal>
  );
}
