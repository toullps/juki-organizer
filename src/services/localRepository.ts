// Implementação local: dados e arquivos no IndexedDB deste navegador.
import type { AppData } from '@/types';
import type { DataRepository, FileRepository } from './repository';
import { STORES, idbClear, idbDelete, idbGet, idbKeys, idbPut } from './idb';

const KEY = 'app';

export class LocalDataRepository implements DataRepository {
  async load() {
    return idbGet<AppData>(STORES.state, KEY);
  }
  async save(data: AppData) {
    await idbPut(STORES.state, KEY, data);
  }
  async clear() {
    await idbClear(STORES.state);
  }
}

export class LocalFileRepository implements FileRepository {
  async put(id: string, blob: Blob) {
    await idbPut(STORES.files, id, blob);
  }
  async get(id: string) {
    return idbGet<Blob>(STORES.files, id);
  }
  async remove(id: string) {
    await idbDelete(STORES.files, id);
  }
  async listIds() {
    return (await idbKeys(STORES.files)).map(String);
  }
  async clear() {
    await idbClear(STORES.files);
  }
}
