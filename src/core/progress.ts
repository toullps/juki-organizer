import type { Change, Ctx } from './actions';
import { addDays, addMonths, daysBetween, longDay, MONTHS, monthStart, shortDay, weekStart, type Day } from './dates';
import { doneDay, habitCounts, taskView } from './items';
import { grant } from './ledger';
import { all, get, type Db, type Media, type Period, type Review } from './model';
import { quarterOf } from './goals';

/** Dez níveis para o ano, pensados para uma rotina com pausas. */
export const LEVELS: { name: string; xp: number; text: string; icon: 'soma' | 'laco' | 'livro' | 'sol' | 'musica' | 'lua' | 'desejo' | 'pontos' | 'favorito' | 'coroa' }[] = [
  { name: 'Primeira fita', xp: 0, text: 'Todo laço começa com uma volta só.', icon: 'laco' },
  { name: 'Página aberta', xp: 150, text: 'Você já tem de onde continuar.', icon: 'livro' },
  { name: 'Broto', xp: 450, text: 'Cresceu devagar, e cresceu.', icon: 'sol' },
  { name: 'Caixinha de música', xp: 900, text: 'O seu ritmo tem som próprio.', icon: 'musica' },
  { name: 'Luz de lua', xp: 1500, text: 'Dias calmos também contam.', icon: 'lua' },
  { name: 'Coração de cetim', xp: 2400, text: 'Cuidar de você virou caminho.', icon: 'desejo' },
  { name: 'Brilho', xp: 3500, text: 'Olhe quanta coisa já passou por aqui.', icon: 'pontos' },
  { name: 'Estrela guia', xp: 4800, text: 'Você sabe voltar. Isso é raro.', icon: 'favorito' },
  { name: 'Grande baile', xp: 6200, text: 'O ano dançou no seu passo.', icon: 'musica' },
  { name: 'Coroa de laços', xp: 8000, text: 'O ano inteiro, do seu jeito.', icon: 'coroa' },
];
export function levelOf(xp: number) {
  const n = LEVELS.filter((l) => xp >= l.xp).length || 1;
  const next = LEVELS[n];
  return { n, level: LEVELS[n - 1], next, left: next ? next.xp - xp : 0, part: next ? Math.max(0, (xp - LEVELS[n - 1].xp) / (next.xp - LEVELS[n - 1].xp)) : 1 };
}
/** Dias com algo feito, em ordem. */
export function activeDays(db: Db): Day[] {
  const days = new Set<Day>();
  for (const i of taskView(db, 'done', '')) { const d = doneDay(db, i); if (d) days.add(d); }
  for (const l of all(db, 'habitLog')) if (habitCounts(l)) days.add(l.date);
  for (const f of all(db, 'focus')) days.add(f.date);
  for (const l of all(db, 'mediaLog')) if (l.amount > 0) days.add(l.date);
  return [...days].sort();
}
const min = (list: (Day | undefined)[]) => list.filter((d): d is Day => !!d).sort()[0];
const made = (iso: string): Day => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export interface Badge { name: string; text: string; on?: Day }
/** Conquistas calculadas dos registros. Não valem pontos e nunca somem por causa de uma pausa. */
export function badges(db: Db): Badge[] {
  const days = activeDays(db);
  const finished = (shelf: string) => min(all(db, 'media').filter((m) => m.shelf === shelf).flatMap((m) => m.finishes));
  const change = all(db, 'goalLog').filter((l) => l.type === 'change' && !['Alcançada', 'Retomada'].includes(l.text ?? ''));
  return [
    { name: 'Comecei', text: 'A primeira coisa feita', on: days[0] },
    { name: 'Voltei', text: 'Retomar depois de uma pausa', on: days.find((d, i) => i > 0 && daysBetween(days[i - 1], d) >= 4) },
    { name: 'O mínimo contou', text: 'Fazer a versão mínima de um hábito', on: min(all(db, 'habitLog').filter((l) => l.level === 'minimum').map((l) => l.date)) },
    { name: 'Dia de descanso', text: 'Marcar um descanso', on: min(all(db, 'habitLog').filter((l) => l.level === 'rest').map((l) => l.date)) },
    { name: 'Mudei de ideia', text: 'Adaptar, pausar ou soltar uma meta', on: min(change.map((l) => l.date)) },
    { name: 'Cheguei lá', text: 'Alcançar uma meta', on: min(all(db, 'goalLog').filter((l) => l.type === 'change' && l.text === 'Alcançada' && get(db, 'goal', l.goalId)?.status === 'done').map((l) => l.date)) },
    { name: 'Fiz do meu jeito', text: 'Concluir um projeto', on: min(all(db, 'project').map((p) => p.doneOn)) },
    { name: 'Última página', text: 'Terminar um livro', on: finished('book') },
    { name: 'Só mais um capítulo', text: 'Terminar uma fanfic', on: finished('fic') },
    { name: 'Créditos finais', text: 'Finalizar um jogo', on: finished('game') },
    { name: 'Cofrinho', text: 'Guardar para algo que você quer', on: min(all(db, 'jarMove').filter((m) => m.cents > 0).map((m) => m.date)) },
    { name: 'Um presente', text: 'Resgatar uma recompensa', on: min(all(db, 'redeem').map((r) => r.date)) },
    { name: 'Olhei para trás', text: 'Guardar uma revisão', on: min(all(db, 'review').filter((r) => r.done).map((r) => made(r.createdAt))) },
  ];
}

