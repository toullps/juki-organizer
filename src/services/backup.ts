// Exportação e importação de backup em JSON (dados + preferências + arquivos opcionais).
import type { AppData, Settings } from '@/types';
import { fileRepo } from './index';

export const BACKUP_APP = 'organizador-da-vida';

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  settings: Settings;
  data: AppData;
  files?: Record<string, string>; // id -> data URL
}

function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export async function buildBackup(data: AppData, settings: Settings, includeFiles: boolean): Promise<BackupFile> {
  const backup: BackupFile = { app: BACKUP_APP, version: data.version, exportedAt: new Date().toISOString(), settings, data };
  if (includeFiles) {
    backup.files = {};
    for (const meta of data.files) {
      const blob = await fileRepo.get(meta.id);
      if (blob) backup.files[meta.id] = await blobToDataURL(blob);
    }
  }
  return backup;
}

export function downloadJSON(obj: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function parseBackup(text: string): BackupFile {
  let obj: BackupFile;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new Error('O arquivo não é um JSON válido.');
  }
  if (obj?.app !== BACKUP_APP || !obj.data || !Array.isArray(obj.data.tasks)) {
    throw new Error('Este arquivo não parece ser um backup deste aplicativo.');
  }
  return obj;
}

export async function restoreFiles(files: Record<string, string> | undefined) {
  if (!files) return 0;
  let n = 0;
  for (const [id, dataUrl] of Object.entries(files)) {
    const blob = await (await fetch(dataUrl)).blob();
    await fileRepo.put(id, blob);
    n++;
  }
  return n;
}
