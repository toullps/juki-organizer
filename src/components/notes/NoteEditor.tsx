import { useEffect, useRef, useState } from 'react';
import { Bell, Bold, CheckSquare, Eye, Heading1, Heading2, Link2, List, ListOrdered, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import type { Note, NoteKind } from '@/types';
import { useApp } from '@/state/store';
import { useUI } from '@/state/ui';
import { noteToTask } from '@/state/actions';
import { Button, IconButton, Input, Select, Tag, Textarea, confirmAction } from '@/components/ui';
import { Attachments } from '@/components/files/Attachments';
import { fmtDateTime } from '@/domain/dates';

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function inline(s: string) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[(.+?)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/(^|\s)(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
}

/** Markdown mínimo e seguro (o texto é escapado antes da formatação). */
export function renderMarkdown(src: string): string {
  const out: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  const close = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  for (const raw of src.split('\n')) {
    const line = raw.trimEnd();
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^(#{1,3})\s+(.*)$/))) {
      close();
      out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
    } else if ((m = line.match(/^\s*[-*]\s+(.*)$/))) {
      if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; }
      out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; }
      out.push(`<li>${inline(m[1])}</li>`);
    } else if (!line.trim()) {
      close();
    } else {
      close();
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  close();
  return out.join('');
}

export const NOTE_KIND_LABEL: Record<NoteKind, string> = { nota: 'Anotação', lista: 'Lista', ideia: 'Ideia', importante: 'Importante', link: 'Link' };

export function NoteEditor({ note, onDeleted }: { note: Note; onDeleted?: () => void }) {
  const { data, update } = useApp();
  const { openTask } = useUI();
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [preview, setPreview] = useState(!!note.content);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    setTitle(note.title);
    setContent(note.content);
    setPreview(!!note.content);
  }, [note.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (p: Partial<Note>) => update((d) => { const n = d.notes.find((x) => x.id === note.id); if (n) Object.assign(n, p, { updatedAt: new Date().toISOString().slice(0, 16) }); });

  // salva o conteúdo com um pequeno atraso
  useEffect(() => {
    if (content === note.content) return;
    const id = window.setTimeout(() => patch({ content }), 500);
    return () => window.clearTimeout(id);
  }, [content]); // eslint-disable-line react-hooks/exhaustive-deps

  const insert = (prefix: string, wrap?: string) => {
    const el = ta.current;
    if (!el) return;
    setPreview(false);
    const { selectionStart: s, selectionEnd: e } = el;
    const before = content.slice(0, s), sel = content.slice(s, e), after = content.slice(e);
    let next: string;
    if (wrap) next = before + wrap + (sel || 'texto') + wrap + after;
    else {
      const lineStart = before.lastIndexOf('\n') + 1;
      next = content.slice(0, lineStart) + prefix + content.slice(lineStart);
    }
    setContent(next);
    window.setTimeout(() => el.focus(), 0);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-2">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => title.trim() && title !== note.title && patch({ title: title.trim() })} className="h-12 border-transparent px-1 text-lg font-semibold focus:border-line-strong" aria-label="Título da anotação" />
        <IconButton icon={note.pinned ? PinOff : Pin} label={note.pinned ? 'Desafixar' : 'Fixar'} onClick={() => patch({ pinned: !note.pinned })} active={note.pinned} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={note.kind} onChange={(e) => patch({ kind: e.target.value as NoteKind })} className="h-9 w-auto text-sm" aria-label="Tipo">
          {Object.entries(NOTE_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select
          value={note.subjectId ? `s:${note.subjectId}` : note.area ? `a:${note.area}` : ''}
          onChange={(e) => {
            const v = e.target.value;
            patch({ subjectId: v.startsWith('s:') ? v.slice(2) : undefined, area: v.startsWith('a:') ? (v.slice(2) as Note['area']) : undefined, inbox: v === '' ? note.inbox : false });
          }}
          className="h-9 w-auto text-sm"
          aria-label="Onde guardar"
        >
          <option value="">Sem área (caixa de entrada)</option>
          <option value="a:pessoal">Pessoal</option>
          <option value="a:trabalho">Trabalho</option>
          {data.subjects.map((s) => <option key={s.id} value={`s:${s.id}`}>Faculdade · {s.name}</option>)}
        </Select>
        {note.inbox && <Tag tone="accent">Na caixa de entrada</Tag>}
        {note.demo && <Tag tone="info">exemplo fictício</Tag>}
      </div>
      {note.kind === 'link' && <Input value={note.url ?? ''} onChange={(e) => patch({ url: e.target.value })} placeholder="https://" aria-label="Endereço do link" />}
      {note.kind === 'link' && note.url && <a href={note.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm text-accent-ink underline"><Link2 className="size-4" />Abrir link</a>}

      <div className="rounded-2xl border border-line">
        <div className="flex flex-wrap items-center gap-0.5 border-b border-line px-1.5 py-1">
          <IconButton size="sm" icon={Heading1} label="Título" onClick={() => insert('# ')} />
          <IconButton size="sm" icon={Heading2} label="Subtítulo" onClick={() => insert('## ')} />
          <IconButton size="sm" icon={List} label="Lista" onClick={() => insert('- ')} />
          <IconButton size="sm" icon={ListOrdered} label="Lista numerada" onClick={() => insert('1. ')} />
          <IconButton size="sm" icon={Bold} label="Negrito" onClick={() => insert('', '**')} />
          <span className="flex-1" />
          <Button size="sm" variant="ghost" icon={preview ? Pencil : Eye} onClick={() => setPreview((p) => !p)}>{preview ? 'Editar' : 'Visualizar'}</Button>
        </div>
        {preview ? (
          <div className="prose-note min-h-40 cursor-text px-4 py-3 text-[0.95rem] text-ink" onClick={() => setPreview(false)} dangerouslySetInnerHTML={{ __html: content ? renderMarkdown(content) : '<p style="color:var(--faint)">Toque para escrever…</p>' }} />
        ) : (
          <Textarea ref={ta} value={content} onChange={(e) => setContent(e.target.value)} onBlur={() => content !== note.content && patch({ content })} placeholder="Escreva livremente. Use # para títulos e - para listas." className="min-h-52 rounded-t-none border-0 focus:ring-0" aria-label="Conteúdo" />
        )}
      </div>

      <Attachments ids={note.attachmentIds} owner={{ kind: 'note', id: note.id }} onChange={(ids) => patch({ attachmentIds: ids })} />

      <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        <Button size="sm" variant="soft" icon={CheckSquare} onClick={() => { let id = ''; update((d) => { id = noteToTask(d, note.id, 'tarefa')?.id ?? ''; }, { undo: 'Anotação transformada em tarefa' }); window.setTimeout(() => id && openTask(id), 50); }}>
          Transformar em tarefa
        </Button>
        <Button size="sm" variant="soft" icon={Bell} onClick={() => { let id = ''; update((d) => { id = noteToTask(d, note.id, 'lembrete')?.id ?? ''; }, { undo: 'Lembrete criado para hoje' }); window.setTimeout(() => id && openTask(id), 50); }}>
          Criar lembrete
        </Button>
        {note.inbox && <Button size="sm" variant="ghost" onClick={() => patch({ inbox: false })}>Tirar da caixa de entrada</Button>}
        <span className="flex-1" />
        <Button size="sm" variant="danger" icon={Trash2} onClick={async () => {
          if (!(await confirmAction({ title: 'Excluir anotação?', text: 'Você pode desfazer logo em seguida.', confirmLabel: 'Excluir', danger: true }))) return;
          onDeleted?.();
          update((d) => { d.notes = d.notes.filter((n) => n.id !== note.id); }, { undo: 'Anotação excluída' });
        }}>Excluir</Button>
      </div>
      <p className="text-xs text-faint">Criada em {fmtDateTime(note.createdAt.slice(0, 16))} · salva automaticamente</p>
    </div>
  );
}
