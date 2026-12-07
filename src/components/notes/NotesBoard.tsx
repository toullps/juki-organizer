import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileText, Lightbulb, Link2, List, Pin, Plus, Search, Star, StickyNote, X } from 'lucide-react';
import type { Note } from '@/types';
import { useApp } from '@/state/store';
import { addNote } from '@/state/actions';
import { Button, Card, Empty, IconButton, Input, Modal, Segmented } from '@/components/ui';
import { NoteEditor, NOTE_KIND_LABEL } from './NoteEditor';
import { useIsWide } from '@/lib/hooks';
import { fmtDate, relativeDayLabel } from '@/domain/dates';
import { cn } from '@/lib/cn';
import { norm } from '@/components/layout/GlobalSearch';

const KIND_ICON = { nota: FileText, lista: List, ideia: Lightbulb, importante: Star, link: Link2 };

/** Lista + editor de anotações. Usado na área de Notas, nas matérias e no Trabalho. */
export function NotesBoard({ filter, defaults, tabs = true }: { filter?: (n: Note) => boolean; defaults?: Partial<Note>; tabs?: boolean }) {
  const { data, update } = useApp();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<'inbox' | 'todas' | 'fixadas'>(defaults ? 'todas' : 'inbox');
  const [q, setQ] = useState('');
  const wide = useIsWide();
  const selected = params.get('n');
  const select = (id: string | null) => setParams((p) => { if (id) p.set('n', id); else p.delete('n'); return p; }, { replace: true });

  const list = useMemo(() => {
    let l = data.notes.filter((n) => (filter ? filter(n) : true));
    if (tabs && tab === 'inbox') l = l.filter((n) => n.inbox);
    if (tabs && tab === 'fixadas') l = l.filter((n) => n.pinned);
    if (q.trim()) l = l.filter((n) => norm(n.title + ' ' + n.content).includes(norm(q)));
    return l.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  }, [data.notes, filter, tab, tabs, q]);

  const groups = useMemo(() => {
    const g = new Map<string, Note[]>();
    for (const n of list) {
      const k = n.pinned ? 'Fixadas' : relativeDayLabel(n.updatedAt.slice(0, 10)).replace(/^\w/, (c) => c.toUpperCase());
      (g.get(k) ?? g.set(k, []).get(k)!).push(n);
    }
    return [...g.entries()];
  }, [list]);

  const current = data.notes.find((n) => n.id === selected);
  const create = () => {
    let id = '';
    update((d) => { id = addNote(d, { title: 'Nova anotação', inbox: !defaults, ...defaults }).id; });
    window.setTimeout(() => select(id), 0);
  };

  return (
    <div className={cn('grid gap-5', wide && current && 'grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)]')}>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {tabs && <Segmented size="sm" value={tab} onChange={setTab} options={[{ value: 'inbox', label: 'Caixa de entrada', count: data.notes.filter((n) => n.inbox).length }, { value: 'todas', label: 'Todas' }, { value: 'fixadas', label: 'Fixadas' }]} />}
          <div className="relative min-w-40 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nas anotações" className="h-10 pl-9" aria-label="Buscar nas anotações" />
          </div>
          <Button variant="primary" size="sm" icon={Plus} onClick={create}>Nova</Button>
        </div>
        {tabs && tab === 'inbox' && <p className="text-sm text-muted">Guarde aqui o que ainda não precisa ser organizado. Depois, transforme em tarefa ou mova para uma área.</p>}
        {list.length === 0 ? (
          <Card><Empty icon={StickyNote} title="Nenhuma anotação por aqui" text="Ideias, listas, links e informações importantes cabem aqui." /></Card>
        ) : (
          groups.map(([g, notes]) => (
            <div key={g}>
              <div className="mb-1.5 px-1 text-xs font-semibold text-muted">{g}</div>
              <div className="flex flex-col gap-2">
                {notes.map((n) => {
                  const Icon = KIND_ICON[n.kind];
                  const subj = n.subjectId && data.subjects.find((s) => s.id === n.subjectId);
                  return (
                    <button key={n.id} type="button" onClick={() => select(n.id)} className={cn('flex gap-3 rounded-2xl border p-3.5 text-left transition-colors', selected === n.id ? 'border-accent-200 bg-accent-50' : 'border-line bg-surface hover:bg-sunken/60')}>
                      <Icon className="mt-0.5 size-4 shrink-0 text-accent-600" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 font-medium text-ink">
                          <span className="truncate">{n.title}</span>
                          {n.pinned && <Pin className="size-3.5 shrink-0 text-accent-600" aria-label="Fixada" />}
                        </span>
                        {n.content && <span className="mt-0.5 line-clamp-2 block text-sm text-muted">{n.content.replace(/[#*-]/g, '').slice(0, 160)}</span>}
                        <span className="mt-1 block text-xs text-faint">{NOTE_KIND_LABEL[n.kind]} · {fmtDate(n.updatedAt.slice(0, 10))}{subj ? ` · ${subj.name}` : ''}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
      {current && wide && (
        <Card className="sticky top-6 max-h-[calc(100dvh-3rem)] self-start overflow-y-auto p-5">
          <div className="mb-1 flex justify-end"><IconButton icon={X} size="sm" label="Fechar anotação" onClick={() => select(null)} /></div>
          <NoteEditor note={current} onDeleted={() => select(null)} />
        </Card>
      )}
      {current && !wide && (
        <Modal open onClose={() => select(null)} title="Anotação" size="lg">
          <NoteEditor note={current} onDeleted={() => select(null)} />
        </Modal>
      )}
    </div>
  );
}
