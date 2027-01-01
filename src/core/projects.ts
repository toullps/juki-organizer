import { toggleStage, type Change, type Ctx } from './actions';
import { blockers, isLive, nextItem, type TaskItem } from './items';
import { all, get, type Block, type BlockType, type Db, type Entry, type Head, type Project, type Step } from './model';
import { photoId } from './photo';
import type { Day } from './dates';
import type { Data, UsRow } from './us';

/** Um projeto é uma trilha de etapas, as tarefas de cada etapa e um cantinho com peças. O mesmo cantinho serve para um projeto só meu ou dos dois. */
export const STAGES = 'stages', NEXT = 'next', COVER = 'cover';
export const PIECES: Record<BlockType, { name: string; hint: string; tone: number }> = {
  words: { name: 'Palavras', hint: 'Uma por vez, para ir lembrando', tone: 0 },
  docs: { name: 'Livros e documentos', hint: 'Links de livros, PDFs e apostilas, com a página em que parou', tone: 1 },
  links: { name: 'Guardados', hint: 'Vídeos, páginas e ideias para ver depois', tone: 7 },
  song: { name: 'Aprender com uma música', hint: 'Uma música e três coisas para fazer com ela', tone: 4 },
  can: { name: 'Já consigo', hint: 'O que já deu certo, para olhar quando desanimar', tone: 3 },
  why: { name: 'Por que eu quero', hint: 'Uma frase sua', tone: 8 },
  photos: { name: 'Fotos', hint: 'Inspirações e o antes e depois', tone: 6 },
  buy: { name: 'Lista de compras', hint: 'O que falta comprar', tone: 2 },
  sizes: { name: 'Medidas', hint: 'Tamanhos, cores e números para consultar', tone: 5 },
  list: { name: 'Lista', hint: 'Uma lista com o nome que você quiser', tone: 9 },
  notes: { name: 'Anotações', hint: 'Anotações ligadas a este projeto', tone: 5 },
};
/** As que podem existir mais de uma vez. */
export const MANY: BlockType[] = ['list'];
export interface Kit { id: string; name: string; blocks: BlockType[]; steps: string[] }
export const KITS: Kit[] = [
  { id: 'learn', name: 'Aprender algo', blocks: ['docs', 'can', 'links', 'why'], steps: ['Escolher por onde aprender', 'Primeira aula', 'Praticar um pouco', 'Rever o que ficou', 'Usar de verdade'] },
  { id: 'make', name: 'Criar algo', blocks: ['photos', 'buy', 'links', 'why'], steps: ['Juntar ideias', 'Separar o material', 'Fazer um teste', 'Fazer', 'Mostrar para alguém'] },
  { id: 'place', name: 'Arrumar um lugar', blocks: ['photos', 'sizes', 'buy', 'links'], steps: ['Guardar ideias', 'Medir', 'Escolher as cores', 'Comprar', 'Montar'] },
  { id: 'event', name: 'Viagem ou evento', blocks: ['docs', 'buy', 'photos', 'links'], steps: ['Escolher o dia', 'Ver quanto custa', 'Reservar', 'Arrumar as coisas'] },
  { id: 'free', name: 'Outra coisa', blocks: ['links', 'why'], steps: [] },
];
const LANGUAGE = /corean|hangul|한국|ingl[eê]s|japon[eê]s|espanhol|franc[eê]s|italiano|alem[aã]o|mandarim|chin[eê]s|idioma|l[ií]ngua/i, KOREAN = /corean|hangul|한국/i;
/** As peças de começo. Um idioma ganha também palavras e música. */
export function startBlocks(kit: Kit, name: string): Block[] {
  const types: BlockType[] = kit.id === 'learn' && LANGUAGE.test(name) ? ['words', 'song', 'docs', 'can', 'links', 'why'] : kit.blocks;
  return types.map((type) => ({ id: type, type }));
}
export const stepIdeas = (kit: string | undefined, name: string): string[] => (KOREAN.test(name) ? ['Vogais', 'Consoantes', 'Ler sílabas', 'Dizer oi', 'Contar até 10', 'Ler um refrão'] : KITS.find((k) => k.id === kit)?.steps ?? []);
/** Palavra, o que quer dizer e como se fala. */
export const firstWords = (name: string): [string, string, string][] => (KOREAN.test(name) ? [['안녕', 'oi', 'annyeong'], ['고마워', 'valeu, entre amigos', 'gomawo'], ['네', 'sim', 'ne'], ['아니요', 'não', 'aniyo'], ['친구', 'amigo ou amiga', 'chingu'], ['노래', 'música', 'norae'], ['오늘', 'hoje', 'oneul'], ['물', 'água', 'mul'], ['밥', 'arroz, ou comida', 'bap'], ['사랑해', 'eu te amo', 'saranghae']] : []);
export const SONG_STEPS = ['Ouvir olhando a letra', 'Achar 3 palavras que eu sei', 'Cantar o refrão lendo'];
export const coverWord = (h: Head) => h.mark ?? (KOREAN.test(h.name) ? '한국어' : '');

