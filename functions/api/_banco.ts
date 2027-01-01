import type { Rec } from '../../src/core/model';
import { settle, type Marks, type UsRaw } from '../../src/core/porta';
import { PUBLIC_KEY } from './musica';

/** Conversa com o banco usando a chave de atalho ou de widget. O banco confere a chave e decide o que ela alcança. */
const RPC = 'https://olqblfpcouvwqsmfloea.supabase.co/rest/v1/rpc/';
export class Refused extends Error { constructor(readonly status: number, message: string) { super(message); } }
export async function rpc<T>(name: string, args: object): Promise<T> {
  let r: Response;
  try { r = await fetch(RPC + name, { method: 'POST', headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(12_000) }); } catch { throw new Refused(502, 'O pearl não respondeu agora. Tente de novo.'); }
  const text = await r.text();
  if (r.ok) return (text ? JSON.parse(text) : undefined) as T;
  const code = (() => { try { return (JSON.parse(text) as { code?: string }).code; } catch { return undefined; } })();
  if (code === '28000') throw new Refused(401, 'Essa chave não serve para isto ou foi cancelada. Crie outra em Ajustes, no pearl.');
  if (code === '53400') throw new Refused(429, 'Essa chave foi usada demais hoje. Amanhã ela volta.');
  if (code === 'PGRST202') throw new Refused(503, 'O pearl ainda não está pronto para isto.');
  throw new Refused(502, 'O pearl não conseguiu guardar. Tente de novo.');
}
export interface Read { tz: string; scope: string; goth: boolean; records: Rec[]; us: UsRaw | null; marks?: Marks | null }
export const add = async (secret: string, recs: Rec[]) => { if (recs.length) await rpc('key_add', { secret, items: recs.map(settle) }); };
export const mark = async (secret: string, recs: Rec[]) => { if (recs.length) await rpc('key_mark', { secret, items: recs.map(settle) }); };
export const read = async (secret: string) => { const r = await rpc<Read>('key_read', { secret }); return { ...r, db: new Map(r.records.map((x) => [x.id, x])) }; };
