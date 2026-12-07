// Cliente do Supabase. A chave "publishable" é pública por natureza: a segurança
// vem das políticas RLS do banco (cada pessoa só lê e grava os próprios dados).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://vkhtrbhcpfaqksbtpgck.supabase.co';
const KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) || 'sb_publishable_OZTM4ORZVh4mNNADKJMoiA_k4xYlL7X';

/** VITE_CLOUD=off gera uma versão só local (sem login), útil para testes. */
export const cloudEnabled = import.meta.env.VITE_CLOUD !== 'off' && !!URL && !!KEY;

export const supabase: SupabaseClient | null = cloudEnabled
  ? createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'juki-auth' } })
  : null;

export const FILES_BUCKET = 'arquivos';
