import type { Change, Ctx } from './actions';
import { addMonths, addDays, type Day } from './dates';
import { habitCounts, isLive, projectProgress } from './items';
import { grant, revoke } from './ledger';
import { all, get, START, type Db, type Goal, type GoalLog, type GoalSource, type Habit, type Project, type Task } from './model';
import { debtPaid, jarBalance, jarGoal } from './money';

export const TYPES: [Goal['type'], string, string][] = [
  ['done', 'Fazer ou não', 'Só marcar quando acontecer'],
  ['steps', 'Por etapas', 'Etapas, tarefas e projetos ligados'],
  ['number', 'Uma quantidade', 'Livros, páginas, horas ou outra medida'],
  ['habit', 'Frequência', 'Quantas vezes um hábito acontece'],
  ['money', 'Dinheiro', 'Uma reserva ou uma dívida'],
  ['feel', 'Como me sinto', 'Sem número, só um registro de vez em quando'],
];
export const SOURCES: [GoalSource, string, string][] = [
  ['manual', 'Eu anoto', ''], ['book', 'Livros lidos', 'livros'], ['pages', 'Páginas', 'páginas'], ['chapters', 'Capítulos', 'capítulos'], ['sessions', 'Dias de leitura', 'dias'],
  ['fic', 'Fanfics lidas', 'fanfics'], ['game', 'Jogos finalizados', 'jogos'], ['show', 'Séries e filmes vistos', 'séries e filmes'], ['focus', 'Horas de foco', 'horas'],
];
export const quarterOf = (d: Day) => (Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1) as 1 | 2 | 3 | 4;
export const newGoal = (c: Ctx, name: string): Goal => ({ ...c.base(), kind: 'goal', name: name.trim(), status: 'open', type: 'done', stages: [], from: c.today < START ? START : c.today });
export const goalTasks = (db: Db, id: string): Task[] => all(db, 'task').filter((t) => t.goalId === id && t.status !== 'cancelled' && t.status !== 'archived');
export const goalProjects = (db: Db, id: string): Project[] => all(db, 'project').filter((p) => p.goalId === id && p.status !== 'archived');
export const goalHabits = (db: Db, id: string): Habit[] => all(db, 'habit').filter((h) => h.goalId === id);
export const goalLogs = (db: Db, id: string): GoalLog[] => all(db, 'goalLog').filter((l) => l.goalId === id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

/** Total de uma fonte em um período, sempre contado dos registros. */
export function countSource(db: Db, source: GoalSource, from: Day, to: Day): number {
  const inside = (d: Day) => d >= from && d <= to;
  if (source === 'focus') return Math.round(all(db, 'focus').filter((f) => inside(f.date)).reduce((n, f) => n + f.minutes, 0) / 6) / 10;
  if (source === 'pages' || source === 'chapters' || source === 'sessions') {
    const reading = all(db, 'mediaLog').filter((l) => inside(l.date) && ['book', 'fic'].includes(get(db, 'media', l.mediaId)?.shelf ?? ''));
    if (source !== 'sessions') return Math.max(0, reading.filter((l) => l.unit === (source === 'pages' ? 'páginas' : 'capítulos')).reduce((n, l) => n + l.amount, 0));
    const days = new Map<Day, number>();
    for (const l of reading) days.set(l.date, (days.get(l.date) ?? 0) + l.amount);
    return [...days.values()].filter((n) => n > 0).length;
  }
  if (source === 'manual') return 0;
  return all(db, 'media').filter((m) => m.shelf === source).reduce((n, m) => n + m.finishes.filter(inside).length, 0);
}
export interface Progress { now: number; total?: number; money?: boolean; unit?: string }
export function goalProgress(db: Db, g: Goal, today: Day): Progress | undefined {
  const to = g.deadline && g.deadline < today ? g.deadline : today;
  switch (g.type) {
    case 'done': case 'feel': return undefined;
    case 'steps': {
      const tasks = goalTasks(db, g.id).filter((t) => !t.rule);
      const parts = goalProjects(db, g.id).map((p) => { const n = projectProgress(db, p.id); return p.status === 'done' ? 1 : n.total ? n.done / n.total : 0; });
      return { now: g.stages.filter((s) => s.done).length + tasks.filter((t) => t.status === 'done').length + parts.reduce((a, b) => a + b, 0), total: g.stages.length + tasks.length + parts.length, unit: 'partes' };
    }
    case 'number': {
      const source = g.source ?? 'manual';
      const now = source === 'manual' ? all(db, 'goalLog').filter((l) => l.goalId === g.id && l.type === 'amount').reduce((n, l) => n + (l.value ?? 0), 0) : countSource(db, source, g.from, to);
      return { now, total: g.target, unit: source === 'manual' ? g.unit : SOURCES.find((s) => s[0] === source)![2] };
    }
    case 'habit': return { now: all(db, 'habitLog').filter((l) => l.habitId === g.refId && l.date >= g.from && l.date <= to && habitCounts(l)).length, total: g.target, unit: 'vezes' };
    case 'money': {
      const jar = get(db, 'jar', g.refId);
      if (jar) return { now: Math.max(0, jarBalance(db, jar.id)), total: jarGoal(db, jar) ?? g.target, money: true };
      const debt = get(db, 'debt', g.refId);
      return debt ? { now: debtPaid(db, debt), total: debt.total, money: true } : { now: 0, total: undefined, money: true };
    }
  }
}
const source = (g: Goal) => `goal:${g.id}`;
export function setGoalStatus(db: Db, c: Ctx, g: Goal, status: Goal['status'], text?: string): Change {
  if (status === g.status) return [];
  const pts = status === 'done' ? grant(db, c, 'goal', source(g), g.name, c.today) : g.status === 'done' ? revoke(db, c, source(g)) : [];
  const words = { open: 'Retomada', paused: 'Em pausa', done: 'Alcançada', dropped: 'Deixada para trás, por escolha' };
  return [{ ...g, status }, logGoal(c, g.id, { type: 'change', text: text ?? words[status] }), ...pts];
}
export const logGoal = (c: Ctx, goalId: string, fields: Pick<GoalLog, 'type' | 'value' | 'text'>): GoalLog => ({ ...c.base(), kind: 'goalLog', goalId, date: c.today, ...fields });
/** Mudar o rumo fica no histórico, com o valor antigo. */
export const adapt = (c: Ctx, g: Goal, fields: Partial<Goal>, text: string): Change => [{ ...g, ...fields }, logGoal(c, g.id, { type: 'change', text })];
export function toggleGoalStage(db: Db, c: Ctx, g: Goal, stageId: string): Change {
  const s = g.stages.find((x) => x.id === stageId);
  if (!s) return [];
  const key = `goalstage:${g.id}:${stageId}`;
  return [{ ...g, stages: g.stages.map((x) => (x.id === stageId ? { ...x, done: !x.done } : x)) }, ...(s.done ? revoke(db, c, key) : grant(db, c, 'stage', key, s.title, c.today))];
}
/** O que fazer a seguir: a primeira tarefa aberta ou a primeira etapa. */
export function nextAction(db: Db, g: Goal): { title: string; task?: Task } | undefined {
  const projects = new Set(goalProjects(db, g.id).map((p) => p.id));
  const t = all(db, 'task').filter((x) => isLive(x) && (x.goalId === g.id || (x.projectId && projects.has(x.projectId)))).sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9') || a.createdAt.localeCompare(b.createdAt))[0];
  const s = g.stages.find((x) => !x.done);
  return t ? { title: t.title, task: t } : s ? { title: s.title } : undefined;
}
export const monthEnds = (month: string): [Day, Day] => [`${month}-01`, addDays(addMonths(`${month}-01`, 1), -1)];
