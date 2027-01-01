import type { Db, Kind, Rec } from './model';

const KINDS: Kind[] = ['task', 'occurrence', 'habit', 'habitLog', 'project', 'event', 'inbox', 'note', 'focus', 'day', 'ledger', 'settings', 'photo', 'bank',
  'money', 'moneyOcc', 'card', 'invoice', 'debt', 'jar', 'jarMove', 'wish', 'treat', 'redeem', 'media', 'mediaLog', 'goal', 'goalLog', 'topic', 'win', 'review', 'nudge', 'flash', 'piece', 'meal'];
export interface Backup { app: 'juki-2027'; version: 1; savedAt: string; records: Rec[] }
export const makeBackup = (db: Db, savedAt: string): Backup => ({ app: 'juki-2027', version: 1, savedAt, records: [...db.values()] });

export function readBackup(text: string): Rec[] {
  let data: Partial<Backup>;
  try { data = JSON.parse(text); } catch { throw new Error('Este arquivo não é um backup válido.'); }
  if (data?.app !== 'juki-2027' || data.version !== 1 || !Array.isArray(data.records)) throw new Error('Este arquivo não é um backup deste app.');
  const ok = data.records.every((r) => r && typeof r.id === 'string' && KINDS.includes(r.kind) && typeof r.updatedAt === 'string' && typeof r.createdAt === 'string');
  if (!ok) throw new Error('O backup está incompleto. Nada foi alterado.');
  return data.records;
}
/** Junta sem apagar: em cada registro fica a versão mais recente. */
export const mergeNewer = (db: Db, incoming: Rec[]): Rec[] => incoming.filter((r) => { const mine = db.get(r.id); return !mine || r.updatedAt > mine.updatedAt; });
