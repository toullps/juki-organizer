// Arquivos locais (IndexedDB). Não são sincronizados entre dispositivos até existir um backend.
import type { FileMeta } from '@/types';
import { fileRepo } from './index';
import { uid } from '@/lib/id';

export const MAX_FILE_MB = 20;
export const ACCEPT =
  'application/pdf,image/*,.doc,.docx,.odt,.txt,.rtf,.ppt,.pptx,.odp,.key,.xls,.xlsx,.ods,.csv';

const ALLOWED = [/^application\/pdf$/, /^image\//, /word|officedocument|opendocument|msword|ms-powerpoint|ms-excel|presentation|spreadsheet/, /^text\//, /^application\/rtf$/];
const EXT_OK = /\.(pdf|png|jpe?g|gif|webp|heic|svg|docx?|odt|txt|rtf|pptx?|odp|key|xlsx?|ods|csv)$/i;

export class FileError extends Error {}

export function validateFile(file: File) {
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new FileError(`"${file.name}" tem ${(file.size / 1048576).toFixed(1)} MB. O limite é ${MAX_FILE_MB} MB por arquivo.`);
  if (!ALLOWED.some((r) => r.test(file.type)) && !EXT_OK.test(file.name)) throw new FileError(`O formato de "${file.name}" não é aceito. Use PDF, imagem, documento, planilha ou apresentação.`);
}

export async function storeFile(file: File | Blob, name: string, owner: FileMeta['owner']): Promise<FileMeta> {
  const id = uid();
  await fileRepo.put(id, file);
  return { id, name, type: file.type || 'application/octet-stream', size: file.size, createdAt: new Date().toISOString(), owner };
}

export async function fileURL(id: string): Promise<string | undefined> {
  const blob = await fileRepo.get(id);
  return blob ? URL.createObjectURL(blob) : undefined;
}

export async function openFile(meta: FileMeta) {
  const url = await fileURL(meta.id);
  if (!url) throw new FileError('Este arquivo não está disponível neste dispositivo.');
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function downloadFile(meta: FileMeta) {
  const url = await fileURL(meta.id);
  if (!url) throw new FileError('Este arquivo não está disponível neste dispositivo.');
  const a = document.createElement('a');
  a.href = url;
  a.download = meta.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function fmtSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export function fileKind(meta: Pick<FileMeta, 'type' | 'name'>): 'pdf' | 'imagem' | 'documento' | 'apresentacao' | 'planilha' | 'outro' {
  if (meta.type === 'application/pdf' || /\.pdf$/i.test(meta.name)) return 'pdf';
  if (meta.type.startsWith('image/')) return 'imagem';
  if (/presentation|powerpoint|\.(pptx?|odp|key)$/i.test(meta.type + meta.name)) return 'apresentacao';
  if (/spreadsheet|excel|\.(xlsx?|ods|csv)$/i.test(meta.type + meta.name)) return 'planilha';
  if (/word|document|text|\.(docx?|odt|txt|rtf)$/i.test(meta.type + meta.name)) return 'documento';
  return 'outro';
}
