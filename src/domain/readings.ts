import { ao3Tags, parseAo3 } from '../../supabase/functions/link-preview/index';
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

const AO3_LABELS = ['Rating', 'Ratings', 'Archive Warning', 'Archive Warnings', 'Category', 'Categories', 'Fandom', 'Fandoms', 'Relationship', 'Relationships', 'Character', 'Characters', 'Additional Tags', 'Language', 'Series', 'Collections', 'Collection', 'Stats', 'Summary', 'Notes', 'Work Text', 'Chapter Text'];
/**
 * Separa nomes grudados (o AO3 não copia as vírgulas, que são só visuais):
 * "Nakakita YumaTaki (&TEAM)Byun Euijoo | EJWang Yixiang" → 4 nomes.
 */
export function splitGluedNames(s: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i], prev = s[i - 1] ?? '', next = s[i + 1] ?? '';
    const upper = c !== c.toLowerCase() && c === c.toUpperCase();
    const prevLower = prev !== prev.toUpperCase() && prev === prev.toLowerCase();
    const prevUpper = prev !== prev.toLowerCase() && prev === prev.toUpperCase();
    const nextLower = next !== next.toUpperCase() && next === next.toLowerCase();
    const word = cur.split(/[\s|]/).pop() ?? '';
    const mc = /^(Mc|Mac|De|Di|Da|La|Le|Van|Von)$/.test(word); // McGonagall, DeLuca…
    if (upper && cur && !mc && (prevLower || prev === ')' || (prevUpper && nextLower && word.length > 1))) { out.push(cur.trim()); cur = ''; }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter(Boolean);
}

const STAT_KEYS = /^(Published|Updated|Completed|Words|Chapters|Comments|Kudos|Bookmarks|Hits)\s*:?\s*$/i;

/** Parece texto copiado de uma página de obra do AO3? */
export const looksLikeAo3Text = (t: string) => /(^|\n)\s*Fandoms?:/i.test(t) && /(^|\n)\s*(Characters?|Relationships?|Additional Tags|Rating|Stats):/i.test(t);

/**
 * Lê o texto que você copia de uma página de fanfic do AO3 (selecionar tudo e copiar).
 * Funciona com o rótulo e o valor na mesma linha ou em linhas separadas.
 */
export function parseAo3Text(text: string): LinkFic | undefined {
  if (!looksLikeAo3Text(text)) return undefined;
  const t = text.replace(/\r/g, '').replace(/ /g, ' ');
  const re = new RegExp(`(^|\\n)[ \\t]*(${AO3_LABELS.map((l) => l.replace(/ /g, '\\s+')).join('|')})\\s*:`, 'gi');
  const marks: { label: string; start: number; end: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) marks.push({ label: m[2].replace(/\s+/g, ' ').toLowerCase(), start: m.index + m[1].length, end: re.lastIndex });
  const get = (...labels: string[]) => {
    const i = marks.findIndex((x) => labels.includes(x.label));
    if (i < 0) return undefined;
    return t.slice(marks[i].end, marks[i + 1]?.start ?? t.length).trim();
  };
  // As tags do AO3 nunca têm vírgula, então dá para separar por vírgula
  const list = (...labels: string[]) => (get(...labels) ?? '').split(/,|\n/).map((x) => x.trim()).filter(Boolean).flatMap(splitGluedNames);

  // Título e autoria vêm logo depois das estatísticas e antes do "Summary:"
  let title: string | undefined, author: string | undefined;
  const stats = get('stats');
  if (stats !== undefined) {
    const lines = stats.split('\n').map((x) => x.trim()).filter(Boolean)
      .filter((x) => !STAT_KEYS.test(x) && !/^[\d.,/?:\- ]+$/.test(x) && !/^(Published|Updated|Completed|Words|Chapters|Comments|Kudos|Bookmarks|Hits)\s*:/i.test(x));
    if (lines.length >= 2) { title = lines[lines.length - 2]; author = lines[lines.length - 1].replace(/^by\s+/i, ''); }
    else if (lines.length === 1) title = lines[0];
  }
  let summary = get('summary');
  if (summary) summary = summary.split(/\n\s*(Chapter \d+|Chapter Text|Work Text|See the end of the work)/i)[0].replace(/\n{3,}/g, '\n\n').trim().slice(0, 3000) || undefined;
  return {
    title,
    authors: author ? author.split(/,\s*|\s+and\s+/).filter(Boolean) : [],
    fandoms: list('fandom', 'fandoms'),
    characters: list('character', 'characters'),
    tags: list('additional tags'),
    summary,
  };
}

/**
 * Lê o que você copiou do AO3. Prefere a versão formatada (HTML), que separa
 * cada personagem; se não tiver, usa o texto puro.
 */
export function parseAo3Clipboard(html: string, text: string): LinkFic | undefined {
  const fromText = text ? parseAo3Text(text) : undefined;
  if (html && /class="?[^"]*\btag\b/.test(html)) {
    const full = parseAo3(html);
    const characters = ao3Tags(html, 'character');
    const fandoms = ao3Tags(html, 'fandom');
    if (full || characters.length || fandoms.length) {
      return {
        title: full?.title ?? fromText?.title,
        authors: full?.authors.length ? full.authors : fromText?.authors ?? [],
        fandoms: fandoms.length ? fandoms : fromText?.fandoms ?? [],
        characters: characters.length ? characters : fromText?.characters ?? [],
        tags: ao3Tags(html, 'freeform').length ? ao3Tags(html, 'freeform') : fromText?.tags ?? [],
        summary: full?.summary ?? fromText?.summary,
      };
    }
  }
  return fromText;
}
