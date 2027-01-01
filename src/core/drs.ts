import type { Data, UsRow } from './us';
import { addDays, type Day } from './dates';

/** "Nossas drs": as histórias dos dois. A capa é um item do us e cada coisa dentro dela é outro, para os dois escreverem ao mesmo tempo. */
export const DR = 'dr';
export type Piece = 'places' | 'packs' | 'letters' | 'diary' | 'news' | 'rules' | 'moon' | 'songs' | 'ideas' | 'links';
export type BitBlock = 'who' | 'scene' | Exclude<Piece, 'packs' | 'moon'>;
export interface DrHead { tone?: number; icon?: string; /** O mundo em uma linha. */ world?: string; kit?: string; pieces?: Piece[]; left?: string }
/** Uma coisa da história. Quem aparece nela é guardado pelo id do personagem. */
export interface DrBit {
  block: BitBlock; pos?: number; note?: string; when?: string; link?: string; done?: boolean;
  /** Personagem: o papel, o grupo e de quem é (id da conta, ou `both`). */ role?: string; group?: string; by?: string;
  people?: string[]; place?: string; from?: string; to?: string;
}
export interface Bit extends DrBit { id: string; title: string; photo?: string; at: string }
export interface Dr extends DrHead { id: string; name: string; photo?: string; updatedAt: string }

/** O banco recusa um item acima de 20 mil bytes, então um texto para antes disso. */
export const TEXT_MAX = 9000;
export const PIECES: Record<Piece, { name: string; hint: string; tone: number }> = {
  places: { name: 'Lugares', hint: 'Casas, cidades e cantos desse mundo', tone: 2 },
  packs: { name: 'Matilhas e famílias', hint: 'Junta os personagens pelo grupo de cada um', tone: 6 },
  letters: { name: 'Cartas', hint: 'De um personagem para outro', tone: 3 },
  diary: { name: 'Diário', hint: 'Páginas escritas por um personagem', tone: 8 },
  news: { name: 'Jornal', hint: 'As notícias desse mundo', tone: 5 },
  rules: { name: 'Regras do mundo', hint: 'Como as coisas funcionam por lá', tone: 9 },
  moon: { name: 'Lua', hint: 'A lua de hoje e quando vem a próxima cheia', tone: 1 },
  songs: { name: 'Músicas', hint: 'A trilha da história', tone: 4 },
  ideas: { name: 'Ideias soltas', hint: 'O que ainda pode acontecer', tone: 0 },
  links: { name: 'Guardados', hint: 'Links, pastas e inspirações', tone: 7 },
};
/** As de texto longo ficam embaixo da linha do tempo; as curtas, ao lado. */
export const LONG: Piece[] = ['letters', 'diary', 'news'];
export const KITS: { id: string; name: string; icon: string; pieces: Piece[] }[] = [
  { id: 'pack', name: 'Lobos e criaturas', icon: 'lua', pieces: ['packs', 'moon', 'places', 'rules', 'ideas'] },
  { id: 'old', name: 'Outra época', icon: 'pena', pieces: ['letters', 'diary', 'places', 'ideas'] },
  { id: 'realm', name: 'Reino e magia', icon: 'coroa', pieces: ['packs', 'news', 'letters', 'places', 'rules'] },
  { id: 'now', name: 'Dias de hoje', icon: 'conversa', pieces: ['places', 'songs', 'links', 'ideas'] },
  { id: 'free', name: 'Outro mundo', icon: 'livro', pieces: ['places', 'ideas'] },
];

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
/** Os personagens por matilha ou família, na ordem em que o grupo apareceu. */
export function packsOf(people: Bit[]): { name: string; people: Bit[] }[] {
  const out = new Map<string, { name: string; people: Bit[] }>();
  for (const p of people) { const name = p.group?.trim(); if (!name) continue; const key = name.toLowerCase(); out.set(key, { name: out.get(key)?.name ?? name, people: [...(out.get(key)?.people ?? []), p] }); }
  return [...out.values()];
}

const CYCLE = 29.530588853, NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
/** A lua ao meio-dia: 0 é nova, 0,5 é cheia. É uma média, com erro de até meio dia. */
export const moonAt = (day: Day): number => { const d = (Date.parse(`${day}T15:00:00Z`) - NEW_MOON) / 86_400_000 / CYCLE; return d - Math.floor(d); };
export const moonName = (p: number): string => ['Lua nova', 'Lua crescente', 'Quarto crescente', 'Quase cheia', 'Lua cheia', 'Começando a minguar', 'Quarto minguante', 'Lua minguante'][Math.round(p * 8) % 8];
export function nextFull(day: Day): { day: Day; in: number } { const n = Math.round(((1.5 - moonAt(day)) % 1) * CYCLE) % 30; return { day: addDays(day, n), in: n }; }
