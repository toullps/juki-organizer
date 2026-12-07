import { LocalDataRepository, LocalFileRepository } from './localRepository';
import type { DataRepository, FileRepository } from './repository';

// Ponto único de troca de backend (ex.: Supabase) no futuro.
export const dataRepo: DataRepository = new LocalDataRepository();
export const fileRepo: FileRepository = new LocalFileRepository();
