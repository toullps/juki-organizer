import type { Data, UsRow } from './us';

/** "Nossas drs": as histórias dos dois. A capa é um item do us e cada coisa dentro dela é outro, para os dois escreverem ao mesmo tempo. */
export const DR = 'dr';
export type BitBlock = 'who' | 'ideas' | 'scene';
export interface DrHead { tone?: number; icon?: string; /** O mundo em uma linha. */ world?: string; /** Só nas primeiras drs: guarda o desenho da capa. */ kit?: string; left?: string }
/** Uma coisa da história. Quem aparece nela é guardado pelo id do personagem. */
export interface DrBit {
  block: BitBlock; pos?: number; note?: string; when?: string; done?: boolean;
  /** Personagem: o papel, o grupo e de quem é (id da conta, ou `both`). */ role?: string; group?: string; by?: string;
  /** Perfil: a frase, a história e a ficha, com os nomes que a pessoa escolher. */ quote?: string; past?: string; facts?: [string, string][]; /** O que ele sente ou é de outro personagem. */ ties?: [string, string][];
  people?: string[];
}
export interface Bit extends DrBit { id: string; title: string; photo?: string; at: string }
export interface Dr extends DrHead { id: string; name: string; photo?: string; updatedAt: string }

/** O banco recusa um item acima de 20 mil bytes, então um texto para antes disso. */
export const TEXT_MAX = 9000;
/** O perfil soma vários textos no mesmo item, então cada um é menor. */
export const PROFILE_MAX = 4000, FACTS_MAX = 20, TIES_MAX = 20;
export const FACTS = ['Idade', 'Aniversário', 'Espécie', 'Altura', 'Signo', 'Aparência', 'Gosta de', 'Não gosta de', 'Medo', 'Segredo', 'Sonho'];

const isDr = (i: UsRow) => i.kind === 'item' && i.data.list === DR;
export const drOf = (r: UsRow): Dr => ({ ...r.data.dr, id: r.id, name: r.data.title ?? '', photo: r.data.photo, updatedAt: r.updatedAt });
export const bitOf = (r: UsRow): Bit => ({ block: 'ideas', ...r.data.bit, id: r.id, title: r.data.title ?? '', photo: r.data.photo, at: r.at });
export function drData(d: Partial<Dr>): Data { const { id: _, updatedAt: _u, name, photo, ...dr } = d; return { list: DR, title: name, photo, dr }; }
export function bitData(b: Omit<Partial<Bit>, 'block'> & { block: BitBlock }): Data { const { id: _, at: _a, title, photo, ...bit } = b; return { list: DR, title, photo, bit }; }
export const bitRows = (items: UsRow[], dr: string): UsRow[] => items.filter((i) => isDr(i) && i.parent === dr);
export const bitsIn = (items: UsRow[], dr: string): Bit[] => bitRows(items, dr).map(bitOf).sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0) || a.at.localeCompare(b.at));
/** Da mexida mais recente para a mais antiga, contando o que mudou dentro. */
export function drsOf(items: UsRow[]): Dr[] {
  const last = new Map<string, string>();
  for (const i of items) if (isDr(i) && i.parent && i.updatedAt > (last.get(i.parent) ?? '')) last.set(i.parent, i.updatedAt);
  return items.filter((i) => isDr(i) && !i.parent).map(drOf).map((d) => ({ ...d, updatedAt: [d.updatedAt, last.get(d.id) ?? ''].sort()[1] })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
/** Troca de lugar com a cena vizinha. */
export function swap(list: Bit[], id: string, by: 1 | -1): { id: string; pos: number }[] {
  const i = list.findIndex((b) => b.id === id), o = list[i + by];
  if (i < 0 || !o) return [];
  const next = [...list];
  [next[i], next[i + by]] = [o, list[i]];
  const clear = new Set(list.map((b) => b.pos)).size === list.length && list.every((b) => b.pos !== undefined);
  return clear ? [{ id, pos: o.pos! }, { id: o.id, pos: list[i].pos! }] : next.map((b, pos) => ({ id: b.id, pos }));
}
/** Muda um par da ficha ou dos laços; sem texto, o par sai. */
export const setPair = (list: [string, string][] | undefined, key: string, value: string): [string, string][] | undefined => {
  const v = value.trim(), old = list ?? [], next = old.some(([k]) => k === key) ? old.flatMap(([k, x]): [string, string][] => (k !== key ? [[k, x]] : v ? [[k, v]] : [])) : v ? [...old, [key, v] as [string, string]] : old;
  return next.length ? next : undefined;
};
/** Os laços de um personagem: o que ele é dos outros e o que os outros são dele. */
export const tiesOf = (people: Bit[], id: string): { who: Bit; mine?: string; theirs?: string }[] => people.filter((p) => p.id !== id).map((who) => ({ who, mine: people.find((p) => p.id === id)?.ties?.find(([k]) => k === who.id)?.[1], theirs: who.ties?.find(([k]) => k === id)?.[1] })).filter((t) => t.mine || t.theirs);
