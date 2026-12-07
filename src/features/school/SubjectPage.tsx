import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, FileText, FolderOpen, LayoutDashboard, ListChecks, Pencil, Plus, Trash2, Info } from 'lucide-react';
import type { AcademicType, FileMeta, ISODate } from '@/types';
import { useApp } from '@/state/store';
import { useUI } from '@/state/ui';
import { Button, Card, CardHeader, Empty, PageHeader, Tabs, Tag, Textarea, confirmAction, Segmented } from '@/components/ui';
import { TaskList } from '@/components/tasks/TaskRow';
import { NotesBoard } from '@/components/notes/NotesBoard';
import { FileRow, UploadButton } from '@/components/files/Attachments';
import { CalendarView, buildCalendarItems, type CalItem } from '@/components/calendar/Calendar';
import { ACADEMIC_LABEL, sortInstances } from '@/state/selectors';
import { expandTasks } from '@/domain/recurrence';
import { addDays, fmtDate, today } from '@/domain/dates';
import { fileKind } from '@/services/files';
import { fileRepo } from '@/services';
import { SubjectForm } from './SchoolPage';
import { cn } from '@/lib/cn';
import type { Note } from '@/types';

type Tab = 'geral' | 'tarefas' | 'anotacoes' | 'arquivos' | 'calendario';

