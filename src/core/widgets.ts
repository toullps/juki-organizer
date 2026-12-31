import type { Change, Ctx } from './actions';
import { remove, saveSettings } from './actions';
import type { Day } from './dates';
import { daysBetween } from './dates';
import { get, settingsOf, type Db, type Mode, type Settings, type Widget, type WidgetType } from './model';
import { photoId } from './photo';

/** Os cartões da tela Hoje: o que existe, o tamanho com que cada um chega e a ordem escolhida pela pessoa. */
export interface WidgetInfo { type: WidgetType; name: string; hint: string; w: number; h: number; /** Pode haver mais de um. */ many?: boolean; /** Só aparece se esta página do menu estiver ligada. */ needs?: string }
export const GROUPS: [string, WidgetInfo[]][] = [
  ['Para o dia', [
    { type: 'start', name: 'Por onde começar', hint: 'Uma sugestão por vez', w: 2, h: 1 },
    { type: 'today', name: 'Tarefas de hoje', hint: 'As três do dia e um campo para anotar', w: 2, h: 2 },
    { type: 'care', name: 'Cuidados', hint: 'Seus hábitos de hoje', w: 4, h: 1, needs: 'habitos' },
    { type: 'calendar', name: 'Calendário', hint: 'O mês, com pontinhos nos dias marcados', w: 2, h: 3 },
    { type: 'next', name: 'Vem aí', hint: 'Próximos compromissos, contas e prazos', w: 2, h: 1 },
    { type: 'timer', name: 'Timer', hint: 'Um círculo para focar sem escolher tarefa', w: 1, h: 2 },
    { type: 'memo', name: 'Recado', hint: 'Um papelzinho para escrever', w: 1, h: 1, many: true },
  ]],
  ['Para deixar bonito', [
    { type: 'photo', name: 'Foto', hint: 'Uma foto sua', w: 1, h: 2, many: true },
    { type: 'quote', name: 'Frase', hint: 'Suas frases, uma por dia', w: 2, h: 1, many: true },
    { type: 'sticker', name: 'Enfeite', hint: 'Um desenhinho em pixel art', w: 1, h: 1, many: true },
    { type: 'clock', name: 'Relógio', hint: 'A hora, bem grande', w: 1, h: 1 },
  ]],
  ['Das suas coisas', [
    { type: 'projects', name: 'Projetos', hint: 'Os três mais recentes', w: 2, h: 1, needs: 'projetos' },
    { type: 'goals', name: 'Metas', hint: 'Como estão indo', w: 2, h: 1, needs: 'metas' },
    { type: 'media', name: 'Lendo, vendo e jogando', hint: 'O que está em andamento na biblioteca', w: 2, h: 1, needs: 'biblioteca' },
    { type: 'kpop', name: 'K-pop', hint: 'O que vem aí dos seus artistas', w: 2, h: 1, needs: 'kpop' },
    { type: 'wish', name: 'Wishlist', hint: 'Seus desejos favoritos', w: 2, h: 1, needs: 'wishlist' },
    { type: 'money', name: 'Dinheiro', hint: 'Quanto deve sobrar no mês', w: 1, h: 1, needs: 'dinheiro' },
    { type: 'count', name: 'Falta quanto', hint: 'Dias até um show, uma viagem, uma estreia', w: 1, h: 1, many: true },
    { type: 'links', name: 'Atalhos', hint: 'Links para outros apps e sites', w: 1, h: 1, many: true },
  ]],
];
const INFO = new Map(GROUPS.flatMap(([, l]) => l).map((i) => [i.type, i]));
export const infoOf = (t: WidgetType): WidgetInfo => INFO.get(t)!;
const card = (type: WidgetType, w: number, h: number): Widget => ({ id: type, type, w, h });
export const DEFAULT_HOME: Widget[] = [card('start', 2, 1), card('calendar', 2, 3), card('today', 2, 2), card('care', 4, 1)];
/** No celular a lista vem antes do calendário. */
export const PHONE_HOME: Widget[] = [DEFAULT_HOME[0], DEFAULT_HOME[2], DEFAULT_HOME[3], DEFAULT_HOME[1]];
export const SIZES: [string, string, number, number][] = [['p', 'Pequeno', 1, 1], ['a', 'Alto', 1, 2], ['m', 'Médio', 2, 1], ['g', 'Grande', 2, 2], ['l', 'Largo', 4, 1]];
export const clamp = (n: number) => Math.min(4, Math.max(1, Math.round(n) || 1));

