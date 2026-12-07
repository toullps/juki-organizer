import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppData, Settings } from '@/types';
import { dataRepo } from '@/services';
import { LocalFileRepository } from '@/services/localRepository';
import { ConflictError, OfflineError, fetchRemote, fetchRemoteRev, pushRemote, readMeta, writeMeta, type RemoteState } from '@/services/cloud';
import { loadSettings, saveSettings } from '@/services/preferences';
import { seedData, emptyData, DATA_VERSION } from '@/data/seed';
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
  sync: SyncInfo;
  chooseStart: (choice: 'vazio' | 'este-aparelho' | 'exemplos') => void;
  resolveConflict: (keep: 'nuvem' | 'este-aparelho') => Promise<void>;
  syncNow: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

export type SyncStatus = 'local' | 'carregando' | 'salvando' | 'salvo' | 'offline' | 'conflito' | 'erro' | 'primeiro-acesso';

export interface SyncInfo {
  enabled: boolean;
  status: SyncStatus;
  email?: string;
  lastSyncedAt?: string;
  /** Primeiro acesso: a conta ainda não tem dados na nuvem. */
  firstRun: { hasLocal: boolean; localIsDemo: boolean } | null;
}

export interface StoreProps { children: ReactNode; userId?: string; email?: string }

export function StoreProvider({ children, userId, email }: StoreProps) {
  const cloud = !!userId;
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<AppData>(() => (cloud ? emptyData() : seedData()));
  const [settings, setSettingsState] = useState<Settings>(() => loadSettings());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [sync, setSync] = useState<SyncInfo>({ enabled: cloud, status: cloud ? 'carregando' : 'local', email, firstRun: null });
  const dataRef = useRef(data);
  dataRef.current = data;
  const saveTimer = useRef<number | undefined>(undefined);
  const pushTimer = useRef<number | undefined>(undefined);
  const initialized = useRef(false);
  const pushing = useRef(false);
  const pushAgain = useRef(false);
  const conflict = useRef(false);
  const localCandidate = useRef<AppData | undefined>(undefined);

  const setStatus = useCallback((status: SyncStatus, extra?: Partial<SyncInfo>) => setSync((s) => ({ ...s, status, ...extra })), []);

  const saveLocal = useCallback((next: AppData) => {
    return dataRepo
      .save(next)
      .then(() => setSaveError(null))
      .catch(() => setSaveError('Não foi possível salvar no armazenamento deste aparelho. Verifique o espaço disponível.'));
  }, []);

  /** Aplica dados vindos da nuvem sem reenviar. */
  const adoptRemote = useCallback((remote: RemoteState) => {
    dataRef.current = remote.data;
    setData(remote.data);
    saveLocal(remote.data);
    writeMeta({ userId: userId!, rev: remote.rev, dirty: false });
    setStatus('salvo', { lastSyncedAt: new Date().toISOString() });
  }, [saveLocal, setStatus, userId]);

  const pushNow = useCallback(async (force = false) => {
    if (!cloud || !initialized.current) return;
    if (conflict.current && !force) return;
    if (pushing.current) { pushAgain.current = true; return; }
    const meta = readMeta();
    if (!meta || meta.userId !== userId) return;
    if (!meta.dirty && !force) return;
    pushing.current = true;
    pushAgain.current = false;
    const snapshot = dataRef.current;
    setStatus('salvando');
    try {
      const rev = await pushRemote(snapshot, meta.rev, force);
      const changed = dataRef.current !== snapshot;
      writeMeta({ userId: userId!, rev, dirty: changed });
      conflict.current = false;
      setStatus('salvo', { lastSyncedAt: new Date().toISOString() });
      if (changed) pushAgain.current = true;
    } catch (e) {
      if (e instanceof ConflictError) { conflict.current = true; setStatus('conflito'); }
      else if (e instanceof OfflineError) setStatus('offline');
      else { console.error(e); setStatus('erro'); }
    } finally {
      pushing.current = false;
      if (pushAgain.current && !conflict.current) { pushAgain.current = false; window.clearTimeout(pushTimer.current); pushTimer.current = window.setTimeout(() => pushNow(), 400); }
    }
  }, [cloud, setStatus, userId]);

  const markDirty = useCallback(() => {
    if (!cloud || !initialized.current) return;
    const meta = readMeta();
    writeMeta({ userId: userId!, rev: meta?.userId === userId ? meta.rev : 0, dirty: true });
    window.clearTimeout(pushTimer.current);
    pushTimer.current = window.setTimeout(() => pushNow(), 1200);
  }, [cloud, pushNow, userId]);

  // carregar dados (local e, com conta, da nuvem)
  useEffect(() => {
    let alive = true;
    (async () => {
      let local: AppData | undefined;
      try {
        const stored = await dataRepo.load();
        if (stored && stored.version === DATA_VERSION) local = stored;
      } catch {
        setSaveError('Não foi possível acessar o armazenamento deste aparelho. Os dados podem não ser salvos aqui.');
      }
      if (!alive) return;

      if (!cloud) {
        if (local) setData(local);
        else saveLocal(dataRef.current);
        initialized.current = true;
        setReady(true);
        return;
      }

      const meta = readMeta();
      const localIsOurs = !!local && meta?.userId === userId;
      try {
        const remote = await fetchRemote();
        if (!alive) return;
        if (!remote) {
          if (localIsOurs) {
            dataRef.current = local!;
            setData(local!);
            initialized.current = true;
            writeMeta({ userId: userId!, rev: 0, dirty: true });
            setReady(true);
            pushNow();
          } else {
            localCandidate.current = local;
            setStatus('primeiro-acesso', { firstRun: { hasLocal: !!local, localIsDemo: !local || !!local.hasDemoData } });
          }
          return;
        }
        initialized.current = true;
        if (localIsOurs && meta!.dirty) {
          dataRef.current = local!;
          setData(local!);
          setReady(true);
          if (remote.rev === meta!.rev) pushNow();
          else { conflict.current = true; setStatus('conflito'); }
        } else {
          adoptRemote(remote);
          setReady(true);
        }
      } catch (e) {
        if (!alive) return;
        initialized.current = true;
        if (localIsOurs) {
          dataRef.current = local!;
          setData(local!);
        } else {
          const empty = emptyData();
          dataRef.current = empty;
          setData(empty);
          writeMeta({ userId: userId!, rev: 0, dirty: false });
        }
        setStatus(e instanceof OfflineError ? 'offline' : 'erro');
        setReady(true);
      }
    })();
    return () => { alive = false; };
  }, [adoptRemote, cloud, pushNow, saveLocal, setStatus, userId]);

  /** Primeiro acesso: escolher com o que a conta começa. */
  const chooseStart = useCallback((choice: 'vazio' | 'este-aparelho' | 'exemplos') => {
    const start = choice === 'este-aparelho' && localCandidate.current ? localCandidate.current : choice === 'exemplos' ? seedData() : emptyData();
    if (choice !== 'este-aparelho') new LocalFileRepository().clear().catch(() => undefined);
    dataRef.current = start;
    setData(start);
    saveLocal(start);
    initialized.current = true;
    writeMeta({ userId: userId!, rev: 0, dirty: true });
    setSync((s) => ({ ...s, firstRun: null }));
    setReady(true);
    pushNow();
  }, [pushNow, saveLocal, userId]);

  /** Resolver conflito entre aparelhos. */
  const resolveConflict = useCallback(async (keep: 'nuvem' | 'este-aparelho') => {
    if (keep === 'este-aparelho') { conflict.current = false; await pushNow(true); return; }
    try {
      const remote = await fetchRemote();
      conflict.current = false;
      if (remote) adoptRemote(remote);
    } catch { setStatus('offline'); }
  }, [adoptRemote, pushNow, setStatus]);

  const persist = useCallback((next: AppData) => {
    if (!initialized.current) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => saveLocal(next), 250);
    markDirty();
  }, [markDirty, saveLocal]);

  // gravar ao sair, reenviar quando a internet volta, buscar novidades ao voltar para o app
  useEffect(() => {
    const flush = () => {
      if (!initialized.current) return;
      window.clearTimeout(saveTimer.current);
      dataRepo.save(dataRef.current).catch(() => undefined);
      if (cloud) { window.clearTimeout(pushTimer.current); pushNow(); }
    };
    const refresh = async () => {
      if (!cloud || !initialized.current || conflict.current || pushing.current) return;
      const meta = readMeta();
      if (!meta || meta.userId !== userId) return;
      if (meta.dirty) { pushNow(); return; }
      try {
        const rev = await fetchRemoteRev();
        if (rev !== null && rev > meta.rev) {
          const remote = await fetchRemote();
          const latest = readMeta();
          if (remote && latest && !latest.dirty) adoptRemote(remote);
        } else setStatus('salvo');
      } catch { /* sem internet: tenta depois */ }
    };
    const onVis = () => (document.visibilityState === 'hidden' ? flush() : refresh());
    const onOnline = () => refresh();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onOnline);
    const timer = cloud ? window.setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 60_000) : undefined;
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onOnline);
      window.clearInterval(timer);
    };
  }, [adoptRemote, cloud, pushNow, setStatus, userId]);

  const syncNow = useCallback(() => {
    const meta = readMeta();
    if (meta && meta.userId === userId) writeMeta({ ...meta, dirty: true });
    return pushNow();
  }, [pushNow, userId]);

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
    () => ({ ready, data, settings, setSettings, update, replaceData, toasts, notify, dismissToast, saveError, sync, chooseStart, resolveConflict, syncNow }),
    [ready, data, settings, setSettings, update, replaceData, toasts, notify, dismissToast, saveError, sync, chooseStart, resolveConflict, syncNow],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp fora do StoreProvider');
  return ctx;
}
