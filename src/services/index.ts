import { LocalDataRepository, LocalFileRepository } from './localRepository';
import type { DataRepository, FileRepository } from './repository';

// Os dados ficam sempre também no IndexedDB (cópia local para abrir offline).
// A sincronização com o Supabase acontece em state/store.tsx (services/cloud.ts).
export const dataRepo: DataRepository = new LocalDataRepository();

// Arquivos: local por padrão; depois do login vira CloudFileRepository (Supabase Storage).
let currentFiles: FileRepository = new LocalFileRepository();
export function setFileRepo(repo: FileRepository) { currentFiles = repo; }
export const fileRepo: FileRepository = {
  put: (id, blob) => currentFiles.put(id, blob),
  get: (id) => currentFiles.get(id),
  remove: (id) => currentFiles.remove(id),
  listIds: () => currentFiles.listIds(),
  clear: () => currentFiles.clear(),
};
