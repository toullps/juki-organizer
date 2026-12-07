// Arquivos na nuvem (Supabase Storage), com cópia no IndexedDB para abrir offline.
// Caminho no bucket: <user_id>/<id do arquivo>. Envios que falham offline ficam
// numa fila e são reenviados quando a internet volta.
import type { FileRepository } from './repository';
import { LocalFileRepository } from './localRepository';
import { supabase, FILES_BUCKET } from './supabase';

const PENDING_KEY = 'juki:pendingUploads';
const pending = (): string[] => { try { return JSON.parse(localStorage.getItem(PENDING_KEY) || '[]'); } catch { return []; } };
const setPending = (ids: string[]) => localStorage.setItem(PENDING_KEY, JSON.stringify([...new Set(ids)]));

export class CloudFileRepository implements FileRepository {
  private local = new LocalFileRepository();
  constructor(private userId: string) {}

  private path(id: string) { return `${this.userId}/${id}`; }
  private get bucket() { return supabase!.storage.from(FILES_BUCKET); }

  private async upload(id: string, blob: Blob) {
    const { error } = await this.bucket.upload(this.path(id), blob, { upsert: true, contentType: blob.type || 'application/octet-stream' });
    if (error) throw error;
  }

  async put(id: string, blob: Blob) {
    await this.local.put(id, blob);
    try { await this.upload(id, blob); }
    catch { setPending([...pending(), id]); }
  }

  async get(id: string) {
    const cached = await this.local.get(id);
    if (cached) return cached;
    const { data, error } = await this.bucket.download(this.path(id));
    if (error || !data) return undefined;
    await this.local.put(id, data).catch(() => undefined);
    return data;
  }

  async remove(id: string) {
    await this.local.remove(id);
    setPending(pending().filter((x) => x !== id));
    await this.bucket.remove([this.path(id)]).catch(() => undefined);
  }

  async listIds() { return this.local.listIds(); }

  async clear() {
    await this.local.clear();
    setPending([]);
    for (let round = 0; round < 20; round++) {
      const { data } = await this.bucket.list(this.userId, { limit: 1000 });
      if (!data?.length) break;
      await this.bucket.remove(data.map((f) => `${this.userId}/${f.name}`));
    }
  }

  /** Reenvia arquivos que ficaram só neste aparelho. */
  async retryPending() {
    const ids = pending();
    if (!ids.length) return;
    const left: string[] = [];
    for (const id of ids) {
      const blob = await this.local.get(id);
      if (!blob) continue;
      try { await this.upload(id, blob); } catch { left.push(id); }
    }
    setPending(left);
  }
}

export function clearPendingUploads() { localStorage.removeItem(PENDING_KEY); }
