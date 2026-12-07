import { useCallback, useMemo, useState } from 'react';
import { Bell, Briefcase, FileText, FolderKanban, History, ListChecks, Plus, Trash2 } from 'lucide-react';
import type { Note } from '@/types';
import { useApp } from '@/state/store';
import { useUI } from '@/state/ui';
import { addTask } from '@/state/actions';
import { Button, Card, CardHeader, Empty, Input, PageHeader, ProgressBar, Tabs, Tag, confirmAction } from '@/components/ui';
import { TaskList } from '@/components/tasks/TaskRow';
import { NotesBoard } from '@/components/notes/NotesBoard';
import { instancesForView } from '@/state/selectors';
import { fmtDateTime, today } from '@/domain/dates';
import { uid } from '@/lib/id';

type Tab = 'tarefas' | 'projetos' | 'anotacoes' | 'historico';

export default function WorkPage() {
  const { data, update } = useApp();
  const { openQuickAdd } = useUI();
  const [tab, setTab] = useState<Tab>('tarefas');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [newList, setNewList] = useState('');
  const ref = today();
  const filter = { category: 'trabalho' as const };
  const todayL = useMemo(() => instancesForView(data, 'hoje', ref, filter), [data, ref]); // eslint-disable-line react-hooks/exhaustive-deps
  const overdue = useMemo(() => instancesForView(data, 'atrasadas', ref, filter), [data, ref]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = useMemo(() => instancesForView(data, 'proximos', ref, filter), [data, ref]); // eslint-disable-line react-hooks/exhaustive-deps
  const noDate = useMemo(() => instancesForView(data, 'semdata', ref, filter), [data, ref]); // eslint-disable-line react-hooks/exhaustive-deps
  const lists = data.lists.filter((l) => l.area === 'trabalho');
  const notesFilter = useCallback((n: Note) => n.area === 'trabalho', []);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    update((d) => addTask(d, { title, category: 'trabalho', date: date || undefined }), { undo: 'Tarefa de trabalho criada' });
    setTitle('');
    setDate('');
  };

  return (
    <div className="anim-in">
      <PageHeader title="Trabalho" icon={Briefcase} subtitle="Obrigações profissionais, prazos e projetos." actions={<Button icon={Bell} onClick={() => openQuickAdd({ kind: 'lembrete', category: 'trabalho' })}>Lembrete</Button>} />
      <Card className="mb-5 p-4">
        <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nova tarefa de trabalho (só o nome já basta)" aria-label="Nova tarefa de trabalho" />
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="sm:w-44" aria-label="Prazo (opcional)" />
          <Button type="submit" variant="primary" icon={Plus} disabled={!title.trim()}>Adicionar</Button>
        </form>
      </Card>
      <Tabs value={tab} onChange={setTab} options={[{ value: 'tarefas', label: 'Tarefas', icon: ListChecks }, { value: 'projetos', label: 'Projetos e listas', icon: FolderKanban }, { value: 'anotacoes', label: 'Anotações', icon: FileText }, { value: 'historico', label: 'Histórico', icon: History }]} />
      <div className="mt-5">
        {tab === 'tarefas' && (
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="flex flex-col gap-5">
              <Card><CardHeader title="Hoje" /><div className="px-2 pb-2"><TaskList items={todayL} showDate={false} emptyText="Nada de trabalho para hoje." /></div></Card>
              {overdue.length > 0 && <Card><CardHeader title="Ainda pendentes" subtitle="Quer escolher novas datas?" /><div className="px-2 pb-2"><TaskList items={overdue} compact /></div></Card>}
            </div>
            <div className="flex flex-col gap-5">
              <Card><CardHeader title="Próximos prazos" /><div className="px-2 pb-2"><TaskList items={next} compact emptyText="Nenhum prazo nos próximos 14 dias." /></div></Card>
              <Card><CardHeader title="Sem data" /><div className="px-2 pb-2"><TaskList items={noDate} compact emptyText="Nenhuma tarefa sem data." /></div></Card>
            </div>
          </div>
        )}
        {tab === 'projetos' && (
          <div className="flex flex-col gap-4">
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!newList.trim()) return; update((d) => { d.lists.push({ id: uid(), name: newList.trim(), area: 'trabalho' }); }, { toast: 'Projeto criado' }); setNewList(''); }}>
              <Input value={newList} onChange={(e) => setNewList(e.target.value)} placeholder="Nome do novo projeto ou lista" aria-label="Novo projeto" />
              <Button type="submit" icon={Plus} disabled={!newList.trim()}>Criar</Button>
            </form>
            {lists.length === 0 && <Card><Empty icon={FolderKanban} title="Nenhum projeto" text="Projetos são opcionais: você pode criar tarefas sem eles." /></Card>}
            <div className="grid gap-4 md:grid-cols-2">
              {lists.map((l) => {
                const tasks = data.tasks.filter((t) => t.listId === l.id && !t.archived);
                const done = tasks.filter((t) => t.status === 'concluida').length;
                const items = tasks.filter((t) => t.status === 'pendente').map((t) => ({ task: t, date: t.date, done: false, cancelled: false, key: t.id }));
                return (
                  <Card key={l.id}>
                    <CardHeader title={l.name} subtitle={`${done} de ${tasks.length} concluídas`} action={
                      <div className="flex gap-1">
                        <Button size="sm" variant="soft" icon={Plus} onClick={() => openQuickAdd({ kind: 'tarefa', category: 'trabalho', listId: l.id })}>Tarefa</Button>
                        <Button size="sm" variant="ghost" icon={Trash2} aria-label="Excluir projeto" onClick={async () => {
                          if (!(await confirmAction({ title: `Excluir “${l.name}”?`, text: 'As tarefas continuam existindo, só ficam sem projeto.', confirmLabel: 'Excluir', danger: true }))) return;
                          update((d) => { d.lists = d.lists.filter((x) => x.id !== l.id); for (const t of d.tasks) if (t.listId === l.id) t.listId = undefined; }, { undo: 'Projeto excluído' });
                        }} />
                      </div>
                    } />
                    <div className="px-5"><ProgressBar value={tasks.length ? done / tasks.length : 0} label={`Progresso de ${l.name}`} /></div>
                    <div className="px-2 pt-2 pb-2"><TaskList items={items} compact emptyText="Nenhuma tarefa pendente." /></div>
                  </Card>
                );
              })}
            </div>
          </div>
        )}
        {tab === 'anotacoes' && <NotesBoard filter={notesFilter} defaults={{ area: 'trabalho', inbox: false }} tabs={false} />}
        {tab === 'historico' && (
          <Card>
            <CardHeader title="Histórico de atividades" subtitle="Registro automático do que foi criado e concluído." />
            <ol className="px-5 pb-5">
              {data.activity.filter((a) => a.area === 'trabalho').slice(0, 60).map((a) => (
                <li key={a.id} className="flex gap-3 border-l-2 border-accent-100 py-2 pl-4">
                  <div className="min-w-0">
                    <div className="text-sm text-ink">{a.text}</div>
                    <div className="text-xs text-muted">{fmtDateTime(a.at.slice(0, 16))}</div>
                  </div>
                </li>
              ))}
              {data.activity.filter((a) => a.area === 'trabalho').length === 0 && <p className="text-sm text-muted">Nada registrado ainda.</p>}
            </ol>
            <div className="px-5 pb-4"><Tag tone="neutral">Mostra as últimas 60 atividades</Tag></div>
          </Card>
        )}
      </div>
    </div>
  );
}
