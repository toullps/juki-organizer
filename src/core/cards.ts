import { addDays, type Day } from './dates';
import { all, get, type Db, type Flash } from './model';

/** Dias até a próxima vez, depois de cada acerto seguido. */
export const GAPS = [1, 3, 7, 16, 35, 90];
/** Poucos por dia, para nunca virar uma pilha. */
export const PER_DAY = 8;
export const cardsOf = (db: Db, topicId: string): Flash[] => all(db, 'flash').filter((f) => f.topicId === topicId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
/** Os de hoje. Matéria em pausa ou concluída não pede revisão. Quem espera há mais tempo vem antes. */
export function dueCards(db: Db, today: Day): Flash[] {
  const list = all(db, 'flash').filter((f) => get(db, 'topic', f.topicId)?.status === 'open');
  const seen = list.filter((f) => f.last === today).length;
  return list.filter((f) => f.due <= today && f.last !== today).sort((a, b) => a.due.localeCompare(b.due) || a.createdAt.localeCompare(b.createdAt)).slice(0, Math.max(0, PER_DAY - seen));
}
export const answered = (f: Flash, knew: boolean, today: Day): Flash => ({ ...f, last: today, due: addDays(today, knew ? GAPS[Math.min(f.box, GAPS.length - 1)] : 1), box: knew ? Math.min(f.box + 1, GAPS.length - 1) : 0 });
