import type { Rec } from '../core/model';

/** Banco do aparelho (IndexedDB). Cada conta tem o seu; `outbox` guarda o que ainda falta enviar para a nuvem. */
const req = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const finished = (tx: IDBTransaction) => new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = () => no(tx.error); tx.onabort = () => no(tx.error); });
const nameOf = (scope: string) => `juki2027:${scope}`;

export class Local {
  private constructor(private idb: IDBDatabase, readonly scope: string) {}
  static async open(scope: string): Promise<Local> {
    const r = indexedDB.open(nameOf(scope), 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('records', { keyPath: 'id' });
      r.result.createObjectStore('outbox');
      r.result.createObjectStore('meta');
    };
    const local = new Local(await req(r), scope);
    local.idb.onversionchange = () => local.close();
    return local;
  }
  close() { this.idb.close(); }
  static destroy(scope: string): Promise<void> {
    return new Promise((ok, no) => {
      const r = indexedDB.deleteDatabase(nameOf(scope));
      r.onsuccess = () => ok();
      r.onerror = () => no(r.error);
    });
  }
  load(): Promise<Rec[]> { return req(this.idb.transaction('records').objectStore('records').getAll()); }
  /** `fromCloud` evita devolver para a nuvem o que acabou de vir dela. */
  async save(recs: Rec[], fromCloud = false): Promise<void> {
    const tx = this.idb.transaction(['records', 'outbox'], 'readwrite');
    for (const r of recs) {
      tx.objectStore('records').put(r);
      if (!fromCloud) tx.objectStore('outbox').put(r.updatedAt, r.id);
    }
    await finished(tx);
  }
  async pending(): Promise<Rec[]> {
    const tx = this.idb.transaction(['records', 'outbox']);
    const ids = await req(tx.objectStore('outbox').getAllKeys());
    const recs = await Promise.all(ids.map((id) => req(tx.objectStore('records').get(id))));
    return recs.filter((r) => !!r) as Rec[];
  }
  /** Só tira da fila se o registro não mudou enquanto era enviado. */
  async sent(recs: Rec[]): Promise<void> {
    const tx = this.idb.transaction('outbox', 'readwrite');
    const box = tx.objectStore('outbox');
    for (const r of recs) if ((await req(box.get(r.id))) === r.updatedAt) box.delete(r.id);
    await finished(tx);
  }
  async meta<T>(key: string): Promise<T | undefined> { return req(this.idb.transaction('meta').objectStore('meta').get(key)); }
  /** Apaga os guardados que começam com `prefix`. */
  async dropMeta(prefix: string): Promise<void> {
    const tx = this.idb.transaction('meta', 'readwrite');
    tx.objectStore('meta').delete(IDBKeyRange.bound(prefix, `${prefix}\uffff`));
    await finished(tx);
  }
  async setMeta(key: string, value: unknown): Promise<void> {
    const tx = this.idb.transaction('meta', 'readwrite');
    tx.objectStore('meta').put(value, key);
    await finished(tx);
  }
}
