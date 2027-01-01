import { moveItem, setDay, skipItem, type Change, type Ctx } from './actions';
import { addDays, daysBetween, type Day } from './dates';
import { worksOn } from './folgas';
import { blockers, habitCounts, habitDue, habits, isLive, itemsOn, lastDay, logOf, nextItem, nextStep, notDone, tripOn, type TaskItem } from './items';
import { all, get, type Db, type Habit, type Note, type Project, type Settings, type Task } from './model';
import { occursOn } from './recurrence';

/** Hora em que a tela Hoje oferece fechar o dia. */
export const CLOSE_AT = '20:00';
/** O que ficou aberto hoje e ainda não tem outro momento: nem hora mais tarde, nem outro dia já previsto. */
export function leftovers(db: Db, today: Day, time: string): TaskItem[] {
  const day = get(db, 'day', `day:${today}`);
  if (time < CLOSE_AT || day?.closed) return [];
  return notDone(itemsOn(db, today)).filter((i) => !(i.task.time && i.task.time > time) && lastDay(i.task)! <= today);
}
/** Leva para amanhã. O que já se repete amanhã só pula hoje, para não aparecer em dobro. */
export const carry = (db: Db, c: Ctx, items: TaskItem[]): Change => items.flatMap((i) => {
  const to = addDays(c.today, 1);
  return i.occ && i.task.rule && i.task.date && occursOn(i.task.rule, i.task.date, to) ? skipItem(db, c, i) : moveItem(db, c, i, to);
});
export const closeDay = (db: Db, c: Ctx): Change => setDay(db, c, { closed: true });

/** Anotações que a pessoa pediu para rever, a partir do dia escolhido. */
export const notesBack = (db: Db, today: Day): Note[] => all(db, 'note').filter((n) => (!n.status || n.status === 'open') && !!n.showOn && n.showOn <= today && !!n.text.trim()).sort((a, b) => a.showOn!.localeCompare(b.showOn!));

/** Tarefas curtas que cabem no tempo. O que não tem duração conta como o tempo todo. `turn` troca a escolha. */
export function fits(db: Db, area: string, today: Day, minutes: number, turn = 0): TaskItem[] {
  const now = itemsOn(db, today).filter((i) => i.task.area === area);
  const others = all(db, 'task').filter((t) => t.area === area && isLive(t) && !now.some((i) => i.task.id === t.id)).map((t) => nextItem(db, t, today)).filter((i) => !!i);
  const rank = (i: TaskItem) => (!i.day || i.day < today ? 1 : daysBetween(today, i.day) + 1);
  const pool = [...notDone(now), ...others.filter((i) => !i.done && (!i.day || i.day <= addDays(today, 7))).sort((a, b) => rank(a) - rank(b))].filter((i) => !blockers(db, i.task).length && (i.task.minutes ?? minutes) <= minutes);
  const list = pool.length ? [...pool.slice(turn % pool.length), ...pool.slice(0, turn % pool.length)] : [];
  const out: TaskItem[] = [];
  let left = minutes;
  for (const i of list) { const n = i.task.minutes ?? minutes; if (n <= left && out.length < 3) { out.push(i); left -= n; } }
  return out;
}
/** Quando nada cabe inteiro: a tarefa de hoje que dá para só começar. */
export const starter = (db: Db, area: string, today: Day): TaskItem | undefined => notDone(itemsOn(db, today)).filter((i) => i.task.area === area && nextStep(i.task)).sort((a, b) => (a.task.minutes ?? 99) - (b.task.minutes ?? 99))[0];

/** Último dia em que uma tarefa que se repete foi feita. */
export const lastDone = (db: Db, t: Task): Day | undefined => (t.rule ? all(db, 'occurrence').reduce<Day | undefined>((last, o) => (o.taskId === t.id && o.status === 'done' && o.doneOn && o.doneOn > (last ?? '') ? o.doneOn : last), undefined) : undefined);
export const ago = (day: Day, today: Day): string => { const n = daysBetween(day, today); return n <= 0 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias`; };

/** "depois do café" ou "depois de escovar os dentes", do jeito que a pessoa escreveu. */
export const afterText = (after: string): string => { const t = after.trim().replace(/^depois\s+/i, ''); return `depois ${/^(de|do|da|dos|das|que)\s/i.test(t) ? t : `de ${t}`}`; };

/** O que vem a seguir em um projeto: a primeira tarefa aberta que não espera outra, ou a primeira etapa. */
export function nextInProject(db: Db, p: Project, today: Day): string | undefined {
  const open = all(db, 'task').filter((t) => t.projectId === p.id && isLive(t) && !blockers(db, t).length).map((t) => nextItem(db, t, today)).filter((i) => !!i && !i.done) as TaskItem[];
  return open.sort((a, b) => Number(b.task.status === 'doing') - Number(a.task.status === 'doing') || (a.day ?? '9').localeCompare(b.day ?? '9'))[0]?.task.title ?? p.stages.find((s) => !s.done)?.title;
}
/** Uma coisa só para fazer em uma área da vida. */
export function nextInArea(db: Db, area: string, today: Day): { title: string; item?: TaskItem; habit?: Habit; project?: Project } | undefined {
  const tasks = all(db, 'task').filter((t) => t.area === area && isLive(t) && !blockers(db, t).length).map((t) => nextItem(db, t, today)).filter((i) => !!i && !i.done) as TaskItem[];
  const item = tasks.sort((a, b) => (a.day ?? '8').localeCompare(b.day ?? '8') || (a.task.priority ?? 4) - (b.task.priority ?? 4))[0];
  if (item && item.day && item.day <= today) return { title: item.task.title, item };
  const habit = habits(db).find((h) => h.area === area && habitDue(h, today) && !tripOn(db, today) && !habitCounts(logOf(db, h.id, today)) && logOf(db, h.id, today)?.level !== 'rest');
  if (habit) return { title: habit.name, habit };
  if (item) return { title: item.task.title, item };
  for (const project of all(db, 'project')) if (project.area === area && project.status === 'open') { const title = nextInProject(db, project, today); if (title) return { title, project }; }
  return undefined;
}
/** Recado para o próximo dia de trabalho: só aparece no horário, e nunca no mesmo turno em que foi escrito. */
export function workNote(s: Settings, today: Day, now: Date): string | undefined {
  const n = s.workNote, w = s.work;
  if (!n?.text || !w || !worksOn(s, today)) return undefined;
  const [h, m] = w.start.split(':').map(Number), start = new Date(now); start.setHours(h, m, 0, 0);
  const [eh, em] = w.end.split(':').map(Number), end = new Date(now); end.setHours(eh, em, 0, 0);
  return now >= start && now < end && new Date(n.at) < start ? n.text : undefined;
}
