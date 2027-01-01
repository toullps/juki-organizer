import { lineups, nameOf } from './kpop';
import { all, type Db, type Piece } from './model';

export const PIECES: [Piece['type'], string][] = [['card', 'Photocard'], ['album', 'Álbum'], ['other', 'Outro']];
export interface Shelf { group: string; have: number; want: number; members: { name?: string; items: Piece[] }[] }
const flat = (t: string) => t.trim().toLocaleLowerCase('pt-BR');
/** Escrever "seventeen" cai no mesmo grupo de "SEVENTEEN". */
export const spelled = (text: string, known: string[]): string => known.find((k) => flat(k) === flat(text)) ?? text.trim();

export const groupsOf = (db: Db, follows: string[]): string[] => [...new Set([...all(db, 'piece').map((p) => p.group), ...follows.map((a) => lineups.get(nameOf(a)) ?? a)])].sort((a, b) => a.localeCompare(b, 'pt-BR'));
export const membersOf = (db: Db, group: string): string[] => [...new Set([...all(db, 'piece').filter((p) => p.group === group && p.member).map((p) => p.member!), ...[...lineups].filter(([m, g]) => g === group && m !== group).map(([m]) => m)])].sort((a, b) => a.localeCompare(b, 'pt-BR'));

/** Por grupo e, dentro dele, por integrante. O que é do grupo todo vem primeiro. */
export function shelves(db: Db, show?: 'have' | 'want', group?: string): Shelf[] {
  const out = new Map<string, Piece[]>();
  for (const p of all(db, 'piece')) if (!group || p.group === group) out.set(p.group, [...(out.get(p.group) ?? []), p]);
  return [...out].map(([name, list]): Shelf => {
    const members = new Map<string, Piece[]>();
    for (const p of list) if (!show || p.have === (show === 'have')) members.set(p.member ?? '', [...(members.get(p.member ?? '') ?? []), p]);
    return {
      group: name, have: list.filter((p) => p.have).length, want: list.filter((p) => !p.have).length,
      members: [...members].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([m, items]) => ({ name: m || undefined, items: items.sort((a, b) => Number(b.have) - Number(a.have) || a.title.localeCompare(b.title, 'pt-BR')) })),
    };
  }).filter((s) => s.members.length).sort((a, b) => a.group.localeCompare(b.group, 'pt-BR'));
}
