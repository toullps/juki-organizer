import { useEffect, useState } from 'react';
import { Bell, CalendarClock, CheckSquare, StickyNote } from 'lucide-react';
import { Button, Input, Modal, Segmented, Textarea } from '@/components/ui';
import { useUI, type QuickKind } from '@/state/ui';
import { useApp } from '@/state/store';
import { addNote, addTask } from '@/state/actions';
import { addDays, fmtDate, today } from '@/domain/dates';
import { cn } from '@/lib/cn';

const KINDS: { value: QuickKind; label: string; icon: typeof Bell }[] = [
  { value: 'tarefa', label: 'Tarefa', icon: CheckSquare },
  { value: 'nota', label: 'Anotação', icon: StickyNote },
  { value: 'lembrete', label: 'Lembrete', icon: Bell },
  { value: 'compromisso', label: 'Compromisso', icon: CalendarClock },
];

export function QuickAdd() {
  const { quickAdd, closeQuickAdd, openTask } = useUI();
  const { update } = useApp();
  const [kind, setKind] = useState<QuickKind>('tarefa');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [date, setDate] = useState<string | undefined>();
  const [time, setTime] = useState('');
  const [pickDate, setPickDate] = useState(false);

  useEffect(() => {
    if (!quickAdd) return;
    const k = quickAdd.kind ?? 'tarefa';
    setKind(k);
    setTitle('');
    setContent('');
    setTime('');
    setPickDate(false);
    setDate(quickAdd.date ?? (k === 'lembrete' || k === 'compromisso' ? today() : undefined));
  }, [quickAdd]);

  if (!quickAdd) return null;

  const changeKind = (k: QuickKind) => {
    setKind(k);
    if ((k === 'lembrete' || k === 'compromisso') && !date) setDate(today());
  };

  const save = (details = false) => {
    const text = title.trim();
    if (!text) return;
    let createdId = '';
    if (kind === 'nota') {
      update((d) => {
        const n = addNote(d, { title: text, content, subjectId: quickAdd.subjectId, area: quickAdd.category, inbox: !quickAdd.subjectId });
        createdId = n.id;
      }, { undo: 'Anotação guardada na caixa de entrada' });
    } else {
      update((d) => {
        const t = addTask(d, {
          title: text,
          kind,
          date,
          time: time || undefined,
          category: quickAdd.category ?? (quickAdd.subjectId ? 'faculdade' : 'pessoal'),
          subjectId: quickAdd.subjectId,
          listId: quickAdd.listId,
          reminder: kind === 'lembrete' ? { offsets: [0], attention: 'importante' } : undefined,
        });
        createdId = t.id;
      }, { undo: `${kind === 'tarefa' ? 'Tarefa criada' : kind === 'lembrete' ? 'Lembrete criado' : 'Compromisso criado'}` });
    }
    closeQuickAdd();
    if (details && kind !== 'nota') window.setTimeout(() => openTask(createdId), 50);
  };

  const chip = (active: boolean) =>
    cn('h-9 rounded-xl border px-3 text-sm font-medium transition-colors', active ? 'border-transparent bg-accent-50 text-accent-ink' : 'border-line text-muted hover:text-ink');

  return (
    <Modal
      open
      onClose={closeQuickAdd}
      title="Adicionar rápido"
      footer={
        <>
          {kind !== 'nota' && (
            <Button variant="ghost" onClick={() => save(true)} disabled={!title.trim()}>
              Salvar e detalhar
            </Button>
          )}
          <Button variant="primary" onClick={() => save()} disabled={!title.trim()}>
            Salvar
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="flex flex-col gap-4 pt-1"
      >
        <Segmented value={kind} onChange={changeKind} options={KINDS} size="sm" />
        <Input
          data-autofocus
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={kind === 'nota' ? 'Título ou ideia rápida' : kind === 'compromisso' ? 'Ex.: Consulta no dentista' : kind === 'lembrete' ? 'Ex.: Ligar para a mãe' : 'Ex.: Entregar relatório'}
          aria-label="Título"
          className="h-12 text-base"
        />
        {kind === 'nota' ? (
          <Textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="Escreva o que quiser (opcional)" aria-label="Conteúdo" />
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Data">
              {kind === 'tarefa' && (
                <button type="button" className={chip(!date && !pickDate)} onClick={() => { setDate(undefined); setPickDate(false); }}>
                  Sem data
                </button>
              )}
              <button type="button" className={chip(date === today() && !pickDate)} onClick={() => { setDate(today()); setPickDate(false); }}>
                Hoje
              </button>
              <button type="button" className={chip(date === addDays(today(), 1) && !pickDate)} onClick={() => { setDate(addDays(today(), 1)); setPickDate(false); }}>
                Amanhã
              </button>
              <button type="button" className={chip(pickDate)} onClick={() => setPickDate(true)}>
                {date && date !== today() && date !== addDays(today(), 1) ? fmtDate(date) : 'Escolher data'}
              </button>
            </div>
            {pickDate && <Input type="date" value={date ?? ''} onChange={(e) => setDate(e.target.value || undefined)} aria-label="Escolher data" />}
            {kind !== 'tarefa' && (
              <label className="flex items-center gap-3 text-sm text-muted">
                Horário <span className="text-faint">(opcional)</span>
                <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-36" aria-label="Horário" />
              </label>
            )}
          </div>
        )}
        <p className="text-xs text-muted">Só o título é necessário. Você pode completar o resto depois.</p>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
