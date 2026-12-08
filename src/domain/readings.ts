import type { AppData, ReadingItem, ReadingKind, ReadingStatus } from '@/types';
import { norm } from './text';

export const READING_STATUS: Record<ReadingStatus, string> = { 'quero-ler': 'Quero ler', lendo: 'Lendo', lido: 'Lido', abandonado: 'Abandonei' };
export const READING_KIND: Record<ReadingKind, string> = { fanfic: 'Fanfic', livro: 'Livro' };

export const readings = (d: AppData) => d.readings ?? [];
/** Categorias: as criadas por você + qualquer uma já usada em alguma leitura. */
export function readingCategories(d: AppData): string[] {
  const out = [...(d.readingCategories ?? [])];
  for (const r of readings(d)) for (const c of r.categories) if (!out.some((x) => norm(x) === norm(c))) out.push(c);
  return out;
}

/** "Harry, Draco ,  hermione" → ["Harry", "Draco", "hermione"], sem repetidos (ignora maiúsculas/acentos). */
export function splitNames(input: string, existing: string[] = []): string[] {
  const out = [...existing];
  for (const raw of input.split(/[,;\n]/)) {
    const name = raw.trim().replace(/\s+/g, ' ');
    if (name && !out.some((x) => norm(x) === norm(name))) out.push(name);
  }
  return out;
}

/** Todos os nomes de personagens já usados (para sugerir), do mais usado para o menos. */
export function knownCharacters(items: ReadingItem[]): string[] {
  const count = new Map<string, { name: string; n: number }>();
  for (const r of items) for (const c of r.characters) {
    const k = norm(c);
    const cur = count.get(k);
    if (cur) cur.n++; else count.set(k, { name: c, n: 1 });
  }
  return [...count.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).map((x) => x.name);
}

export interface ReadingFilter { kind?: ReadingKind | 'todos'; status?: ReadingStatus | 'todos'; category?: string; character?: string; q?: string }

export function filterReadings(items: ReadingItem[], f: ReadingFilter): ReadingItem[] {
  const q = f.q ? norm(f.q) : '';
  return items.filter((r) =>
    (!f.kind || f.kind === 'todos' || r.kind === f.kind) &&
    (!f.status || f.status === 'todos' || r.status === f.status) &&
    (!f.category || r.categories.some((c) => norm(c) === norm(f.category!))) &&
    (!f.character || r.characters.some((c) => norm(c) === norm(f.character!))) &&
    (!q || [r.title, r.author, r.fandom, r.notes, ...r.characters, ...r.categories].some((x) => x && norm(x).includes(q))));
}

/** Renomeia uma categoria em todas as leituras (ou apaga, se `to` vier vazio). */
export function renameCategory(d: AppData, from: string, to: string) {
  const target = to.trim();
  d.readingCategories = (d.readingCategories ?? []).flatMap((c) => (norm(c) === norm(from) ? (target ? [target] : []) : [c]));
  for (const r of d.readings ?? []) {
    r.categories = r.categories.flatMap((c) => (norm(c) === norm(from) ? (target ? [target] : []) : [c]));
    r.categories = r.categories.filter((c, i) => r.categories.findIndex((x) => norm(x) === norm(c)) === i);
  }
  d.readingCategories = d.readingCategories.filter((c, i, all) => all.findIndex((x) => norm(x) === norm(c)) === i);
  if (target && !d.readingCategories.some((c) => norm(c) === norm(target))) d.readingCategories.push(target);
}

/** O que a busca pelo link trouxe de uma fanfic/livro. */
export interface LinkFic {
  title?: string;
  authors?: string[];
  fandoms?: string[];
  characters?: string[];
  tags?: string[];
  summary?: string;
}

/** Tira o "(Fandom)" que o AO3 põe para diferenciar personagens com o mesmo nome. */
export const cleanCharacter = (s: string) => s.replace(/\s*\([^)]*\)\s*$/, '').trim();

/** Tira o nome do site do fim do título ("… - Spirit Fanfics e Histórias", "… - Wattpad"). */
export const cleanTitle = (s: string) =>
  s.replace(/\s*\[Archive of Our Own\]\s*$/i, '').replace(/\s+[-|–]\s+(Spirit Fanfics?( e Histórias)?|Wattpad|FanFiction\.net|Nyah! Fanfiction|Social Spirit)\s*$/i, '').trim();

/**
 * Preenche a leitura com o que veio do link, sem apagar o que você já escreveu.
 * Personagens somam; categorias só marcam as que você já criou e batem com as tags.
 */
export function applyLinkFic(r: ReadingItem, fic: LinkFic, myCategories: string[]): ReadingItem {
  const tags = new Set((fic.tags ?? []).map(norm));
  const cats = myCategories.filter((c) => tags.has(norm(c)) && !r.categories.some((x) => norm(x) === norm(c)));
  return {
    ...r,
    title: r.title.trim() || (fic.title ? cleanTitle(fic.title) : ''),
    author: r.author?.trim() || fic.authors?.join(', ') || r.author,
    fandom: r.fandom?.trim() || fic.fandoms?.join(', ') || r.fandom,
    characters: splitNames((fic.characters ?? []).map(cleanCharacter).join(','), r.characters),
    categories: [...r.categories, ...cats],
    summary: r.summary?.trim() || fic.summary || r.summary,
  };
}
