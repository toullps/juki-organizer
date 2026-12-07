import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { ISODate, TaskKind } from '@/types';
import type { TaskInstance } from '@/domain/recurrence';

export type QuickKind = TaskKind | 'nota';

export interface QuickAddDefaults {
  kind?: QuickKind;
  date?: ISODate;
  category?: 'pessoal' | 'faculdade' | 'trabalho' | 'outra';
  subjectId?: string;
  listId?: string;
}

interface UI {
  quickAdd: QuickAddDefaults | null;
  openQuickAdd: (d?: QuickAddDefaults) => void;
  closeQuickAdd: () => void;
  taskOpen: { id: string; occurrence?: ISODate } | null;
  openTask: (id: string, occurrence?: ISODate) => void;
  closeTask: () => void;
  reschedule: TaskInstance | null;
  openReschedule: (i: TaskInstance) => void;
  closeReschedule: () => void;
  searchOpen: boolean;
  setSearchOpen: (v: boolean) => void;
}

const Ctx = createContext<UI | null>(null);

export function UIProvider({ children }: { children: ReactNode }) {
  const [quickAdd, setQuickAdd] = useState<QuickAddDefaults | null>(null);
  const [taskOpen, setTaskOpen] = useState<UI['taskOpen']>(null);
  const [reschedule, setReschedule] = useState<TaskInstance | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const openQuickAdd = useCallback((d: QuickAddDefaults = {}) => setQuickAdd(d), []);
  const closeQuickAdd = useCallback(() => setQuickAdd(null), []);
  const openTask = useCallback((id: string, occurrence?: ISODate) => setTaskOpen({ id, occurrence }), []);
  const closeTask = useCallback(() => setTaskOpen(null), []);
  const openReschedule = useCallback((i: TaskInstance) => setReschedule(i), []);
  const closeReschedule = useCallback(() => setReschedule(null), []);
  const value = useMemo(
    () => ({ quickAdd, openQuickAdd, closeQuickAdd, taskOpen, openTask, closeTask, reschedule, openReschedule, closeReschedule, searchOpen, setSearchOpen }),
    [quickAdd, openQuickAdd, closeQuickAdd, taskOpen, openTask, closeTask, reschedule, openReschedule, closeReschedule, searchOpen],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUI() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useUI fora do UIProvider');
  return c;
}