export default function SubjectPage() {
  const { id } = useParams();
  const { data, update, settings } = useApp();
  const { openQuickAdd, openTask } = useUI();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('geral');
  const [edit, setEdit] = useState(false);
  const [typeFilter, setTypeFilter] = useState<AcademicType | 'todas'>('todas');
  const [fileFilter, setFileFilter] = useState<'todos' | 'pdf' | 'imagem' | 'documento' | 'apresentacao'>('todos');
  const subject = data.subjects.find((s) => s.id === id);
  const ref = today();
  const tasks = useMemo(() => data.tasks.filter((t) => t.subjectId === id), [data.tasks, id]);
  const notesFilter = useCallback((n: Note) => n.subjectId === id, [id]);
  const getItems = useCallback((from: ISODate, to: ISODate) => buildCalendarItems(data, from, to, { sources: ['tarefas'], subjectId: id }), [data, id]);
  if (!subject) return <Empty title="Matéria não encontrada" action={<Link to="/faculdade" className="text-accent-ink underline">Voltar</Link>} />;

  const upcoming = sortInstances(expandTasks(tasks, ref, addDays(ref, 60)).filter((i) => !i.done && !i.cancelled));
  const pendingNoDate = tasks.filter((t) => !t.date && t.status === 'pendente').map((t) => ({ task: t, date: undefined, done: false, cancelled: false, key: t.id }));
  const allTasks = sortInstances([
    ...tasks.filter((t) => !t.recurrence && !t.archived).map((t) => ({ task: t, date: t.date, done: t.status === 'concluida', cancelled: t.status === 'cancelada', key: t.id })),
    ...expandTasks(tasks.filter((t) => t.recurrence), ref, addDays(ref, 30)),
  ]).filter((i) => typeFilter === 'todas' || i.task.academicType === typeFilter);
  const files = data.files.filter((f) => f.owner.kind === 'subject' && f.owner.id === subject.id).filter((f) => fileFilter === 'todos' || fileKind(f) === fileFilter);
  const lastNotes = data.notes.filter((n) => n.subjectId === subject.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3);

  const addFiles = (metas: FileMeta[]) => update((d) => { d.files.push(...metas); }, { toast: metas.length === 1 ? 'Arquivo guardado neste dispositivo' : `${metas.length} arquivos guardados neste dispositivo` });

  return (
    <div className="anim-in">
      <Link to="/faculdade" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" />Faculdade</Link>
      <div className="mb-4 h-1.5 w-16 rounded-full" style={{ background: subject.color }} />
      <PageHeader
        title={subject.name}
        subtitle={[subject.professor, subject.description].filter(Boolean).join(' · ') || undefined}
        actions={
          <>
            <Button icon={Pencil} onClick={() => setEdit(true)}>Editar</Button>
            <Button variant="primary" icon={Plus} onClick={() => openQuickAdd({ kind: 'tarefa', category: 'faculdade', subjectId: subject.id })}>Tarefa</Button>
          </>
        }
      />
      <Tabs value={tab} onChange={setTab} options={[{ value: 'geral', label: 'Visão geral', icon: LayoutDashboard }, { value: 'tarefas', label: 'Tarefas', icon: ListChecks }, { value: 'anotacoes', label: 'Anotações', icon: FileText }, { value: 'arquivos', label: 'Arquivos', icon: FolderOpen }, { value: 'calendario', label: 'Calendário', icon: CalendarDays }]} />
      <div className="mt-5">
        {tab === 'geral' && (
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Próximas tarefas" />
              <div className="px-2 pb-3"><TaskList items={upcoming.slice(0, 6)} emptyText="Nada pendente com data." compact /></div>
            </Card>
            <div className="flex flex-col gap-5">
              <Card>
                <CardHeader title="Informações importantes" icon={Info} />
                <div className="px-5 pb-5">
                  <Textarea defaultValue={subject.info ?? ''} onBlur={(e) => e.target.value !== (subject.info ?? '') && update((d) => { const s = d.subjects.find((x) => x.id === subject.id); if (s) s.info = e.target.value; }, { toast: 'Informações salvas' })} placeholder="Critérios de avaliação, contatos, regras da disciplina…" />
                </div>
              </Card>
              <Card>
                <CardHeader title="Últimas anotações" action={<Button size="sm" variant="ghost" onClick={() => setTab('anotacoes')}>Ver todas</Button>} />
                <div className="flex flex-col gap-2 px-4 pb-4">
                  {lastNotes.length === 0 && <p className="text-sm text-muted">Nenhuma anotação ainda.</p>}
                  {lastNotes.map((n) => (
                    <button key={n.id} type="button" onClick={() => { setTab('anotacoes'); navigate(`?n=${n.id}`, { replace: true }); }} className="rounded-xl border border-line px-3 py-2.5 text-left hover:bg-sunken">
                      <div className="text-sm font-medium text-ink">{n.title}</div>
                      <div className="text-xs text-muted">{fmtDate(n.updatedAt.slice(0, 10))}</div>
                    </button>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        )}
        {tab === 'tarefas' && (
          <div className="flex flex-col gap-3">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {(['todas', 'trabalho', 'atividade', 'prova', 'leitura', 'entrega', 'prazo', 'apresentacao'] as const).map((t) => (
                <button key={t} type="button" aria-pressed={typeFilter === t} onClick={() => setTypeFilter(t)} className={cn('h-8 shrink-0 rounded-full border px-3 text-xs font-medium', typeFilter === t ? 'border-transparent bg-accent-50 text-accent-ink' : 'border-line text-muted')}>
                  {t === 'todas' ? 'Todas' : ACADEMIC_LABEL[t]}
                </button>
              ))}
            </div>
            <Card className="px-2 py-2"><TaskList items={allTasks} emptyText="Nenhuma tarefa nessa categoria." /></Card>
            {pendingNoDate.length > 0 && typeFilter === 'todas' && <p className="text-xs text-muted">Tarefas sem data também aparecem em Tarefas → Sem data.</p>}
            <p className="text-xs text-muted">As tarefas desta matéria também aparecem em Tarefas e no Meu dia.</p>
          </div>
        )}
        {tab === 'anotacoes' && <NotesBoard filter={notesFilter} defaults={{ subjectId: subject.id, inbox: false }} tabs={false} />}
        {tab === 'arquivos' && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Segmented size="sm" value={fileFilter} onChange={setFileFilter} options={[{ value: 'todos', label: 'Todos' }, { value: 'pdf', label: 'PDFs' }, { value: 'documento', label: 'Documentos' }, { value: 'imagem', label: 'Imagens' }, { value: 'apresentacao', label: 'Apresentações' }]} />
              <UploadButton owner={{ kind: 'subject', id: subject.id }} onAdded={addFiles} variant="primary" size="md" label="Enviar arquivos" />
            </div>
            {files.length === 0 ? (
              <Card><Empty icon={FolderOpen} title="Nenhum arquivo" text="Envie PDFs, documentos, imagens e apresentações dos professores. Limite de 20 MB por arquivo." /></Card>
            ) : (
              <div className="grid gap-2 md:grid-cols-2">
                {files.map((f) => (
                  <FileRow key={f.id} meta={f}
                    onRename={(name) => update((d) => { const x = d.files.find((y) => y.id === f.id); if (x) x.name = name; })}
                    onDelete={async () => {
                      if (!(await confirmAction({ title: 'Excluir arquivo?', text: `“${f.name}” será removido deste dispositivo.`, confirmLabel: 'Excluir', danger: true }))) return;
                      update((d) => { d.files = d.files.filter((x) => x.id !== f.id); });
                      fileRepo.remove(f.id).catch(() => undefined);
                    }}
                  />
                ))}
              </div>
            )}
            <p className="text-xs text-faint">Os arquivos ficam guardados apenas neste navegador e não são sincronizados entre dispositivos até existir um servidor.</p>
          </div>
        )}
        {tab === 'calendario' && <CalendarView getItems={getItems} onItem={(i: CalItem) => i.taskId && openTask(i.taskId, i.occurrence)} initialMode="mes" weekStartsOn={settings.weekStartsOn} onDayAdd={(d) => openQuickAdd({ kind: 'tarefa', date: d, category: 'faculdade', subjectId: subject.id })} />}
      </div>
      <div className="mt-10 flex justify-end">
        <Button size="sm" variant="ghost" icon={Trash2} className="text-danger" onClick={async () => {
          if (!(await confirmAction({ title: `Excluir a matéria “${subject.name}”?`, text: 'As tarefas e anotações continuam existindo, apenas sem matéria vinculada.', confirmLabel: 'Excluir matéria', danger: true }))) return;
          navigate('/faculdade');
          update((d) => {
            d.subjects = d.subjects.filter((s) => s.id !== subject.id);
            for (const t of d.tasks) if (t.subjectId === subject.id) t.subjectId = undefined;
            for (const n of d.notes) if (n.subjectId === subject.id) n.subjectId = undefined;
          }, { undo: 'Matéria excluída' });
        }}>Excluir matéria</Button>
      </div>
      {edit && <SubjectForm initial={subject} onClose={() => setEdit(false)} onSave={(s) => update((d) => { const i = d.subjects.findIndex((x) => x.id === s.id); if (i >= 0) d.subjects[i] = s; }, { toast: 'Matéria atualizada' })} />}
      {subject.demo && <div className="mt-2"><Tag tone="info">exemplo fictício</Tag></div>}
    </div>
  );
}
