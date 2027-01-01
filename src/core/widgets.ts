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
    { type: 'house', name: 'Casa', hint: 'O que a casa pede hoje', w: 2, h: 1, needs: 'casa' },
    { type: 'water', name: 'Água', hint: 'Quanto você bebeu hoje', w: 2, h: 1, needs: 'habitos' },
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
const WIDE: WidgetType[] = ['today', 'care', 'water', 'calendar', 'kpop', 'wish', 'house'];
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
  const mine = ({ x: _, ...w }: Widget): Widget => ({ ...w, w: WIDE.includes(w.type) || w.w > 2 ? 2 : 1, h: Math.min(2, w.h) });
  return [...PHONE_HOME, ...home.filter((w) => !PHONE_HOME.some((p) => p.type === w.type)).map((w) => (w.type === 'calendar' ? { ...mine(w), h: 1 } : mine(w)))];
}
const HIDE: Record<Mode, WidgetType[] | undefined> = { complete: undefined, essential: ['start', 'today'], light: ['start', 'today', 'care', 'water', 'photo', 'quote', 'sticker'] };
export const shownIn = (list: Widget[], mode: Mode, s: Settings): Widget[] => list.filter((w) => (!HIDE[mode] || HIDE[mode]!.includes(w.type)) && !s.hidden.includes(infoOf(w.type).needs ?? ''));

/** Grava uma das telas. A outra, se ainda acompanhava esta, fica guardada como está: depois disso uma nunca muda a outra. */
export function saveHome(db: Db, c: Ctx, home: Widget[], phone = false): Change {
  const s = settingsOf(db), other = rawHome(s, !phone), kept = other.length !== (phone ? s.home : s.phoneHome)?.length ? other : undefined;
  return saveSettings(db, c, phone ? { phoneHome: home, phoneHomeAt: c.now, ...(kept ? { home: kept } : {}) } : { home, homeAt: c.now, ...(kept ? { phoneHome: kept } : {}) });
}
/** Entre duas versões das configurações, cada tela fica com a arrumação mais recente. Devolve `theirs` quando não há nada a manter. */
export function mergeHomes(mine: Settings, theirs: Settings): Settings {
  const big = (mine.homeAt ?? '') > (theirs.homeAt ?? ''), small = (mine.phoneHomeAt ?? '') > (theirs.phoneHomeAt ?? '');
  return !big && !small ? theirs : { ...theirs, ...(big ? { home: mine.home, homeAt: mine.homeAt } : {}), ...(small ? { phoneHome: mine.phoneHome, phoneHomeAt: mine.phoneHomeAt } : {}) };
}
export const colsOf = (phone: boolean) => (phone ? 2 : 4);

