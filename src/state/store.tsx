import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppData, Settings } from '@/types';
import { dataRepo } from '@/services';
import { loadSettings, saveSettings } from '@/services/preferences';
import { seedData, DATA_VERSION } from '@/data/seed';
import { uid } from '@/lib/id';

export interface Toast { id: string; text: string; undo?: () => void; tone?: 'ok' | 'erro' | 'info' }

interface UpdateOpts {
  /** Mostra "Desfazer" com este texto */
  undo?: string;
  /** Mensagem simples, sem desfazer */
  toast?: string;
}

interface Store {
  ready: boolean;
  data: AppData;
  settings: Settings;
  setSettings: (patch: Partial<Settings> | ((s: Settings) => Settings)) => void;
  update: (fn: (draft: AppData) => void, opts?: UpdateOpts) => void;
  replaceData: (data: AppData) => void;
  toasts: Toast[];
  notify: (text: string, tone?: Toast['tone']) => void;
  dismissToast: (id: string) => void;
  saveError: string | null;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<AppData>(() => seedData());
  const [settings, setSettingsState] = useState<Settings>(() => loadSettings());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const saveTimer = useRef<number | undefined>(undefined);

  // carregar dados persistidos
  useEffect(() => {
    let alive = true;
    dataRepo
      .load()
      .then((stored) => {
        if (!alive) return;
        if (stored && stored.version === DATA_VERSION) setData(stored);
        else dataRepo.save(dataRef.current).catch(() => undefined);
        setReady(true);
      })
      .catch(() => {
        setSaveError('Não foi possível acessar o armazenamento local deste navegador. Os dados podem não ser salvos.');
        setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const persist = useCallback((next: AppData) => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      dataRepo
        .save(next)
        .then(() => setSaveError(null))
        .catch(() => setSaveError('Não foi possível salvar no armazenamento local. Verifique o espaço disponível.'));
    }, 250);
  }, []);

  // garantir gravação ao sair
  useEffect(() => {
    const flush = () => {
      window.clearTimeout(saveTimer.current);
      dataRepo.save(dataRef.current).catch(() => undefined);
    };
    const onVis = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const dismissToast = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const pushToast = useCallback(
    (t: Omit<Toast, 'id'>) => {
      const id = uid();
      setToasts((list) => [...list.slice(-2), { ...t, id }]);
      window.setTimeout(() => dismissToast(id), t.undo ? 7000 : 3500);
    },
    [dismissToast],
  );

  const update = useCallback(
    (fn: (draft: AppData) => void, opts?: UpdateOpts) => {
      const prev = dataRef.current;
      const draft = structuredClone(prev);
      fn(draft);
      dataRef.current = draft;
      setData(draft);
      persist(draft);
      if (opts?.undo) {
        pushToast({
          text: opts.undo,
          undo: () => {
            dataRef.current = prev;
            setData(prev);
            persist(prev);
          },
        });
      } else if (opts?.toast) pushToast({ text: opts.toast, tone: 'ok' });
    },
    [persist, pushToast],
  );

  const replaceData = useCallback(
    (next: AppData) => {
      dataRef.current = next;
      setData(next);
      persist(next);
    },
    [persist],
  );

  const setSettings = useCallback((patch: Partial<Settings> | ((s: Settings) => Settings)) => {
    setSettingsState((s) => {
      const next = typeof patch === 'function' ? patch(s) : { ...s, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const notify = useCallback((text: string, tone: Toast['tone'] = 'info') => pushToast({ text, tone }), [pushToast]);

  const value = useMemo(
    () => ({ ready, data, settings, setSettings, update, replaceData, toasts, notify, dismissToast, saveError }),
    [ready, data, settings, setSettings, update, replaceData, toasts, notify, dismissToast, saveError],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp fora do StoreProvider');
  return ctx;
}
