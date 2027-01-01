import type { AuthChangeEvent, RealtimeChannel, Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { makeCtx, type Change, type Ctx } from '../core/actions';
import { lastTouch } from '../core/items';
import { daysBetween, toDay } from '../core/dates';
import { settingsOf, type Db, type Rec } from '../core/model';
import { gothic } from '../core/themes';
import { undoChange } from '../core/undo';
import { cloud, remoteOf } from '../data/cloud';
import { Local } from '../data/local';
import { refresh, Scheduler } from '../data/push';
import { sync } from '../data/sync';
import { Us } from './us';

export type SyncState = 'local' | 'synced' | 'syncing' | 'offline';
export interface Toast { id: number; text: string; undo?: () => void }
interface Snapshot { db: Db; toast?: Toast; sync: SyncState; /** Já tentou buscar na nuvem ao menos uma vez. */ ready: boolean; away: number }

export class Store {
  private snap: Snapshot;
  private listeners = new Set<() => void>();
  private channel?: BroadcastChannel;
  private timer?: number;
  private live?: RealtimeChannel;
  private running?: Promise<void>;
  private toasts = 0;
  private reminders = new Scheduler();
  readonly us = new Us(this);

  private constructor(readonly local: Local, recs: Rec[], readonly guest: boolean) {
    const db = new Map(recs.map((r) => [r.id, r]));
    const last = lastTouch(db);
    this.snap = { db, sync: this.online ? 'syncing' : 'local', ready: !this.online, away: last ? daysBetween(toDay(new Date(last)), toDay(new Date())) : 0 };
    if ('BroadcastChannel' in globalThis) {
      this.channel = new BroadcastChannel(`juki2027:${local.scope}`);
      this.channel.onmessage = (e: MessageEvent<Rec[]>) => this.apply(e.data);
    }
  }
  static async open(scope: string, guest = false): Promise<Store> {
    const local = await Local.open(scope);
    const store = new Store(local, await local.load(), guest);
    await store.us.load();
    if (store.online) {
      void store.syncNow().then(() => store.us.sync());
      refresh().catch(() => undefined);
      window.addEventListener('focus', store.later);
      window.addEventListener('online', store.later);
      document.addEventListener('visibilitychange', store.back);
      store.timer = window.setInterval(store.later, 60_000);
      // Aviso de mudança feita em outro aparelho (ou no Lume). Os dados vêm pela sincronização normal;
      // a segunda chamada pega o que chegar enquanto a primeira ainda está rodando.
      const catchUp = () => { void store.syncNow().then(() => store.syncNow()); };
      store.live = cloud!.channel('records-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'records' }, catchUp)
        .subscribe((status) => { if (status === 'SUBSCRIBED') catchUp(); });
    }
    return store;
  }
  close() {
    this.channel?.close();
    window.removeEventListener('focus', this.later);
    window.removeEventListener('online', this.later);
    document.removeEventListener('visibilitychange', this.back);
    this.us.close();
    window.clearInterval(this.timer);
    if (this.live) void cloud!.removeChannel(this.live);
    this.local.close();
  }
  get online() { return !!cloud && this.local.scope !== 'local'; }
  get db() { return this.snap.db; }
  snapshot = () => this.snap;
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  private set(patch: Partial<Snapshot>) { this.snap = { ...this.snap, ...patch }; this.listeners.forEach((f) => f()); }
  private apply(recs: Rec[]) {
    if (!recs.length) return;
    const db = new Map(this.snap.db);
    for (const r of recs) db.set(r.id, r);
    this.set({ db });
  }
  /** No celular, voltar para o app nem sempre conta como foco. */
  private back = () => { if (!document.hidden) this.later(); };
  later = () => { void this.syncNow(); void this.us.sync(); };

  /** Única porta de escrita: calcula a mudança, mostra na hora, salva e oferece desfazer. */
  run(make: (db: Db, c: Ctx) => Change, message?: string): Change {
    const before = this.snap.db;
    const change = this.commit(make(before, makeCtx()));
    if (message && change.length) this.say(message, () => { this.commit(undoChange(before, this.snap.db, makeCtx(), change)); this.dismiss(); });
    return change;
  }
  private commit(recs: Change): Change {
    // Gravar nada marcava outra sincronização, que gravava nada de novo, sem parar.
    if (!recs.length) return recs;
    // Relógios iguais ou atrasados não podem fazer uma edição nova perder para a antiga.
    const stamped = recs.map((r) => {
      const old = this.snap.db.get(r.id)?.updatedAt;
      const now = new Date().toISOString();
      return { ...r, updatedAt: old && old >= now ? new Date(Date.parse(old) + 1).toISOString() : now };
    });
    this.apply(stamped);
    this.local.save(stamped).then(() => {
      this.channel?.postMessage(stamped);
      if (this.online) window.setTimeout(this.later, 800);
    }, () => this.say('Não consegui salvar neste aparelho. Verifique o espaço livre e tente de novo.'));
    return stamped;
  }
  /** Registros vindos de backup ou de outro banco: mantêm a data original. */
  async bring(recs: Rec[]) { await this.local.save(recs); this.apply(recs); if (this.online) void this.syncNow(); }
  say(text: string, undo?: () => void) { this.set({ toast: { id: ++this.toasts, text, undo } }); }
  dismiss = () => this.set({ toast: undefined });
  welcomeBack = () => this.set({ away: 0 });

  syncNow(): Promise<void> {
    if (!this.online) return Promise.resolve();
    this.running ??= (async () => {
      this.set({ sync: 'syncing' });
      try {
        this.apply(await sync(this.local, remoteOf(cloud!), (id) => this.snap.db.get(id)));
        this.set({ sync: 'synced' });
        // Só depois de sincronizar: assim a lista nunca sai de dados antigos. Sem ela, o app segue normal.
        await this.reminders.upload(this.snap.db).catch(() => undefined);
      } catch { this.set({ sync: 'offline' }); }
      this.set({ ready: true });
      this.running = undefined;
    })();
    return this.running;
  }
}

const Ctxt = createContext<Store | null>(null);
export const useStore = () => useContext(Ctxt)!;
export const useSnap = () => { const s = useStore(); return useSyncExternalStore(s.subscribe, s.snapshot); };
export const useDb = () => useSnap().db;
/** A conta de quem chegou por convite é sempre preta e vermelha. */
export const useSettings = () => { const s = settingsOf(useDb()); return useStore().guest ? gothic(s) : s; };

/** Hora atual, atualizada a cada meio minuto para virar o dia sozinha. */
export function useNow() {
  const [now, set] = useState(() => new Date());
  useEffect(() => {
    const tick = () => set(new Date());
    const t = window.setInterval(tick, 30_000);
    window.addEventListener('focus', tick);
    return () => { window.clearInterval(t); window.removeEventListener('focus', tick); };
  }, []);
  const { today, time } = makeCtx(now);
  return { today, time };
}

export type Account = { state: 'loading' } | { state: 'out' } | { state: 'recover' } | { state: 'in'; scope: string; email?: string; guest?: boolean };
const LOCAL_ONLY = 'juki2027:so-aparelho';
const flag = { get: () => { try { return localStorage.getItem(LOCAL_ONLY) === '1'; } catch { return false; } }, set: (v: boolean) => { try { if (v) localStorage.setItem(LOCAL_ONLY, '1'); else localStorage.removeItem(LOCAL_ONLY); } catch { /* sem armazenamento */ } } };

export function useAccount() {
  const [account, set] = useState<Account>(() => (cloud ? { state: 'loading' } : { state: 'in', scope: 'local' }));
  useEffect(() => {
    if (!cloud) return;
    const from = (event: AuthChangeEvent | 'start', session: Session | null) => {
      if (event === 'PASSWORD_RECOVERY') return set({ state: 'recover' });
      set((old) => {
        if (old.state === 'recover' && event !== 'USER_UPDATED') return old;
        const guest = session?.user.app_metadata?.look === 'gotico';
        if (session) return old.state === 'in' && old.scope === session.user.id && !!old.guest === guest ? old : { state: 'in', scope: session.user.id, email: session.user.email, guest };
        return flag.get() ? { state: 'in', scope: 'local' } : { state: 'out' };
      });
    };
    const { data } = cloud.auth.onAuthStateChange((event, session) => from(event, session));
    // A marca da conta fica guardada no login. Se ela mudou no servidor, renova sem pedir a senha de novo.
    const sb = cloud;
    void (async () => {
      const kept = (await sb.auth.getSession()).data.session?.user;
      const fresh = kept && (await sb.auth.getUser()).data.user;
      if (fresh && fresh.id === kept.id && fresh.app_metadata?.look !== kept.app_metadata?.look) await sb.auth.refreshSession();
    })().catch(() => undefined);
    return () => data.subscription.unsubscribe();
  }, []);
  return {
    account,
    stayLocal: () => { flag.set(true); set({ state: 'in', scope: 'local' }); },
    goLogin: () => { flag.set(false); set({ state: 'out' }); },
  };
}

export function StoreProvider({ scope, guest, wait, children }: { scope: string; guest?: boolean; wait: ReactNode; children: ReactNode }) {
  const [store, set] = useState<Store>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    let alive = true;
    let opened: Store | undefined;
    (async () => {
      opened = await Store.open(scope, guest);
      if (!alive) return opened.close();
      if (scope !== 'local') await adoptLocal(opened);
      if (alive) set(opened);
    })().catch(() => alive && fail(true));
    return () => { alive = false; opened?.close(); set(undefined); };
  }, [scope, guest]);
  if (failed) return <p className="lone">Este navegador não deixou abrir o armazenamento. Saia da janela anônima e tente de novo.</p>;
  return store ? <Ctxt.Provider value={store}>{children}</Ctxt.Provider> : <>{wait}</>;
}
/** O que foi criado antes do login vem junto para a conta, uma vez só. */
async function adoptLocal(store: Store) {
  const old = await Local.open('local');
  const recs = await old.load();
  old.close();
  if (!recs.length) return;
  await store.syncNow();
  if (store.snapshot().sync !== 'synced') return;
  await store.bring(recs.filter((r) => { const mine = store.db.get(r.id); return !mine || r.updatedAt > mine.updatedAt; }));
  await Local.destroy('local');
}
