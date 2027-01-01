import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { catchUp, fuse, latest, live, playingNow, type Heard, type Listen, type Play, type Shelf } from '../core/listens';
import { useStore, type Store } from './store';
import { playsOf } from './us';

/** Um lado do us: o que já chegou de cada serviço. Cada parte aparece assim que chega, e fica guardada para a próxima visita. */
interface Side { now: Heard[]; plays: Play[]; /** Quantos dias de `plays` já foram lidos. */ span: number; shelf?: Shelf }
export interface Hearing { /** As cinco últimas. */ tracks: Heard[]; /** O histórico; sem ele, nada chegou ainda. */ list?: Listen[]; waiting: boolean; error?: 'missing' | 'busy' }
const NOTHING: Side = { now: [], plays: [], span: 0 }, EMPTY: Hearing = { tracks: [], waiting: false };

class Ear {
  private side = NOTHING;
  private opened?: Promise<void>;
  private busy = false;
  private asked = 0;
  private error?: 'missing' | 'busy';
  private answered = false;
  private subs = new Set<() => void>();
  view: Hearing = { tracks: [], waiting: true };
  constructor(private store: Store, private mine: boolean, readonly user?: string, readonly lastfm?: string) {}
  private get key() { return `us:ouvi:${this.mine ? 'm' : 't'}`; }
  private get who() { return `${this.user ?? ''}|${this.lastfm ?? ''}`; }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  snapshot = () => this.view;
  private show(part: Partial<Side> = {}) {
    this.side = { ...this.side, ...part };
    const { now, plays, shelf } = this.side, any = !!shelf || plays.length > 0;
    const tracks = latest(now, plays, shelf?.list ?? [], this.user ?? this.lastfm ?? '', this.lastfm);
    this.view = { tracks, list: any ? fuse(shelf?.list ?? [], plays) : undefined, waiting: !this.answered, error: this.error };
    this.subs.forEach((f) => f());
  }
  private open() {
    return this.opened ??= (async () => {
      const old = await this.store.local.meta<Side & { who: string }>(this.key).catch(() => undefined);
      // "Tocando agora" guardado já passou.
      if (old?.who === this.who) this.show({ ...old, now: old.now.filter((h) => !h.now) });
    })();
  }
  /** `days`: até onde o histórico precisa ir. */
  async load(days: number) {
    await this.open();
    const wide = days > (this.side.span || 0) || (!!this.user && days > (this.side.shelf?.days ?? 0));
    if (this.busy) { if (wide) window.setTimeout(() => void this.load(days), 500); return; }
    if (!wide && Date.now() - this.asked < 20_000) return;
    this.busy = true; this.asked = Date.now();
    const { shelf, span } = this.side, more = days > span;
    await Promise.all([
      (this.lastfm ? live(this.lastfm) : playingNow(this.user!)).then((now) => this.show({ now })),
      this.lastfm && playsOf(more ? days : 2).then((l) => {
        if (!l) return;
        const fresh = l.filter((p) => p.mine === this.mine), from = new Date(Date.now() - 2 * 86_400_000).toISOString();
        this.show({ plays: more ? fresh : [...fresh, ...this.side.plays.filter((p) => Date.parse(p.at) < Date.parse(from))], span: Math.max(span, days) });
      }),
      this.user && (!shelf || days > shelf.days || Date.now() - shelf.at > 240_000) && catchUp(this.user, days, shelf).then((s) => { this.error = undefined; this.show({ shelf: s }); }, (e: Error) => { this.error = e.message === '404' ? 'missing' : 'busy'; }),
    ]);
    this.busy = false; this.answered = true;
    this.show();
    void this.store.local.setMeta(this.key, { ...this.side, who: this.who }).catch(() => undefined);
  }
}
const ears = new WeakMap<Store, Map<boolean, Ear>>();
function earOf(store: Store, mine: boolean, user?: string, lastfm?: string): Ear {
  const all = ears.get(store) ?? new Map<boolean, Ear>();
  ears.set(store, all);
  let e = all.get(mine);
  if (!e || e.user !== user || e.lastfm !== lastfm) all.set(mine, e = new Ear(store, mine, user, lastfm));
  return e;
}
/** O que um dos dois ouviu. Atualiza a cada minuto enquanto a página está aberta. */
export function useHearing(mine: boolean, user: string | undefined, lastfm: string | undefined, days: number): Hearing {
  const store = useStore(), on = !!(user || lastfm);
  const ear = useMemo(() => (on ? earOf(store, mine, user, lastfm) : undefined), [store, mine, user, lastfm, on]);
  useEffect(() => {
    if (!ear) return;
    const load = () => { if (!document.hidden) void ear.load(days); };
    load();
    const t = window.setInterval(load, 60_000);
    document.addEventListener('visibilitychange', load);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', load); };
  }, [ear, days]);
  return useSyncExternalStore(ear?.subscribe ?? idle, ear?.snapshot ?? blank);
}
const idle = () => () => undefined, blank = () => EMPTY;