export function periodOf(p: Period, day: Day): { start: Day; end: Day; name: string } {
  const y = day.slice(0, 4);
  if (p === 'day') return { start: day, end: day, name: longDay(day) };
  if (p === 'week') { const start = weekStart(day), end = addDays(start, 6); return { start, end, name: `${shortDay(start)} a ${shortDay(end)}` }; }
  if (p === 'month') { const start = monthStart(day); return { start, end: addDays(addMonths(start, 1), -1), name: `${MONTHS[Number(day.slice(5, 7)) - 1]} de ${y}` }; }
  if (p === 'quarter') { const q = quarterOf(day); const start = `${y}-${String(q * 3 - 2).padStart(2, '0')}-01`; return { start, end: addDays(addMonths(start, 3), -1), name: `${q}º trimestre de ${y}` }; }
  return { start: `${y}-01-01`, end: `${y}-12-31`, name: `Ano de ${y}` };
}
export const stepPeriod = (p: Period, day: Day, n: number): Day => (p === 'day' ? addDays(day, n) : p === 'week' ? addDays(day, 7 * n) : addMonths(monthStart(day), n * (p === 'month' ? 1 : p === 'quarter' ? 3 : 12)));

export interface Summary { tasks: string[]; habits: [string, number][]; days: number; focus: number; projects: string[]; goals: string[]; media: Media[]; read: [string, number][]; xp: number; points: number; rewards: string[] }
/** Tudo o que os registros já contam sobre um período. */
export function summary(db: Db, from: Day, to: Day): Summary {
  const inside = (d?: Day) => !!d && d >= from && d <= to;
  const habits = new Map<string, number>();
  for (const l of all(db, 'habitLog')) if (inside(l.date) && habitCounts(l)) { const h = get(db, 'habit', l.habitId); if (h) habits.set(h.name, (habits.get(h.name) ?? 0) + 1); }
  const read = new Map<string, number>();
  for (const l of all(db, 'mediaLog')) if (inside(l.date) && l.unit !== '%') read.set(l.unit, (read.get(l.unit) ?? 0) + l.amount);
  const lines = all(db, 'ledger').filter((l) => inside(l.date));
  return {
    tasks: taskView(db, 'done', to).filter((i) => inside(doneDay(db, i))).map((i) => i.task.title),
    habits: [...habits].sort((a, b) => b[1] - a[1]),
    days: activeDays(db).filter(inside).length,
    focus: all(db, 'focus').filter((f) => inside(f.date)).reduce((n, f) => n + f.minutes, 0),
    projects: all(db, 'project').filter((p) => inside(p.doneOn)).map((p) => p.name),
    goals: [...new Set(all(db, 'goalLog').filter((l) => inside(l.date) && l.text === 'Alcançada').map((l) => get(db, 'goal', l.goalId)).filter((g) => g?.status === 'done').map((g) => g!.name))],
    media: all(db, 'media').filter((m) => m.finishes.some(inside)),
    read: [...read].filter(([, n]) => n > 0),
    xp: lines.reduce((n, l) => n + l.xp, 0),
    points: lines.reduce((n, l) => n + Math.max(0, l.source.startsWith('redeem:') ? 0 : l.points), 0) + lines.filter((l) => l.points < 0 && !l.source.startsWith('redeem:')).reduce((n, l) => n + l.points, 0),
    rewards: all(db, 'redeem').filter((r) => inside(r.date)).map((r) => r.title),
  };
}
export const reviewId = (p: Period, start: Day) => `review:${p}:${start}`;
export function saveReview(db: Db, c: Ctx, p: Period, start: Day, fields: Partial<Pick<Review, 'text' | 'feel' | 'done'>>): Change {
  const id = reviewId(p, start);
  const old = get(db, 'review', id);
  return [{ ...(old ?? { ...c.base(id), kind: 'review' as const, period: p, start }), ...fields }, ...(fields.done ? grant(db, c, 'review', id, 'Revisão', c.today) : [])];
}
