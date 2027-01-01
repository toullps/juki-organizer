import type { RealtimeChannel } from '@supabase/supabase-js';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { makeCtx, saveSettings } from '../core/actions';
import { settingsOf } from '../core/model';
import { artistsOf, ownList } from '../core/kpop';
import type { Play } from '../core/listens';
import { brl } from '../core/money';
import { photoOk } from '../core/photo';
import { newsOf, type News } from '../core/news';
import { linked, pairing, rowUpkeep, type Pairs } from '../core/lists';
import { EMPTY, merge, planEvents, upkeep, type Data, type Person, type UsKind, type UsRow, type UsSnap } from '../core/us';
import { cloud } from '../data/cloud';
import { useStore, type Store } from './store';

interface Pic { id: string; data: string }
export interface UsView extends UsSnap { offline: boolean }
export type Fresh = News & { id: number };
/** Uma mexida no mesmo lugar só avisa de novo depois deste tempo. */
const CALM = 5 * 60_000;
type Extra = Partial<Pick<UsRow, 'openAt' | 'parent' | 'ep'>>;
const rpc = async (name: string, args?: object) => { const { data, error } = await cloud!.rpc(name, args); if (error) throw error; return data as unknown; };
const noted = new Map<number, { at: number; got: Promise<Play[] | undefined> }>();
/** As músicas que o servidor anotou nos últimos dias. Uma pergunta serve para os dois lados; sem resposta, não devolve nada. */
export function playsOf(days: number): Promise<Play[] | undefined> {
  const old = noted.get(days);
  if (old && Date.now() - old.at < 30_000) return old.got;
  const got = cloud ? rpc('us_plays_since', { since: new Date(Date.now() - days * 86_400_000).toISOString() }).then((x) => x as Play[], () => undefined) : Promise.resolve(undefined);
  noted.set(days, { at: Date.now(), got });
  return got;
}
/** Recusa do banco, e não falta de internet. */
const refused = (e: unknown) => /^(22|23|P0|54)/.test((e as { code?: string }).code ?? '');

/** O us tem fila e cópia próprias: nada dele entra nos registros pessoais. */
export class Us {
  private remote: UsSnap = EMPTY;
  private queue: UsRow[] = [];
  private pics: Pic[] = [];
  private pairs: Pairs = {};
  private view: UsView = { ...EMPTY, offline: false };
  private listeners = new Set<() => void>();
  private running?: Promise<void>;
  private again = false;
  private saving: Promise<unknown> = Promise.resolve();
  private photos = new Map<string, Promise<string | undefined>>();
  private wanted = new Map<string, (d?: string) => void>();
  /** Novidades da outra pessoa, à espera de aparecer na tela. */
  private news: Fresh[] = [];
  private told = new Map<string, number>();
  private based = false;
  private count = 0;
  private live?: RealtimeChannel;
  private ring = false;
  constructor(private store: Store) {}
  close() { if (this.live) void cloud!.removeChannel(this.live); this.live = undefined; }

  fresh = () => this.news;
  seen = (id: number) => { this.news = this.news.filter((n) => n.id !== id); this.listeners.forEach((f) => f()); };
  clear = () => { this.news = []; this.listeners.forEach((f) => f()); };
  /** A primeira busca depois de abrir é só o ponto de partida: avisa o que acontece dali em diante. */
  private notice(was: UsSnap) {
    const now = this.remote, first = !this.based;
    this.based = now.state === 'on';
    if (first || !this.based || now.quiet || was.state !== 'on') return;
    const at = Date.now(), list = newsOf(was.items, now.items, this.store.local.scope, makeCtx().today).filter((n) => !n.soft || at - (this.told.get(n.key) ?? 0) > CALM);
    if (!list.length) return;
    const keys = new Set(list.map((n) => n.key));
    for (const k of keys) this.told.set(k, at);
    this.news = [...this.news.filter((n) => !keys.has(n.key)), ...list.map((n) => ({ ...n, id: ++this.count }))].slice(-30);
  }
  /** Um toque entre os dois aparelhos, sem conteúdo: só diz que há algo para buscar. */
  private listen() {
    const { state, pair } = this.remote;
    if (state !== 'on' || !pair) return this.close();
    if (this.live) return;
    let before = false;
    const line = (this.live = cloud!.channel(`us:${pair}`));
    line.on('broadcast', { event: 'novo' }, () => void this.sync()).subscribe((s) => {
      if (s !== 'SUBSCRIBED') return;
      if (before) void this.sync(); // a conexão caiu e voltou: pega o que passou
      before = true;
      if (this.ring) this.tell();
    });
  }
  private tell() {
    this.ring = this.live?.state !== 'joined';
    if (!this.ring) void this.live!.send({ type: 'broadcast', event: 'novo', payload: {} }).catch(() => undefined);
  }

