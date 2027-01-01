import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Kind, Of } from '../core/model';
import { get } from '../core/model';
import type { Day } from '../core/dates';
import { useStore } from './store';
import { Capture } from '../pages/Capture';
import { TaskSheet } from '../pages/TaskSheet';
import { EventSheet } from '../pages/EventSheet';
import { MediaSheet } from '../pages/Biblioteca';
import { MoneySheet } from '../pages/MoneySheet';
import { WishSheet } from '../pages/Wishlist';
import { HabitSheet } from '../pages/HabitSheet';

export type Target = 'task' | 'event' | 'habit' | 'project' | 'note' | 'money' | 'wish' | 'goal' | 'media';
export interface CaptureOptions { to?: Target; date?: Day; area?: string; projectId?: string; stageId?: string; goalId?: string; topicId?: string; what?: 'work' | 'exam' | 'reading' }
type Open = { type: 'capture'; options: CaptureOptions } | { type: 'task'; key: string } | { type: 'event'; id: string } | { type: 'habit' | 'money' | 'wish' | 'media'; id: string };
interface Ui { capture: (o?: CaptureOptions) => void; task: (key: string) => void; event: (id: string) => void; habit: (id: string) => void; money: (id: string) => void; wish: (id: string) => void; media: (id: string) => void; close: () => void }
const C = createContext<Ui | null>(null);
export const useUi = () => useContext(C)!;

export function UiProvider({ children }: { children: ReactNode }) {
  const [open, set] = useState<Open>();
  const ui = useMemo<Ui>(() => ({
    capture: (options = {}) => set({ type: 'capture', options }),
    task: (key) => set({ type: 'task', key }),
    event: (id) => set({ type: 'event', id }),
    habit: (id) => set({ type: 'habit', id }),
    money: (id) => set({ type: 'money', id }),
    wish: (id) => set({ type: 'wish', id }),
    media: (id) => set({ type: 'media', id }),
    close: () => set(undefined),
  }), []);
  return (
    <C.Provider value={ui}>
      {children}
      {open?.type === 'capture' && <Capture options={open.options} onClose={ui.close} />}
      {open?.type === 'task' && <TaskSheet key={open.key.split('@')[0]} itemKey={open.key} onClose={ui.close} />}
      {open?.type === 'event' && <EventSheet key={open.id} id={open.id} onClose={ui.close} />}
      {open?.type === 'habit' && <HabitSheet key={open.id} id={open.id} onClose={ui.close} />}
      {open?.type === 'money' && <MoneySheet key={open.id} id={open.id} onClose={ui.close} />}
      {open?.type === 'wish' && <WishSheet key={open.id} id={open.id} onClose={ui.close} />}
      {open?.type === 'media' && <MediaSheet key={open.id} id={open.id} onClose={ui.close} />}
    </C.Provider>
  );
}
/** Altera campos de um registro existente. Se ele sumiu nesse meio-tempo, não recria. */
export function usePatch() {
  const store = useStore();
  return <K extends Kind>(kind: K, id: string, fields: Partial<Of<K>>, message?: string) => store.run((db) => {
    const r = get(db, kind, id);
    return r ? [{ ...r, ...fields } as Of<K>] : [];
  }, message);
}
