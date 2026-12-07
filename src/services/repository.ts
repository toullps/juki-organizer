// Camada de serviços de dados.
// As telas conversam apenas com estas interfaces. Para conectar ao Supabase no futuro,
// basta criar outra implementação de DataRepository/FileRepository (ex.: SupabaseRepository)
// e trocá-la em `services/index.ts`, sem reescrever as telas.
import type { AppData } from '@/types';

export interface DataRepository {
  load(): Promise<AppData | undefined>;
  save(data: AppData): Promise<void>;
  clear(): Promise<void>;
}

export interface FileRepository {
  put(id: string, blob: Blob): Promise<void>;
  get(id: string): Promise<Blob | undefined>;
  remove(id: string): Promise<void>;
  listIds(): Promise<string[]>;
  clear(): Promise<void>;
}