const TURN = [0, 4, 2, 1, 3, 7, 6, 8, 9], GOTH = [0, 5, 8, 3, 6, 1, 4, 7, 9];
/** A cor escolhida; sem escolha, uma de cada vez, na ordem em que os projetos nasceram. */
export function projectTone(db: Db, p: Project, goth = false): number {
  if (p.tone !== undefined) return p.tone;
  const i = all(db, 'project').sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)).findIndex((x) => x.id === p.id);
  return (goth ? GOTH : TURN)[Math.max(0, i) % TURN.length];
}
/** As tarefas de cada etapa: primeiro a de agora, depois as sem etapa, as próximas e as que já passaram. */
export interface Group<T> { step?: Step; now?: boolean; items: T[] }
export function byStage<T>(steps: Step[], items: T[], stageOf: (t: T) => string | undefined): Group<T>[] {
  const ids = new Set(steps.map((s) => s.id)), now = steps.find((s) => !s.done), group = (step: Step): Group<T> => ({ step, items: items.filter((t) => stageOf(t) === step.id) });
  const loose = items.filter((t) => !ids.has(stageOf(t) ?? '')), rest = steps.filter((s) => s !== now).map(group);
  return [...(now ? [{ ...group(now), now: true }] : []), ...(loose.length || !now ? [{ items: loose }] : []), ...rest.filter((g) => !g.step!.done), ...rest.filter((g) => g.step!.done && g.items.length)];
}
/** Tarefa de uma etapa que ainda não chegou. */
const isLater = (steps: Step[], stage?: string) => { const now = steps.findIndex((s) => !s.done), at = steps.findIndex((s) => s.id === stage); return now >= 0 && at > now && !steps[at].done; };
/** No projeto dos dois: uma tarefa da etapa de agora, uma sem etapa ou a própria etapa. */
export function sharedNow(steps: Step[], tasks: Entry[]): { id: string; title: string; stage?: string } | undefined {
  const step = steps.find((s) => !s.done), open = tasks.filter((e) => e.block === NEXT && !e.done && !isLater(steps, e.stage)), e = open.find((x) => step && x.stage === step.id) ?? open[0];
  return e ? { id: e.id, title: e.title, stage: steps.find((s) => s.id === e.stage)?.title } : step && { id: step.id, title: step.title };
}
/** O que dá para fazer agora: uma tarefa livre da etapa de agora ou, sem tarefas, a própria etapa. As das próximas etapas esperam, a não ser que o dia delas tenha chegado. */
export interface Now { title: string; item?: TaskItem; step?: Step; /** Nome da etapa em que a tarefa fica. */ stage?: string }
export function nowIn(db: Db, p: Project, today: Day): Now | undefined {
  const open = all(db, 'task').filter((t) => t.projectId === p.id && isLive(t) && !blockers(db, t).length).map((t) => nextItem(db, t, today)).filter((i) => !!i && !i.done) as TaskItem[];
  const step = p.stages.find((s) => !s.done), due = (i: TaskItem) => !!i.day && i.day <= today, here = (i: TaskItem) => !!step && i.task.stageId === step.id;
  const item = open.filter((i) => i.task.status === 'doing' || due(i) || !isLater(p.stages, i.task.stageId))
    .sort((a, b) => Number(b.task.status === 'doing') - Number(a.task.status === 'doing') || Number(due(b)) - Number(due(a)) || Number(here(b)) - Number(here(a)) || (a.day ?? '9').localeCompare(b.day ?? '9') || a.task.createdAt.localeCompare(b.task.createdAt))[0];
  if (item) return { title: item.task.title, item, stage: p.stages.find((s) => s.id === item.task.stageId)?.title };
  return step && { title: step.title, step };
}
/** Na tela pequena aparecem poucas etapas: a de agora, uma antes e as próximas. */
export function windowOf(steps: Step[], max: number): { list: Step[]; before: number; after: number; now: number } {
  const now = steps.findIndex((s) => !s.done);
  const from = steps.length <= max ? 0 : Math.max(0, Math.min(steps.length - max, (now < 0 ? steps.length : now) - 1));
  const list = steps.slice(from, from + max);
  return { list, before: from, after: steps.length - from - list.length, now: now < 0 ? -1 : now - from };
}
/** Tempo de foco deste projeto: o das etapas e o das tarefas dele. */
export function focusIn(db: Db, id: string): { minutes: number; last?: Day } {
  const mine = all(db, 'focus').filter((f) => f.projectId === id || get(db, 'task', f.taskId)?.projectId === id);
  return { minutes: mine.reduce((n, f) => n + f.minutes, 0), last: mine.map((f) => f.date).sort().at(-1) };
}
export const sayMinutes = (n: number) => (n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`);

/* ---------- mudanças no projeto pessoal ---------- */
export const entryPhoto = (id: string) => photoId(`p-${id}`);
export const putEntry = (p: Project, e: Entry): Project => ({ ...p, entries: [...(p.entries ?? []), e] });
export const setEntry = (p: Project, id: string, f: Partial<Entry>): Project => ({ ...p, entries: (p.entries ?? []).map((e) => (e.id === id ? { ...e, ...f } : e)) });
export function dropEntry(db: Db, c: Ctx, p: Project, id: string): Change {
  const pic = get(db, 'photo', entryPhoto(id));
  return [{ ...p, entries: (p.entries ?? []).filter((e) => e.id !== id) }, ...(pic ? [{ ...pic, deletedAt: c.now }] : [])];
}
/** Apagar o projeto leva as fotos dele. As tarefas e anotações continuam. */
export const dropProject = (db: Db, c: Ctx, p: Project): Change => [{ ...p, deletedAt: c.now }, ...(p.entries ?? []).flatMap((e) => { const x = get(db, 'photo', entryPhoto(e.id)); return x ? [{ ...x, deletedAt: c.now }] : []; })];
export const finishStage = (db: Db, c: Ctx, id: string, stage: string): Change => { const p = get(db, 'project', id); return p?.stages.some((s) => s.id === stage && !s.done) ? toggleStage(db, c, p, stage) : []; };

/** O tipo de um link, só para o desenho ao lado dele. */
export type DocKind = 'book' | 'video' | 'doc' | 'page';
export function docKind(e: Pick<Entry, 'title' | 'link'>): DocKind {
  const u = e.link ?? '';
  if (/youtube\.|youtu\.be|vimeo\.|tiktok\./i.test(u)) return 'video';
  if (/\.(pdf|epub|mobi|azw3?)(\?|#|$)/i.test(u) || /books\.google|archive\.org|play\.google\.com\/(store\/)?books|ler\.amazon|read\.amazon|scribd|goodreads|skoob/i.test(u) || /\blivro|cap[ií]tulo/i.test(e.title)) return 'book';
  if (/docs\.google|drive\.google|notion\.|dropbox|onedrive|1drv\.ms|sharepoint|\.docx?(\?|$)/i.test(u)) return 'doc';
  return u ? 'page' : /\bpdf\b|apostila/i.test(e.title) ? 'doc' : 'page';
}

/* ---------- projeto dos dois ---------- */
/** No us, a capa do projeto é um item e cada coisa dentro dele é outro: assim os dois mexem ao mesmo tempo sem apagar o do outro. */
export const PROJ = 'proj';
export const sharedHeads = (items: UsRow[]): UsRow[] => items.filter((i) => i.kind === 'item' && i.data.list === PROJ && !i.parent);
export const headOf = (r: UsRow): Head => ({ ...r.data.head, name: r.data.title ?? '', status: r.data.head?.status ?? 'open' });
export const sharedEntries = (items: UsRow[], id: string): UsRow[] => items.filter((i) => i.kind === 'item' && i.data.list === PROJ && i.parent === id).sort((a, b) => (a.data.entry?.pos ?? 0) - (b.data.entry?.pos ?? 0) || a.at.localeCompare(b.at));
export const entryOf = (r: UsRow): Entry => ({ ...r.data.entry, id: r.id, block: r.data.entry?.block ?? '', title: r.data.title ?? '', photo: r.data.photo });
export function entryData(e: Partial<Entry>): Data { const { title, photo, id: _, ...entry } = e; return { list: PROJ, title, photo, entry }; }
export function headData(h: Head): Data { const { name, ...head } = h; return { list: PROJ, title: name, head }; }
/** O que mudou entre duas ordens da trilha. */
export function stepsDiff(old: Step[], next: Step[]): { add: (Step & { pos: number })[]; drop: string[]; edit: { id: string; f: { title?: string; pos: number } }[] } {
  const was = new Map(old.map((s, i) => [s.id, { s, i }])), now = new Set(next.map((s) => s.id));
  return {
    add: next.flatMap((s, pos) => (was.has(s.id) ? [] : [{ ...s, pos }])),
    drop: old.filter((s) => !now.has(s.id)).map((s) => s.id),
    edit: next.flatMap((s, pos) => { const o = was.get(s.id); return o && (o.i !== pos || o.s.title !== s.title) ? [{ id: s.id, f: { title: s.title, pos } }] : []; }),
  };
}
