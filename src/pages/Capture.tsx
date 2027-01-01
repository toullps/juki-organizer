import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import * as A from '../core/actions';
import { parseCapture } from '../core/capture';
import { brl, guessCategory, newMoney, parseMoney } from '../core/money';
import { niceTime, relativeDay } from '../core/dates';
import { newGoal } from '../core/goals';
import { lastShelf, newMedia, SHELVES } from '../core/library';
import { useNow, useSettings, useStore } from '../app/store';
import { useUi, type CaptureOptions, type Target } from '../app/ui';
import { findLink, restUntil } from '../core/link';
import { saveLink } from './wishlink';
import { Button, Field, Pick, Sheet } from '../ui/kit';

const TARGETS: [Target, string][] = [['note', 'Anotação'], ['task', 'Tarefa'], ['event', 'Compromisso'], ['habit', 'Hábito'], ['project', 'Projeto'], ['money', 'Gasto'], ['wish', 'Desejo'], ['media', 'Biblioteca'], ['goal', 'Meta']];
const FIRST: Target[] = ['note', 'task', 'event', 'money'];
const SAVED: Record<Target, string> = { task: 'Tarefa criada', event: 'Compromisso criado', habit: 'Hábito criado', project: 'Projeto criado', note: 'Guardado em Anotações', money: 'Gasto anotado', wish: 'Desejo guardado', media: 'Guardado na biblioteca', goal: 'Meta criada' };

export function Capture({ options, onClose }: { options: CaptureOptions; onClose: () => void }) {
  const store = useStore();
  const go = useNavigate();
  const { today } = useNow();
  const [to, setTo] = useState<Target>(options.to ?? 'note');
  const [more, setMore] = useState(!FIRST.includes(options.to ?? 'note'));
  const [shelf, setShelf] = useState(() => lastShelf(store.db));
  const { shelves, rest } = useSettings();
  const ui = useUi();
  const [text, setText] = useState('');
  const [plain, setPlain] = useState(false);
  const smart = to === 'task' || to === 'event';
  const parsed = smart && !plain ? parseCapture(text, today) : { title: text.trim(), date: undefined, endDate: undefined, time: undefined };
  const cash = to === 'money' ? parseMoney(text, today) : undefined;
  const date = parsed.date ?? options.date;

  const save = (e?: FormEvent) => {
    e?.preventDefault();
    if (!text.trim() || (cash && !cash.cents)) return;
    if (to === 'wish' && findLink(text)) { const id = saveLink(store, text); onClose(); if (id) ui.wish(id); return; }
    const made = store.run((db, c) => {
      switch (to) {
        case 'task': return [A.newTask(c, parsed.title, { date, endDate: parsed.endDate, time: parsed.time, area: options.area, projectId: options.projectId, stageId: options.stageId, goalId: options.goalId, topicId: options.topicId, what: options.what })];
        case 'event': return [A.newEvent(c, parsed.title, date ?? today, { endDate: parsed.endDate, time: parsed.time, topicId: options.topicId })];
        case 'habit': return [A.newHabit(db, c, text)];
        case 'project': return [A.newProject(c, text)];
        case 'money': { const title = cash!.title || 'Gasto'; return [newMoney(c, { title, cents: cash!.cents!, flow: 'out', date: cash!.date, category: guessCategory(db, title) })]; }
        case 'wish': return [A.newWish(c, text, { restUntil: restUntil(today, rest) })];
        case 'media': return [newMedia(c, shelf, text)];
        case 'goal': return [newGoal(c, text)];
        case 'note': return [A.newNote(c, text.trim())];
      }
    }, SAVED[to]);
    onClose();
    if (to === 'goal') go(`/metas/${made[0].id}`);
    if (to === 'project') go(`/projetos/${made[0].id}`);
  };
  return (
    <Sheet title="Anotar rápido" onClose={onClose}>
      <form onSubmit={save} className="stack">
        <textarea autoFocus rows={2} aria-label="O que você quer anotar?" placeholder="O que está na sua cabeça?" value={text} onChange={(e) => { setText(e.target.value); setPlain(false); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) save(e); }} />
        <Pick label="Guardar como" value={to} options={TARGETS.filter(([k]) => more || FIRST.includes(k))} onPick={(v) => setTo(v ?? 'note')} />
        {!more && <Button kind="text" className="start" onClick={() => setMore(true)}>mais tipos</Button>}
        {to === 'media' && <Field label="Prateleira">{(x) => <select id={x} value={shelf} onChange={(e) => setShelf(e.target.value)}>{[...SHELVES.map((s) => [s.id, s.name]), ...shelves.map((s) => [s, s])].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>}</Field>}
        {smart && (parsed.date || parsed.time) && (
          <p className="note">Vou marcar para <b>{relativeDay(date!, today)}{parsed.endDate ? ` até ${relativeDay(parsed.endDate, today)}` : ''}{parsed.time ? ` às ${niceTime(parsed.time)}` : ''}</b>. <Button kind="text" onClick={() => setPlain(true)}>Não, deixar no texto</Button></p>
        )}
        {to === 'event' && text.trim() && !parsed.date && !parsed.time && <p className="note">Vou marcar para <b>{relativeDay(date ?? today, today)}</b>. Para outro dia, escreva junto, como "sexta às 15h".</p>}
        {cash && text.trim() && <p className="note">{cash.cents ? <>{cash.title || 'Gasto'}, <b>{brl(cash.cents)}</b>{cash.date ? `, ${relativeDay(cash.date, today)}` : ''}</> : 'Escreva também o valor, como "mercado 45,90".'}</p>}
        <Button kind="main" type="submit" disabled={!text.trim() || (cash && !cash.cents)}>Guardar</Button>
      </form>
    </Sheet>
  );
}