  snapshot = () => this.view;
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  private show(offline = this.view.offline) { this.view = { ...this.remote, items: merge(this.remote.items, this.queue), offline }; this.listeners.forEach((f) => f()); }
  /** Uma gravação de cada vez, sempre a partir do que está guardado: outra aba pode ter escrito também. */
  private change<T>(key: 'us:queue' | 'us:pics', make: (list: T[]) => T[]) {
    const step = this.saving.then(async () => { await this.store.local.setMeta(key, make((await this.store.local.meta<T[]>(key)) ?? [])); });
    this.saving = step.catch(() => undefined);
    return step;
  }
  async load() {
    if (!this.store.online) return;
    this.remote = (await this.store.local.meta<UsSnap>('us:snap')) ?? EMPTY;
    this.queue = (await this.store.local.meta<UsRow[]>('us:queue')) ?? [];
    this.pics = (await this.store.local.meta<Pic[]>('us:pics')) ?? [];
    this.pairs = (await this.store.local.meta<Pairs>('us:pairs')) ?? {};
    this.show();
  }
  private write(rows: UsRow[]) {
    const ids = new Set(rows.map((r) => r.id)), put = (list: UsRow[]) => [...list.filter((q) => !ids.has(q.id)), ...rows];
    this.queue = put(this.queue);
    this.show();
    this.change<UsRow>('us:queue', put).catch(() => this.store.say('Não consegui salvar neste aparelho. Verifique o espaço livre e tente de novo.'));
    window.setTimeout(() => void this.sync(), 300);
  }
  private stamp(old?: UsRow) { const now = new Date().toISOString(); return old && old.updatedAt >= now ? new Date(Date.parse(old.updatedAt) + 1).toISOString() : now; }
  put(kind: UsKind, data: Data, extra: Extra = {}, id: string = crypto.randomUUID()): UsRow {
    const old = this.view.items.find((i) => i.id === id), at = this.stamp(old);
    const row: UsRow = { mine: true, at, total: 0, ...old, ...extra, id, kind, data: (kind === 'plan' || kind === 'item') && data.list !== 'walk' ? { ...data, who: this.store.local.scope } : data, updatedAt: at, deleted: false };
    this.write([row]);
    return row;
  }
  edit(row: UsRow, data: Partial<Data>, extra: Extra = {}) { return this.put(row.kind, { ...row.data, ...data }, { openAt: row.openAt, parent: row.parent, ep: row.ep, ...extra }, row.id); }
  remove(row: UsRow, message?: string) {
    this.write([{ ...row, updatedAt: this.stamp(row), deleted: true }]);
    if (message) this.store.say(message, () => { this.write([{ ...row, updatedAt: new Date(Date.now() + 1).toISOString(), deleted: false }]); this.store.dismiss(); });
  }
  /** Marca nas listas, e na biblioteca quando é a mesma coisa. */
  mark(row: UsRow, done: boolean) { this.edit(row, { done }); this.match(); }
  /** O que foi marcado em um lugar passa para o outro. */
  match() {
    const { db } = this.store, was = this.pairs, { next, rows } = pairing(db, this.view.items, this.store.local.scope, was);
    if (JSON.stringify(next) !== JSON.stringify(was)) { this.pairs = next; void this.store.local.setMeta('us:pairs', next).catch(() => undefined); }
    for (const r of rows) this.edit(r.row, { done: r.done });
    this.store.run((d, c) => pairing(d, this.view.items, this.store.local.scope, was).change(c));
  }
  addPhoto(data: string): string {
    const pic = { id: crypto.randomUUID(), data };
    this.pics = [...this.pics, pic];
    this.photos.set(pic.id, Promise.resolve(data));
    void this.store.local.setMeta(`us:pic:${pic.id}`, data).catch(() => undefined);
    this.change<Pic>('us:pics', (l) => [...l, pic]).catch(() => undefined);
    return pic.id;
  }
  photo(id: string): Promise<string | undefined> {
    let p = this.photos.get(id);
    if (!p) {
      p = (async () => (await this.store.local.meta<string>(`us:pic:${id}`)) ?? await new Promise<string | undefined>((ok) => { if (!this.wanted.size) window.setTimeout(() => void this.fetchPhotos(), 20); this.wanted.set(id, ok); }))();
      this.photos.set(id, p);
      void p.then((d) => { if (!d) this.photos.delete(id); });
    }
    return p;
  }
  private async fetchPhotos() {
    const all = [...this.wanted];
    this.wanted.clear();
    for (let i = 0; i < all.length; i += 12) {
      const part = all.slice(i, i + 12);
      let got: Pic[] = [];
      try { got = (await rpc('us_photo_get', { ids: part.map(([id]) => id) })) as Pic[]; } catch { /* sem conexão: tenta de novo quando a tela abrir */ }
      for (const [id, ok] of part) {
        const data = got.find((g) => g.id === id)?.data;
        if (data && /^data:image\/(jpeg|png|webp);base64,/.test(data)) { void this.store.local.setMeta(`us:pic:${id}`, data).catch(() => undefined); ok(data); } else ok(undefined);
      }
    }
  }
  async link(action: 'invite' | 'accept' | 'leave'): Promise<boolean> {
    try { await this.tellMe(); await rpc('us_link', { action }); } catch (e) { this.store.say(/vencido/.test(String((e as Error).message)) ? 'Este convite venceu. Peça outro.' : 'Não deu certo agora. Tente de novo com internet.'); return false; }
    if (action === 'leave') await this.forget();
    await this.sync();
    return true;
  }
  async setQuiet(quiet: boolean) {
    try { await rpc('us_me', { person: { quiet } }); } catch { return this.store.say('Não consegui mudar agora. Tente de novo com internet.'); }
    this.store.run((d, c) => saveSettings(d, c, { us: { ...settingsOf(d).us, quietAt: quiet ? new Date().toISOString() : undefined } }));
    await this.sync();
  }
  /** Nome, símbolo, listas de K-pop e horário de silêncio desta conta. Só vai quando muda. */
  private async tellMe() {
    const s = settingsOf(this.store.db);
    const person = { name: s.name.slice(0, 60), symbol: s.charm, ...(ownList(s) || this.store.guest ? { groups: s.kpop?.groups ?? '', utts: s.kpop?.utts ?? '' } : { groups: artistsOf(s).filter((a) => !s.kpop?.off?.includes(a)).join(', ').slice(0, 2000), utts: '' }), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, hush: s.remind.quiet, from: s.remind.from, to: s.remind.to };
    const key = JSON.stringify(person);
    if (key === (await this.store.local.meta<string>('us:me'))) return;
    await rpc('us_me', { person });
    await this.store.local.setMeta('us:me', key);
  }
  private async forget() {
    this.queue = []; this.pics = []; this.pairs = {}; this.photos.clear();
    await this.store.local.setMeta('us:pairs', {});
    await this.change('us:queue', () => []); await this.change('us:pics', () => []);
    await this.store.local.dropMeta('us:pic:');
    await this.store.local.dropMeta('us:ouvi:');
  }
  private async push(rows: UsRow[]) {
    const wire = (r: UsRow) => ({ id: r.id, kind: r.kind, data: r.data, openAt: r.openAt ?? null, parent: r.parent ?? null, ep: r.ep ?? null, updatedAt: r.updatedAt, deleted: !!r.deleted });
    for (let i = 0; i < rows.length; i += 100) {
      const part = rows.slice(i, i + 100);
      try { await rpc('us_push', { items: part.map(wire) }); } catch (e) {
        if (!refused(e) || /ligação/.test(String((e as Error).message))) throw e;
        // Um item recusado não pode prender os outros.
        for (const r of part) try { await rpc('us_push', { items: [wire(r)] }); } catch (x) { if (!refused(x)) throw x; }
      }
    }
  }
  sync = (): Promise<void> => {
    if (!this.store.online) return Promise.resolve();
    if (this.running) { this.again = true; return this.running; }
    this.running = (async () => {
      try {
        if (this.store.snapshot().ready && this.remote.state !== 'none') await this.tellMe();
        const rows = this.queue, pics = this.pics;
        if (this.remote.state === 'on') {
          try {
            for (const p of pics) try { await rpc('us_photo_put', { photo: p.id, content: p.data }); } catch (e) { if (!refused(e) || /ligação/.test(String((e as Error).message))) throw e; }
            if (rows.length) { await this.push(rows); this.tell(); }
          } catch (e) { if (!refused(e)) throw e; }
        }
        const got = (await rpc('us_pull')) as Partial<UsSnap>, was = this.remote;
        this.remote = { ...EMPTY, ...got } as UsSnap;
        this.notice(was);
        this.listen();
        await this.store.local.setMeta('us:snap', this.remote);
        if (this.remote.state !== 'on') { if (this.queue.length || this.pics.length || this.photos.size) await this.forget(); }
        else {
          const sent = new Map(rows.map((r) => [r.id, r.updatedAt])), done = new Set(pics.map((p) => p.id));
          const left = (l: UsRow[]) => l.filter((q) => sent.get(q.id) !== q.updatedAt);
          this.queue = left(this.queue);
          this.pics = this.pics.filter((p) => !done.has(p.id));
          if (sent.size) await this.change<UsRow>('us:queue', left);
          if (done.size) await this.change<Pic>('us:pics', (l) => l.filter((p) => !done.has(p.id)));
        }
        this.show(false);
        this.after();
      } catch { this.show(true); }
      this.running = undefined;
      if (this.again) { this.again = false; window.setTimeout(() => void this.sync(), 200); }
    })();
    return this.running;
  };
  /** A foto do que está aberto acompanha a da Wishlist e a da biblioteca, mesmo posta ou trocada depois. */
  private async freshPhotos() {
    const { db } = this.store, me = this.store.local.scope, mine = this.view.items.filter((i) => i.mine);
    const list = [...mine.filter((i) => i.kind === 'wish').map((i) => [i.id, db.get(i.id.slice(5))] as const), ...linked(db, mine, me).map((x) => [x.row.id, x.media] as const)];
    for (const [id, w] of list) {
      const had = this.view.items.find((i) => i.id === id)?.data.photo;
      if ((w?.kind !== 'wish' && w?.kind !== 'media') || w.deletedAt || !photoOk(w.image)) continue;
      const old = had && await this.photo(had);
      if (had && (!old || old === w.image)) continue; // sem a foto antiga para comparar, não mexe
      const row = this.view.items.find((i) => i.id === id);
      if (row && row.data.photo === had) this.edit(row, { photo: this.addPhoto(w.image) });
    }
  }
  private after() {
    if (!this.store.snapshot().ready) return;
    if (this.view.state !== 'none' && !settingsOf(this.store.db).us?.on) this.store.run((d, c) => saveSettings(d, c, { us: { ...settingsOf(d).us, on: true } }));
    if (this.view.state !== 'on') return;
    const { put, drop } = upkeep(this.store.db, this.view.items, this.store.local.scope, settingsOf(this.store.db).us ?? {}, makeCtx().today, (w) => (w.cents ? brl(w.cents) : w.abroad));
    for (const p of put) this.put(p.kind, p.data, { parent: p.parent, ep: p.ep }, p.id);
    for (const d of drop) this.remove(d);
    const lists = rowUpkeep(this.store.db, this.view.items, this.store.local.scope);
    for (const p of lists.put) this.edit(p.row, p.data);
    for (const d of lists.drop) this.remove(d);
    this.match();
    void this.freshPhotos();
    if (planEvents(this.store.db, makeCtx(), this.view.items).length) this.store.run((d, c) => planEvents(d, c, this.view.items));
  }
}
export function useUs(): UsView & { us: Us; name: string; other?: Person | null } {
  const { us } = useStore();
  const view = useSyncExternalStore(us.subscribe, us.snapshot);
  return { ...view, us, name: view.other?.name || 'a outra conta' };
}
/** O que mostrar agora, do mais antigo para o mais novo. */
export function useNews(): { news: Fresh[]; us: Us } {
  const { us } = useStore();
  return { news: useSyncExternalStore(us.subscribe, us.fresh), us };
}
export function useUsPhoto(id?: string): string | undefined {
  const { us } = useStore();
  const [data, set] = useState<string>();
  useEffect(() => { let on = true; set(undefined); if (id) void us.photo(id).then((d) => on && set(d)); return () => { on = false; }; }, [us, id]);
  return data;
}
export const fits = photoOk;
