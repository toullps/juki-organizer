import { toneOf } from './category';
import { type Day } from './dates';
import { goalLogs, goalProgress, goalProjects, goalTasks } from './goals';
import { all, type Db, type Goal } from './model';
import { brl } from './money';

/** O caminho das metas: uma bandeirinha por meta, e o bonequinho anda conforme elas são alcançadas. */
export interface Stop { id: string; label: string; done: boolean; tone: number; /** Quanto desta já andou, de 0 a 1. */ part: number }
export interface Walk { stops: Stop[]; /** Onde o bonequinho está: 2 é na segunda bandeirinha. */ at: number; done: number }

export const goalTone = (db: Db, g: Goal) => { const t = toneOf(db, g.area ?? g.name); return !g.area && t === 5 ? 9 : t; };
export const goalPart = (db: Db, g: Goal, today: Day): number => { const p = goalProgress(db, g, today); return p?.total ? Math.max(0, Math.min(1, p.now / p.total)) : 0; };
/** O dia em que foi alcançada: a última mudança do histórico. */
const doneOn = (db: Db, g: Goal): string => goalLogs(db, g.id).find((l) => l.type === 'change')?.date ?? g.updatedAt.slice(0, 10);

/** Alcançadas neste ano primeiro, depois as abertas, da mais adiantada para a menos. Em pausa e deixadas ficam fora, sem contar contra. */
export function goalWalk(db: Db, today: Day): Walk {
  const stop = (g: Goal, done: boolean): Stop => ({ id: g.id, label: g.name, done, tone: goalTone(db, g), part: done ? 1 : goalPart(db, g, today) });
  const goals = all(db, 'goal').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const won = goals.filter((g) => g.status === 'done').map((g) => ({ g, on: doneOn(db, g) })).filter((x) => x.on.slice(0, 4) === today.slice(0, 4)).sort((a, b) => a.on.localeCompare(b.on)).map((x) => stop(x.g, true));
  const open = goals.filter((g) => g.status === 'open').map((g) => stop(g, false)).sort((a, b) => b.part - a.part);
  // Cada avanço vale uns passinhos, mas só chega na bandeirinha quem alcança a meta.
  return { stops: [...won, ...open], at: won.length + (open[0]?.part ?? 0) * 0.8, done: won.length };
}

/** O caminho de uma meta só: as etapas dela, ou quatro paradas até a quantidade combinada. */
export function oneWalk(db: Db, g: Goal, today: Day): Walk | undefined {
  const p = goalProgress(db, g, today), tone = goalTone(db, g);
  if (!p?.total) return undefined;
  if (g.type === 'steps') {
    const parts = [...g.stages.map((s) => ({ id: s.id, label: s.title, done: s.done })), ...goalTasks(db, g.id).filter((t) => !t.rule).map((t) => ({ id: t.id, label: t.title, done: t.status === 'done' })), ...goalProjects(db, g.id).map((x) => ({ id: x.id, label: x.name, done: x.status === 'done' }))];
    const stops = [...parts.filter((x) => x.done), ...parts.filter((x) => !x.done)].map((x): Stop => ({ ...x, tone, part: x.done ? 1 : 0 }));
    const done = stops.filter((s) => s.done).length;
    return { stops, done, at: done === stops.length ? done : Math.min(done + 0.8, p.now) };
  }
  const n = p.money || p.total >= 4 ? 4 : Math.max(1, Math.round(p.total)), total = p.total, at = Math.max(0, Math.min(n, (p.now / total) * n));
  const say = (v: number) => (p.money ? brl(Math.round(v)) : `${String(Math.round(v * 10) / 10).replace('.', ',')} ${p.unit ?? ''}`.trim());
  return { stops: Array.from({ length: n }, (_, i): Stop => ({ id: String(i), label: say((total * (i + 1)) / n), done: at >= i + 1, tone, part: 0 })), at, done: Math.floor(at) };
}

/** Modelos para começar: só o tipo e a conta já prontos, a pessoa muda o que quiser. */
export const IDEAS: [string, Partial<Goal>][] = [
  ['Ler 12 livros', { type: 'number', source: 'book', target: 12 }], ['Juntar dinheiro para algo', { type: 'money' }], ['Terminar um projeto', { type: 'steps' }],
  ['Ver 20 filmes e séries', { type: 'number', source: 'show', target: 20 }], ['Criar um hábito novo', { type: 'habit', target: 50 }], ['Fazer 30 horas de foco', { type: 'number', source: 'focus', target: 30 }], ['Viver uma coisa nova', { type: 'done' }],
];