/** Ignora cartões que esta versão não conhece, sem apagá-los. */
export const homeOf = (s: Settings, phone = false): Widget[] => (s.home ?? (phone ? PHONE_HOME : DEFAULT_HOME)).filter((w) => INFO.has(w.type));
const HIDE: Record<Mode, WidgetType[] | undefined> = { complete: undefined, essential: ['start', 'today'], light: ['start', 'today', 'care', 'photo', 'quote', 'sticker'] };
export const shownIn = (list: Widget[], mode: Mode, s: Settings): Widget[] => list.filter((w) => (!HIDE[mode] || HIDE[mode]!.includes(w.type)) && !s.hidden.includes(infoOf(w.type).needs ?? ''));

const raw = (db: Db) => settingsOf(db).home ?? DEFAULT_HOME;
export const saveHome = (db: Db, c: Ctx, home: Widget[]): Change => saveSettings(db, c, { home });
export function addWidget(db: Db, c: Ctx, type: WidgetType): Change {
  const i = infoOf(type), list = raw(db);
  if (!i.many && list.some((w) => w.type === type)) return [];
  return saveHome(db, c, [...list, { id: i.many ? c.id() : type, type, w: i.w, h: i.h }]);
}
export const setWidget = (db: Db, c: Ctx, id: string, patch: Partial<Omit<Widget, 'id' | 'type'>>): Change =>
  saveHome(db, c, raw(db).map((w) => (w.id === id ? { ...w, ...patch, w: clamp(patch.w ?? w.w), h: clamp(patch.h ?? w.h) } : w)));
/** A foto do cartão vai junto, e volta junto se a pessoa desfizer. */
export function removeWidget(db: Db, c: Ctx, id: string): Change {
  const photo = get(db, 'photo', photoId(`w-${id}`));
  return [...saveHome(db, c, raw(db).filter((w) => w.id !== id)), ...(photo ? remove(c, photo) : [])];
}
/** Põe um cartão no lugar de outro; os do meio andam. */
export function reorder<T extends { id: string }>(list: T[], id: string, over: string): T[] {
  const from = list.findIndex((w) => w.id === id), to = list.findIndex((w) => w.id === over);
  if (from < 0 || to < 0 || from === to) return list;
  const out = [...list];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
}
export function orderWidgets(db: Db, c: Ctx, ids: string[]): Change {
  const rank = (w: Widget) => { const n = ids.indexOf(w.id); return n < 0 ? 99 : n; };
  return saveHome(db, c, [...raw(db)].sort((a, b) => rank(a) - rank(b)));
}

/** Frases da casa, usadas enquanto a pessoa não escreve as dela. */
export const PHRASES = ['Um passo de cada vez.', 'Pequeno também conta.', 'Dá para recomeçar a qualquer hora.', 'Feito é melhor que perfeito.', 'Descansar faz parte.', 'Hoje só precisa de uma coisa.', 'Devagar ainda é andar.'];
export function phraseOf(text: string | undefined, day: Day): string {
  const own = (text ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const list = own.length ? own : PHRASES;
  return list[((daysBetween('2027-01-01', day) % list.length) + list.length) % list.length];
}
/** Só endereços da web viram link. */
export function safeUrl(text: string): string | undefined {
  const t = text.trim();
  if (!t) return undefined;
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined; } catch { return undefined; }
}
