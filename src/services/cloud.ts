// Sincronização com o Supabase: um documento por pessoa (tabela app_state),
// gravado pela função save_app_state, que recusa gravar por cima de uma versão
// mais nova feita em outro aparelho (conflito).
import type { AppData } from '@/types';
import { supabase } from './supabase';

export class ConflictError extends Error {
  constructor(public remoteRev: number) { super('conflito'); }
}
export class OfflineError extends Error {}

export interface RemoteState { data: AppData; rev: number; updatedAt: string }

export interface SyncMeta { userId: string; rev: number; dirty: boolean }
const META_KEY = 'juki:sync';

export function readMeta(): SyncMeta | null {
  try { return JSON.parse(localStorage.getItem(META_KEY) || 'null'); } catch { return null; }
}
export function writeMeta(m: SyncMeta | null) {
  if (m) localStorage.setItem(META_KEY, JSON.stringify(m));
  else localStorage.removeItem(META_KEY);
}

function isNetwork(err: unknown) {
  const msg = String((err as { message?: string })?.message ?? err);
  return !navigator.onLine || /fetch|network|Load failed|timeout/i.test(msg);
}

export async function fetchRemote(): Promise<RemoteState | null> {
  if (!supabase) throw new Error('Supabase desativado');
  try {
    const { data, error } = await supabase.from('app_state').select('data, rev, updated_at').maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return { data: data.data as AppData, rev: Number(data.rev), updatedAt: data.updated_at as string };
  } catch (e) {
    if (isNetwork(e)) throw new OfflineError(String(e));
    throw e;
  }
}

export async function fetchRemoteRev(): Promise<number | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('app_state').select('rev').maybeSingle();
  if (error) throw isNetwork(error) ? new OfflineError(error.message) : error;
  return data ? Number(data.rev) : 0;
}

export async function pushRemote(state: AppData, baseRev: number, force = false): Promise<number> {
  if (!supabase) throw new Error('Supabase desativado');
  try {
    const { data, error } = await supabase.rpc('save_app_state', { p_data: state, p_base_rev: baseRev, p_force: force }).single<{ new_rev: number }>();
    if (error) {
      if (error.message === 'conflito') throw new ConflictError(Number(error.details) || 0);
      throw error;
    }
    return Number(data.new_rev);
  } catch (e) {
    if (e instanceof ConflictError) throw e;
    if (isNetwork(e)) throw new OfflineError(String(e));
    throw e;
  }
}

/** Traduz mensagens do Supabase Auth para o português. */
export function authErrorPt(err: unknown): string {
  const msg = String((err as { message?: string })?.message ?? err);
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(msg)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
  if (/already registered|already exists/i.test(msg)) return 'Já existe uma conta com este e-mail. Tente entrar.';
  if (/Password should be at least/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/weak|pwned/i.test(msg)) return 'Essa senha é fraca ou já vazou em outro site. Escolha outra.';
  if (/rate limit|too many/i.test(msg)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
  if (/Signups not allowed|signup is disabled/i.test(msg)) return 'Novos cadastros estão desativados neste app.';
  if (/invalid.*email|Unable to validate email/i.test(msg)) return 'Esse e-mail não parece válido.';
  if (isNetwork(err)) return 'Sem conexão com a internet. Tente de novo quando estiver online.';
  return 'Não deu certo: ' + msg;
}
