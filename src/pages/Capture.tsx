import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import * as A from '../core/actions';
import { parseCapture } from '../core/capture';
import { brl, guessCategory, newMoney, parseMoney } from '../core/money';
import { niceTime, relativeDay } from '../core/dates';
import { useNow, useStore } from '../app/store';
import type { CaptureOptions, Target } from '../app/ui';
import { Button, Pick, Sheet } from '../ui/kit';

const TARGETS: [Target, string][] = [['inbox', 'Só guardar'], ['task', 'Tarefa'], ['event', 'Compromisso'], ['habit', 'Hábito'], ['project', 'Projeto'], ['note', 'Anotação'], ['money', 'Gasto'], ['wish', 'Desejo']];
const SAVED: Record<Target, string> = { inbox: 'Guardado na caixa de entrada', task: 'Tarefa criada', event: 'Compromisso criado', habit: 'Hábito criado', project: 'Projeto criado', note: 'Anotação criada', money: 'Gasto anotado', wish: 'Desejo guardado' };

export function Capture({ options, onClose }: { options: CaptureOptions; onClose: () => void }) {
  const store = useStore();
  const go = useNavigate();
  const { today } = useNow();
  const [to, setTo] = useState<Target>(options.to ?? 'inbox');
  const [text, setText] = useState('');
  const [plain, setPlain] = useState(false);
  const smart = to === 'task' || to === 'event';
  const parsed = smart && !plain ? parseCapture(text, today) : { title: text.trim(), date: undefined, time: undefined };
  const cash = to === 'money' ? parseMoney(text, today) : undefined;
  const date = parsed.date ?? options.date;

  const save = (e?: FormEvent) => {
    e?.preventDefault();
    if (!text.trim() || (cash && !cash.cents)) return;
    const made = store.run((db, c) => {
      switch (to) {
        case 'inbox': return [A.newInbox(c, text)];
        case 'task': return [A.newTask(c, parsed.title, { date, time: parsed.time, area: options.area, projectId: options.projectId })];
        case 'event': return [A.newEvent(c, parsed.title, date ?? today, { time: parsed.time })];
        case 'habit': return [A.newHabit(db, c, text)];
        case 'project': return [A.newProject(c, text)];
        case 'money': { const title = cash!.title || 'Gasto'; return [newMoney(c, { title, cents: cash!.cents!, flow: 'out', date: cash!.date, category: guessCategory(db, title) })]; }
        case 'wish': return [A.newWish(c, text)];
        case 'note': return [A.newNote(c, text)];
      }
    }, SAVED[to]);
    onClose();
    if (to === 'project') go(`/projetos/${made[0].id}`);
  };
  return (
    <Sheet title="Anotar rápido" onClose={onClose}>
      <form onSubmit={save} className="stack">
        <textarea autoFocus rows={2} aria-label="O que você quer anotar?" placeholder="O que está na sua cabeça?" value={text} onChange={(e) => { setText(e.target.value); setPlain(false); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) save(e); }} />
        <Pick label="Guardar como" value={to} options={TARGETS} onPick={(v) => setTo(v ?? 'inbox')} />
        {smart && (parsed.date || parsed.time) && (
          <p className="note">Vou marcar para <b>{relativeDay(date!, today)}{parsed.time ? ` às ${niceTime(parsed.time)}` : ''}</b>. <Button kind="text" onClick={() => setPlain(true)}>Não, deixar no texto</Button></p>
        )}
        {cash && text.trim() && <p className="note">{cash.cents ? <>{cash.title || 'Gasto'}, <b>{brl(cash.cents)}</b>{cash.date ? `, ${relativeDay(cash.date, today)}` : ''}</> : 'Escreva também o valor, como "mercado 45,90".'}</p>}
        <Button kind="main" type="submit" disabled={!text.trim() || (cash && !cash.cents)}>Guardar</Button>
      </form>
    </Sheet>
  );
}