/** Um cartão já com lugar na grade. */
export type Placed = Widget & { x: number; y: number };
/** Dá lugar a cada um, na ordem: quem tem coluna sobe até encostar no de cima; quem não tem vai para o primeiro espaço livre. */
export function pack(list: Widget[], cols: number): Placed[] {
  const floor: number[] = Array(cols).fill(0), used = new Set<string>();
  const out = list.map((item): Placed => {
    const w = Math.min(cols, item.w), span = (x: number) => floor.slice(x, x + w);
    let x = Math.min(item.x ?? 0, cols - w), y = Math.max(...span(x));
    if (item.x === undefined) {
      const free = (fx: number, fy: number) => { for (let i = 0; i < w; i++) for (let j = 0; j < item.h; j++) if (used.has(`${fx + i},${fy + j}`)) return false; return true; };
      find: for (y = 0; ; y++) for (x = 0; x <= cols - w; x++) if (free(x, y)) break find;
    }
    for (let i = x; i < x + w; i++) { floor[i] = Math.max(floor[i], y + item.h); for (let j = 0; j < item.h; j++) used.add(`${i},${y + j}`); }
    return { ...item, w, x, y };
  });
  return out.sort((a, b) => a.y - b.y || a.x - b.x);
}
const meets = (a: Placed, x: number, w: number) => a.x < x + w && x < a.x + a.w;
/** Leva um cartão para a coluna `x`, depois dos que `above` diz que ficam acima. `swap` é o vizinho de lado que troca de lugar com ele. */
export function moveTo(list: Placed[], id: string, x: number, above: (w: Placed) => boolean, cols: number, swap?: string): Placed[] {
  const me = list.find((w) => w.id === id);
  if (!me) return list;
  const other = list.find((w) => w.id === swap && canSwap(me, w)), left = !!other && other.x < me.x;
  const to = other ? (left ? other.x : other.x + other.w - me.w) : Math.max(0, Math.min(cols - me.w, x));
  const rest = list.filter((w) => w.id !== id).map((w) => (w === other ? { ...w, x: left ? me.x + me.w - w.w : me.x } : w));
  const at = rest.findIndex((w) => w.id === other?.id || (meets(w, to, me.w) && !above(w)));
  rest.splice(at < 0 ? rest.length : at, 0, { ...me, x: to });
  return pack(rest, cols);
}
/** Dois lado a lado, e o que sai cabe no lugar que o outro deixa. */
export const canSwap = (me: Placed, w: Placed) => w.id !== me.id && !meets(w, me.x, me.w) && w.y < me.y + me.h && me.y < w.y + w.h && w.w <= me.w;
export type Way = 'left' | 'right' | 'up' | 'down';
/** Um passo para um lado, para quem prefere botões. Sem para onde ir, devolve undefined. */
export function nudge(list: Placed[], id: string, way: Way, cols: number): Placed[] | undefined {
  const me = list.find((w) => w.id === id);
  if (!me) return undefined;
  if (way === 'up' || way === 'down') {
    const line = list.filter((w) => w.id !== id && meets(w, me.x, me.w)), next = way === 'up' ? line.filter((w) => w.y < me.y).at(-1) : line.find((w) => w.y > me.y);
    return next && moveTo(list, id, me.x, (w) => (way === 'up' ? w.y < next.y : w.y <= next.y), cols);
  }
  const x = me.x + (way === 'left' ? -1 : 1), side = list.find((w) => canSwap(me, w) && meets(w, x, me.w));
  if (x < 0 || x + me.w > cols) return undefined;
  return moveTo(list, id, x, (w) => w.y < me.y, cols, side?.id);
}
/** Guarda os lugares escolhidos. Os que não estavam à vista continuam na lista, no fim. */
export function placeWidgets(db: Db, c: Ctx, placed: Placed[], phone = false): Change {
  const raw = rawHome(settingsOf(db), phone), rank = new Map(placed.map((p, n) => [p.id, n]));
  const at = (w: Widget) => rank.get(w.id) ?? placed.length;
  return saveHome(db, c, [...raw].sort((a, b) => at(a) - at(b)).map((w) => { const p = placed[at(w)]; return p ? { ...w, x: p.x, w: p.w, h: p.h } : w; }), phone);
}
export function addWidget(db: Db, c: Ctx, type: WidgetType, phone = false): Change {
  const i = infoOf(type), list = rawHome(settingsOf(db), phone);
  if (!i.many && list.some((w) => w.type === type)) return [];
  const made: Widget = { id: i.many ? c.id() : type, type, w: phone ? (WIDE.includes(type) ? 2 : 1) : i.w, h: phone ? (type === 'photo' ? 2 : 1) : i.h };
  return saveHome(db, c, [...list, made], phone);
}
/** Tamanho, lugar, cor e desenho valem só para a tela em que foram mudados. O que foi escrito no cartão (texto, data, links) é o mesmo nas duas. */
export function setWidget(db: Db, c: Ctx, id: string, patch: Partial<Omit<Widget, 'id' | 'type'>>, phone = false): Change {
  const s = settingsOf(db), { w, h, x: _, ...rest } = patch, most = colsOf(phone);
  const mine = rawHome(s, phone).map((i): Widget => {
    if (i.id !== id) return i;
    const wide = Math.min(most, clamp(w ?? i.w));
    return { ...i, ...rest, w: wide, h: clamp(h ?? i.h), ...(i.x === undefined ? {} : { x: Math.min(i.x, most - wide) }) };
  });
  const [out] = saveHome(db, c, mine, phone) as [Settings];
  const said = Object.fromEntries((['text', 'date', 'links'] as const).filter((k) => k in rest).map((k) => [k, rest[k]]));
  const side = phone ? 'home' : 'phoneHome';
  return Object.keys(said).length && out[side]?.some((i) => i.id === id) ? [{ ...out, [side]: out[side].map((i) => (i.id === id ? { ...i, ...said } : i)) }] : [out];
}
/** A foto do cartão vai junto, e volta junto se a pessoa desfizer. Se ela ainda aparece na outra tela, fica. */
export function removeWidget(db: Db, c: Ctx, id: string, phone = false): Change {
  const s = settingsOf(db), photo = get(db, 'photo', photoId(`w-${id}`));
  const used = rawHome(s, !phone).some((w) => w.id === id);
  const [out] = saveHome(db, c, rawHome(s, phone).filter((w) => w.id !== id), phone) as [Settings];
  return [id === 'water' ? { ...out, noWater: true } : out, ...(photo && !used ? remove(c, photo) : [])];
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
