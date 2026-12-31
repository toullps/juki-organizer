import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Rec } from '../core/model';
import type { Remote } from './sync';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;
/** Sem endereço configurado, o app funciona só no aparelho e diz isso na tela. */
export const cloud: SupabaseClient | undefined = url && key ? createClient(url, key) : undefined;

const PAGE = 500;
export const remoteOf = (sb: SupabaseClient): Remote => ({
  async push(recs) {
    const { error } = await sb.rpc('push_records', { items: recs.map((r) => ({ id: r.id, kind: r.kind, updated_at: r.updatedAt, data: r })) });
    if (error) throw error;
  },
  async pull(since) {
    const { data, error } = await sb.from('records').select('data,rev').gt('rev', since).order('rev').limit(PAGE);
    if (error) throw error;
    return { recs: data.map((d) => d.data as Rec), rev: data.length ? Number(data[data.length - 1].rev) : since, more: data.length === PAGE };
  },
});

const MESSAGES: [RegExp, string][] = [
  [/invalid login/i, 'E-mail ou senha não conferem.'],
  [/already registered/i, 'Este e-mail já tem conta. Tente entrar.'],
  [/not confirmed/i, 'Falta confirmar o e-mail. Procure a mensagem na sua caixa de entrada.'],
  [/different from the old/i, 'Essa já é a sua senha. Escolha uma diferente.'],
  [/password should/i, 'A senha precisa ter pelo menos 8 caracteres.'],
  [/rate limit|too many/i, 'Muitas tentativas seguidas. Espere alguns minutos.'],
  [/fetch|network/i, 'Sem conexão agora. Tente de novo daqui a pouco.'],
];
export const authMessage = (e: unknown): string => {
  const text = e instanceof Error ? e.message : String(e);
  return MESSAGES.find(([re]) => re.test(text))?.[1] ?? 'Não deu certo agora. Tente de novo.';
};
