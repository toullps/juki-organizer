import { weekStart, type Day } from './dates';
import { categoryOf, NONE } from './category';
import { byDay, doneDay, isLive, itemsOn, nextItem, taskView, type TaskItem } from './items';
import { all, settingsOf, type Db } from './model';

/** A página de tarefas: um cartão por área, com o que está aberto e o que foi feito nesta semana. */
export interface AreaCard { name: string; open: TaskItem[]; done: TaskItem[] }

const soonest = (a: TaskItem, b: TaskItem) => (a.day ?? '9').localeCompare(b.day ?? '9') || byDay(a, b);

export function areaCards(db: Db, today: Day, onlyToday = false): AreaCard[] {
  const out = new Map<string, AreaCard>();
  const at = (i: TaskItem) => {
    const name = categoryOf(db, i.task);
    const card = out.get(name) ?? { name, open: [], done: [] };
    out.set(name, card);
    return card;
  };
  if (onlyToday) for (const i of itemsOn(db, today)) at(i)[i.done ? 'done' : 'open'].push(i);
  else {
    // Cada tarefa aparece uma vez só. A que se repete fica como feita no dia e, depois, volta com a próxima data.
    const seen = new Set<string>(), from = weekStart(today);
    for (const i of itemsOn(db, today)) if (!i.done) { at(i).open.push(i); seen.add(i.task.id); }
    for (const i of taskView(db, 'done', today)) {
      const d = doneDay(db, i);
      if (!d || d > today || d < (i.occ ? today : from) || seen.has(i.task.id)) continue;
      at(i).done.push(i); seen.add(i.task.id);
    }
    for (const t of all(db, 'task')) {
      const i = isLive(t) && !seen.has(t.id) ? nextItem(db, t, today) : undefined;
      if (i) at(i).open.push(i);
    }
  }
  const order = settingsOf(db).areas, place = (n: string) => (n === NONE ? 999 : order.includes(n) ? order.indexOf(n) : 500);
  for (const c of out.values()) c.open.sort(soonest);
  return [...out.values()].sort((a, b) => place(a.name) - place(b.name) || a.name.localeCompare(b.name, 'pt-BR'));
}
/** Áreas da pessoa que não têm nada agora: ficam só como atalho para pôr uma tarefa. */
export const emptyAreas = (db: Db, cards: AreaCard[]): string[] => settingsOf(db).areas.filter((a) => !cards.some((c) => c.name === a));
