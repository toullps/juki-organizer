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
    { type: 'water', name: 'Água', hint: 'Quanto você bebeu hoje', w: 2, h: 1, needs: 'alimentacao' },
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
export const DEFAULT_HOME: Widget[] = [card('start', 2, 1), card('calendar', 2, 3), card('today', 2, 2), card('care', 4, 1), card('water', 2, 1)];
/** No celular são duas colunas: a lista inteira em cima e os menores lado a lado. */
export const PHONE_HOME: Widget[] = [card('today', 2, 1), card('start', 1, 1), card('next', 1, 1), card('care', 2, 1), card('water', 2, 1), card('money', 1, 1), card('media', 1, 1), card('kpop', 2, 1)];
/** Cartões que só funcionam na largura toda do celular. */
const WIDE: WidgetType[] = ['today', 'care', 'water', 'calendar', 'kpop', 'wish'];
export const SIZES: [string, string, number, number][] = [['p', 'Pequeno', 1, 1], ['a', 'Alto', 1, 2], ['m', 'Médio', 2, 1], ['g', 'Grande', 2, 2], ['l', 'Largo', 4, 1]];
export const PHONE_SIZES: typeof SIZES = [['p', 'Pequeno', 1, 1], ['a', 'Alto', 1, 2], ['l', 'Largo', 2, 1], ['g', 'Grande', 2, 2]];
export const clamp = (n: number) => Math.min(4, Math.max(1, Math.round(n) || 1));

/** Ignora cartões que esta versão não conhece, sem apagá-los. */
const rawHome = (s: Settings, phone = false): Widget[] => withWater(phone ? s.phoneHome ?? firstPhone(s.home) : s.home ?? DEFAULT_HOME, s, phone);
/** A água deixou de ser hábito: quem já tinha arrumado a tela recebe o cartão ao lado dos cuidados, até tirar. Contas convidadas escolhem. */
function withWater(list: Widget[], s: Settings, phone: boolean): Widget[] {
  const invited = s.kpop?.groups !== undefined || s.kpop?.utts !== undefined, saved = phone ? s.phoneHome : s.home;
  if (saved?.some((w) => w.type === 'water')) return list;
  const rest = list.filter((w) => w.type !== 'water');
  if (s.noWater || invited) return rest;
  const at = rest.findIndex((w) => w.type === 'care') + 1 || rest.length;
  return [...rest.slice(0, at), card('water', 2, 1), ...rest.slice(at)];
}
export const homeOf = (s: Settings, phone = false): Widget[] => rawHome(s, phone).filter((w) => INFO.has(w.type));
/** Enquanto a pessoa não arruma o celular: os do começo e, depois deles, os que ela pôs no computador. */
function firstPhone(home: Widget[] = []): Widget[] {
  const mine = (w: Widget): Widget => ({ ...w, w: WIDE.includes(w.type) || w.w > 2 ? 2 : 1, h: Math.min(2, w.h) });
  return [...PHONE_HOME, ...home.filter((w) => !PHONE_HOME.some((p) => p.type === w.type)).map((w) => (w.type === 'calendar' ? { ...mine(w), h: 1 } : mine(w)))];
}
const HIDE: Record<Mode, WidgetType[] | undefined> = { complete: undefined, essential: ['start', 'today'], light: ['start', 'today', 'care', 'water', 'photo', 'quote', 'sticker'] };
export const shownIn = (list: Widget[], mode: Mode, s: Settings): Widget[] => list.filter((w) => (!HIDE[mode] || HIDE[mode]!.includes(w.type)) && !s.hidden.includes(infoOf(w.type).needs ?? ''));

export const saveHome = (db: Db, c: Ctx, home: Widget[], phone = false): Change => saveSettings(db, c, phone ? { phoneHome: home } : { home });
export function addWidget(db: Db, c: Ctx, type: WidgetType, phone = false): Change {
  const i = infoOf(type), list = rawHome(settingsOf(db), phone);
  if (!i.many && list.some((w) => w.type === type)) return [];
  return saveHome(db, c, [...list, { id: i.many ? c.id() : type, type, w: phone ? (WIDE.includes(type) ? 2 : 1) : i.w, h: phone ? (type === 'photo' ? 2 : 1) : i.h }], phone);
}
/** Tamanho vale só para a tela em que foi mudado; texto, data e cor valem nas duas. */
export function setWidget(db: Db, c: Ctx, id: string, { w, h, ...rest }: Partial<Omit<Widget, 'id' | 'type'>>, phone = false): Change {
  const s = settingsOf(db);
  const edit = (list: Widget[], size: boolean, most: number) => list.map((x) => (x.id === id ? { ...x, ...rest, ...(size ? { w: Math.min(most, clamp(w ?? x.w)), h: clamp(h ?? x.h) } : {}) } : x));
  const touch = (list: Widget[] | undefined, mine: boolean) => mine || (!!Object.keys(rest).length && !!list?.some((x) => x.id === id));
  const big = touch(s.home, !phone), small = touch(s.phoneHome, phone);
  return saveSettings(db, c, { ...(big ? { home: edit(rawHome(s), !phone, 4) } : {}), ...(small ? { phoneHome: edit(rawHome(s, true), phone, 2) } : {}) });
}
/** A foto do cartão vai junto, e volta junto se a pessoa desfizer. Se ela ainda aparece na outra tela, fica. */
export function removeWidget(db: Db, c: Ctx, id: string, phone = false): Change {
  const s = settingsOf(db), photo = get(db, 'photo', photoId(`w-${id}`));
  const used = (phone ? s.home : s.phoneHome)?.some((w) => w.id === id);
  const left = rawHome(s, phone).filter((w) => w.id !== id);
  return [...saveSettings(db, c, { ...(phone ? { phoneHome: left } : { home: left }), ...(id === 'water' ? { noWater: true } : {}) }), ...(photo && !used ? remove(c, photo) : [])];
}
/** Põe um cartão no lugar de outro; os do meio andam. */
export function reorder<T extends { id: string }>(list: T[], id: string, over: string): T[] {
  const from = list.findIndex((w) => w.id === id), to = list.findIndex((w) => w.id === over);
  if (from < 0 || to < 0 || from === to) return list;
  const out = [...list];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
}
export function orderWidgets(db: Db, c: Ctx, ids: string[], phone = false): Change {
  const rank = (w: Widget) => { const n = ids.indexOf(w.id); return n < 0 ? 99 : n; };
  return saveHome(db, c, [...rawHome(settingsOf(db), phone)].sort((a, b) => rank(a) - rank(b)), phone);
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
