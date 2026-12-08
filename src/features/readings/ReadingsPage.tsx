import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Pencil, Plus, Search, Tags, Trash2, X } from 'lucide-react';
import type { ReadingKind, ReadingStatus } from '@/types';
import { useApp } from '@/state/store';
import { Button, Empty, Input, Modal, PageHeader, Segmented, confirmAction } from '@/components/ui';
import { READING_STATUS, filterReadings, readingCategories, readings, renameCategory } from '@/domain/readings';
import { norm } from '@/domain/text';
import { cn } from '@/lib/cn';
import { ReadingForm } from './ReadingForm';
import { Cover, Stars, subtitleOf } from './shared';

type KindFilter = ReadingKind | 'todos';
type StatusFilter = ReadingStatus | 'todos';

export default function ReadingsPage() {
  const { data } = useApp();
  const items = readings(data);
  const cats = readingCategories(data);
  const [params, setParams] = useSearchParams();
  const [kind, setKind] = useState<KindFilter>('todos');
  const [status, setStatus] = useState<StatusFilter>('todos');
  const [q, setQ] = useState('');
  const [form, setForm] = useState(false);
  const [manage, setManage] = useState(false);
  const category = params.get('categoria') ?? undefined;
  const character = params.get('personagem') ?? undefined;
  const setParam = (k: string, v?: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };

  const shown = useMemo(() => filterReadings(items, { kind, status, category, character, q }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [items, kind, status, category, character, q]);
  const countKind = (k: KindFilter) => items.filter((r) => k === 'todos' || r.kind === k).length;
  const countStatus = (s: StatusFilter) => filterReadings(items, { kind, status: s }).length;

  return (
    <div className="anim-in">
      <PageHeader title="Leituras" icon={BookOpen} subtitle="Fanfics e livros, com capa, personagens e moodboard."
        actions={<>
          <Button icon={Tags} onClick={() => setManage(true)}>Categorias</Button>
          <Button variant="primary" icon={Plus} onClick={() => setForm(true)}>Nova leitura</Button>
        </>} />

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Segmented value={kind} onChange={setKind} options={[{ value: 'todos', label: 'Tudo', count: countKind('todos') }, { value: 'fanfic', label: 'Fanfics', count: countKind('fanfic') }, { value: 'livro', label: 'Livros', count: countKind('livro') }]} />
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar título, personagem…" className="h-10 pl-9" aria-label="Buscar leituras" />
        </div>
      </div>
      <Segmented size="sm" className="mb-3" value={status} onChange={setStatus} options={(['todos', 'lendo', 'quero-ler', 'lido', 'abandonado'] as StatusFilter[]).map((s) => ({ value: s, label: s === 'todos' ? 'Todas' : READING_STATUS[s], count: countStatus(s) || undefined }))} />

      {(cats.length > 0 || character) && (
        <div className="no-scrollbar -mx-1 mb-5 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {character && (
            <button type="button" onClick={() => setParam('personagem')} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-accent-400 px-3 text-sm font-medium text-white">
              {character}<X className="size-3.5" aria-label="Tirar filtro de personagem" />
            </button>
          )}
          {cats.map((c) => {
            const on = !!category && norm(category) === norm(c);
            return (
              <button key={c} type="button" aria-pressed={on} onClick={() => setParam('categoria', on ? undefined : c)}
                className={cn('h-8 shrink-0 rounded-full border px-3 text-sm transition-colors', on ? 'border-transparent bg-primary text-white' : 'border-line bg-surface text-muted hover:text-ink')}>{c}</button>
            );
          })}
        </div>
      )}

      {shown.length === 0 ? (
        <Empty icon={BookOpen} title={items.length ? 'Nada com esses filtros' : 'Sua estante está vazia'}
          text={items.length ? undefined : 'Guarde a fanfic ou o livro que está lendo, com capa, personagens e um moodboard.'}
          action={items.length ? <Button onClick={() => { setKind('todos'); setStatus('todos'); setQ(''); setParams({}, { replace: true }); }}>Limpar filtros</Button> : <Button variant="primary" icon={Plus} onClick={() => setForm(true)}>Nova leitura</Button>} />
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:gap-x-4 lg:grid-cols-4 xl:grid-cols-5">
          {shown.map((r) => (
            <li key={r.id} className="min-w-0">
              <Link to={`/leituras/${r.id}`} className="group block">
                <div className="relative">
                  <Cover fileId={r.coverFileId} title={r.title} className="aspect-[2/3] w-full rounded-2xl border border-line shadow-softsm transition-transform group-hover:-translate-y-0.5" />
                  <span className="absolute top-2 left-2 rounded-full bg-surface/90 px-2 py-0.5 text-[0.68rem] font-medium text-ink backdrop-blur">{r.kind === 'fanfic' ? 'Fanfic' : 'Livro'}</span>
                  {r.status !== 'lendo' && <span className={cn('absolute right-2 bottom-2 rounded-full px-2 py-0.5 text-[0.68rem] font-medium backdrop-blur', r.status === 'lido' ? 'bg-ok/90 text-white' : 'bg-surface/90 text-muted')}>{READING_STATUS[r.status]}</span>}
                  {r.moodboardFileIds.length > 0 && <span className="absolute top-2 right-2 rounded-full bg-surface/90 px-2 py-0.5 text-[0.68rem] text-muted backdrop-blur">{r.moodboardFileIds.length} fotos</span>}
                </div>
                <div className="mt-2 px-0.5">
                  <div className="line-clamp-2 text-sm leading-snug font-medium text-ink group-hover:text-accent-ink">{r.title}</div>
                  {subtitleOf(r) && <div className="truncate text-xs text-muted">{subtitleOf(r)}</div>}
                  {r.characters.length > 0 && <div className="mt-0.5 truncate text-xs text-accent-ink">{r.characters.join(', ')}</div>}
                  {r.rating && <div className="mt-1"><Stars value={r.rating} size="sm" /></div>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {form && <ReadingForm defaultKind={kind === 'livro' ? 'livro' : 'fanfic'} onClose={() => setForm(false)} />}
      {manage && <ManageCategories onClose={() => setManage(false)} />}
    </div>
  );
}

function ManageCategories({ onClose }: { onClose: () => void }) {
  const { data, update } = useApp();
  const cats = readingCategories(data);
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [newCat, setNewCat] = useState('');
  const usage = (c: string) => readings(data).filter((r) => r.categories.some((x) => norm(x) === norm(c))).length;
  const add = () => {
    const t = newCat.trim();
    if (!t || cats.some((c) => norm(c) === norm(t))) { setNewCat(''); return; }
    update((d) => { d.readingCategories = [...(d.readingCategories ?? []), t]; });
    setNewCat('');
  };
  return (
    <Modal open onClose={onClose} title="Categorias" description="Crie, renomeie ou apague. As mudanças valem para todas as leituras." size="sm" footer={<Button onClick={onClose}>Pronto</Button>}>
      <div className="flex flex-col gap-3">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <Input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Nova categoria" aria-label="Nova categoria" />
          <Button type="submit" variant="primary" icon={Plus} disabled={!newCat.trim()}>Criar</Button>
        </form>
        {cats.length === 0 ? <p className="py-4 text-center text-sm text-muted">Nenhuma categoria ainda.</p> : (
          <ul className="rounded-2xl border border-line">
            {cats.map((c) => (
              <li key={c} className="flex items-center gap-2 border-b border-line px-3 py-2 last:border-0">
                {editing === c ? (
                  <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) update((d) => renameCategory(d, c, text), { toast: 'Categoria renomeada' }); setEditing(null); }}>
                    <Input autoFocus value={text} onChange={(e) => setText(e.target.value)} className="h-9" aria-label="Novo nome" />
                    <Button type="submit" size="sm" variant="primary">Salvar</Button>
                  </form>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate text-sm text-ink">{c}</span>
                    <span className="text-xs text-faint">{usage(c)}</span>
                    <Button size="sm" variant="ghost" icon={Pencil} aria-label={`Renomear ${c}`} onClick={() => { setEditing(c); setText(c); }} />
                    <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Apagar ${c}`} onClick={async () => {
                      const n = usage(c);
                      if (n && !(await confirmAction({ title: `Apagar "${c}"?`, text: `Ela sai de ${n} leitura${n === 1 ? '' : 's'}. As leituras continuam guardadas.`, confirmLabel: 'Apagar', danger: true }))) return;
                      update((d) => renameCategory(d, c, ''), { undo: 'Categoria apagada' });
                    }} />
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
