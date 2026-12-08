import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GraduationCap, Plus, User } from 'lucide-react';
import type { Subject } from '@/types';
import { useApp } from '@/state/store';
import { useUI } from '@/state/ui';
import { BandCard, Button, Card, CardHeader, Empty, Field, Input, Modal, PageHeader, Tag, Textarea } from '@/components/ui';
import { expandTasks } from '@/domain/recurrence';
import { addDays, relativeDayLabel, timeUntil, today } from '@/domain/dates';
import { ACADEMIC_LABEL, sortInstances } from '@/state/selectors';
import { uid } from '@/lib/id';
import { cn } from '@/lib/cn';

export const SUBJECT_COLORS = ['#D98EAE', '#8FA8D9', '#9CC5A1', '#E3B36F', '#B49BD9', '#E48C8C', '#6FBFC2', '#B96F91'];

export function SubjectForm({ initial, onSave, onClose }: { initial?: Subject; onSave: (s: Subject) => void; onClose: () => void }) {
  const [s, setS] = useState<Subject>(initial ?? { id: uid(), name: '', color: SUBJECT_COLORS[0] });
  return (
    <Modal open onClose={onClose} title={initial ? 'Editar matéria' : 'Nova matéria'} footer={<Button variant="primary" disabled={!s.name.trim()} onClick={() => { onSave({ ...s, name: s.name.trim() }); onClose(); }}>Salvar</Button>}>
      <div className="flex flex-col gap-4">
        <Field label="Nome"><Input value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} placeholder="Ex.: Psicologia do Desenvolvimento" /></Field>
        <Field label="Professor ou professora" optional><Input value={s.professor ?? ''} onChange={(e) => setS({ ...s, professor: e.target.value || undefined })} /></Field>
        <Field group label="Cor">
          <div className="flex flex-wrap gap-2">
            {SUBJECT_COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setS({ ...s, color: c })} className={cn('size-10 rounded-full border-4', s.color === c ? 'border-ink/30' : 'border-transparent')} style={{ background: c }} aria-label={`Cor ${c}`} aria-pressed={s.color === c} />
            ))}
          </div>
        </Field>
        <Field label="Descrição" optional><Textarea value={s.description ?? ''} onChange={(e) => setS({ ...s, description: e.target.value || undefined })} /></Field>
      </div>
    </Modal>
  );
}

export default function SchoolPage() {
  const { data, update } = useApp();
  const { openTask } = useUI();
  const navigate = useNavigate();
  const [form, setForm] = useState(false);
  const ref = today();
  const upcoming = useMemo(() => sortInstances(expandTasks(data.tasks.filter((t) => t.category === 'faculdade'), ref, addDays(ref, 30)).filter((i) => !i.done && !i.cancelled)), [data.tasks, ref]);

  return (
    <div className="anim-in">
      <PageHeader title="Faculdade" icon={GraduationCap} subtitle="Matérias, provas, entregas e materiais." actions={<Button variant="primary" icon={Plus} onClick={() => setForm(true)}>Nova matéria</Button>} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section aria-label="Matérias">
          {data.subjects.length === 0 ? (
            <Card><Empty icon={GraduationCap} title="Nenhuma matéria ainda" text="Cadastre suas matérias para organizar tarefas, anotações e arquivos." action={<Button variant="soft" icon={Plus} onClick={() => setForm(true)}>Nova matéria</Button>} /></Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {data.subjects.map((s) => {
                const tasks = data.tasks.filter((t) => t.subjectId === s.id && t.status === 'pendente' && !t.archived);
                const next = sortInstances(expandTasks(tasks, ref, addDays(ref, 60)).filter((i) => !i.done))[0];
                const files = data.files.filter((f) => f.owner.kind === 'subject' && f.owner.id === s.id).length;
                const notes = data.notes.filter((n) => n.subjectId === s.id).length;
                return (
                  <button key={s.id} type="button" onClick={() => navigate(`/faculdade/${s.id}`)} className="group overflow-hidden rounded-card border border-line bg-surface text-left shadow-softsm transition-shadow hover:shadow-soft">
                    <div className="h-2" style={{ background: s.color }} />
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-lg font-semibold text-ink">{s.name}</h2>
                        {s.demo && <Tag tone="info">exemplo</Tag>}
                      </div>
                      {s.professor && <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><User className="size-3.5" />{s.professor}</p>}
                      <div className="mt-4 rounded-xl bg-sunken px-3 py-2.5 text-sm">
                        {next ? (
                          <>
                            <span className="text-xs text-muted">Próximo:</span>{' '}
                            <span className="font-medium text-ink">{next.task.title}</span>
                            <span className="block text-xs text-muted">{relativeDayLabel(next.date!)}{next.task.time ? ` às ${next.task.time}` : ''}</span>
                          </>
                        ) : (
                          <span className="text-muted">Nada pendente com data.</span>
                        )}
                      </div>
                      <div className="mt-3 flex gap-3 text-xs text-muted">
                        <span>{tasks.length} pendentes</span>
                        <span>{notes} anotações</span>
                        <span>{files} arquivos</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
        <Card>
          <CardHeader title="Próximas entregas e provas" subtitle="Próximos 30 dias" />
          <div className="flex flex-col gap-3 px-4 pb-4">
            {upcoming.length === 0 && <p className="text-sm text-muted">Nada nos próximos 30 dias.</p>}
            {upcoming.slice(0, 6).map((i) => {
              const s = data.subjects.find((x) => x.id === i.task.subjectId);
              return (
                <BandCard key={i.key} band={s?.name ?? 'Faculdade'} bandRight={timeUntil(`${i.date}T${i.task.time ?? '23:59'}`)} color={s?.color} onClick={() => openTask(i.task.id, i.occurrence)}>
                  <div className="font-medium text-ink">{i.task.title}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                    {i.task.academicType && <Tag tone="accent">{ACADEMIC_LABEL[i.task.academicType]}</Tag>}
                    {relativeDayLabel(i.date!)}{i.task.time ? ` às ${i.task.time}` : ''}
                  </div>
                </BandCard>
              );
            })}
          </div>
        </Card>
      </div>
      {form && <SubjectForm onClose={() => setForm(false)} onSave={(s) => update((d) => { d.subjects.push(s); }, { toast: 'Matéria criada' })} />}
    </div>
  );
}
