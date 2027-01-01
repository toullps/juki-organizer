import type { Ctx } from './actions';
import { isOpenNote, notesOf, saveSettings } from './actions';
import { settingsOf, type Db, type Inbox, type Note, type Rec } from './model';

/** O texto guardado continua um só: a primeira linha é o título. Uma linha em branco no começo quer dizer "sem título". */
export const TITLE_MAX = 120;
export function splitNote(text: string): { title: string; body: string } {
  const at = text.indexOf('\n'), title = at < 0 ? text : text.slice(0, at);
  // Um parágrafo inteiro anotado às pressas não é título.
  if (title.length > TITLE_MAX) return { title: '', body: text };
  return { title, body: at < 0 ? '' : text.slice(at + 1) };
}
export const joinNote = (title: string, body: string): string => {
  const t = title.replace(/\s*\n\s*/g, ' ').slice(0, TITLE_MAX);
  return body || !t ? (t || body ? `${t}\n${body}` : '') : t;
};

export interface NoteCat { name: string; tone: number }
/** Cores das categorias novas, na ordem. O rosa fica por último: é parecido com o de quem não tem categoria. */
const TURN = [4, 1, 2, 3, 6, 7, 9, 8, 5, 0];
export const nextTone = (cats: NoteCat[]): number => TURN.find((t) => !cats.some((c) => c.tone === t)) ?? TURN[cats.length % TURN.length];
/** As categorias criadas e, depois delas, as pastas que já existiam nas anotações. */
export function noteCats(db: Db): NoteCat[] {
  const out = [...(settingsOf(db).noteCats ?? [])];
  const loose = [...new Set(notesOf(db).filter(isOpenNote).flatMap((n) => (n.folder ? [n.folder] : [])))].filter((f) => !out.some((c) => c.name === f)).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  for (const name of loose) out.push({ name, tone: nextTone(out) });
  return out;
}
/** Cria ou muda uma categoria. Trocar o nome leva junto as anotações que estavam nela. */
export function saveCat(db: Db, c: Ctx, was: string | undefined, next: NoteCat): Rec[] {
  const name = next.name.trim(), cats = noteCats(db);
  if (!name) return [];
  const old = was ?? cats.find((x) => x.name.toLowerCase() === name.toLowerCase())?.name;
  const list = (old !== undefined ? cats.map((x) => (x.name === old ? { name, tone: next.tone } : x)) : [...cats, { name, tone: next.tone }]).filter((x, i, all) => x.name === name ? all.findIndex((y) => y.name === name) === i : true);
  return [...saveSettings(db, c, { noteCats: list }), ...(old !== undefined && old !== name ? move(db, old, name) : [])];
}
/** Apagar a categoria não apaga nada do que foi escrito. */
export const dropCat = (db: Db, c: Ctx, name: string): Rec[] => [...saveSettings(db, c, { noteCats: noteCats(db).filter((x) => x.name !== name) }), ...move(db, name, undefined)];
const move = (db: Db, from: string, folder: string | undefined): (Note | Inbox)[] => notesOf(db).filter((n) => n.folder === from).map((n) => ({ ...n, folder }));
