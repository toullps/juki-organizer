import data from '../data/kpop.json';
import type { Change, Ctx } from './actions';
import { newEvent, remove } from './actions';
import { parseCapture } from './capture';
import { addDays, clock, daysBetween, isDay, toDay, type Day } from './dates';
import { lastDay } from './items';
import { newMedia } from './library';
import { all, get, settingsOf, topicArea, type CalEvent, type Db, type Settings } from './model';

/** Calendário dos artistas. O catálogo é uma lista pública de datas; no banco da pessoa só entra o que ela marca. */
export type KpopType = 'show' | 'release' | 'tv' | 'mag' | 'event' | 'bday';
export const KPOP_TYPES: [KpopType, string][] = [['show', 'Shows'], ['release', 'Lançamentos'], ['tv', 'TV e YouTube'], ['mag', 'Revistas'], ['event', 'Eventos'], ['bday', 'Aniversários']];
interface Raw { id: string; who: string[]; type: string; title: string; day?: Day; end?: Day; /** Horário com fuso, quando divulgado. */ at?: string; place?: string; act?: string; name?: string; city?: string; /** Vale o mês inteiro, sem dia certo. */ month?: boolean; src: string }
export interface Item { id: string; who: string[]; type: KpopType; title: string; day: Day; end?: Day; time?: string; place?: string; act?: string; /** Nome da turnê, do álbum, da revista ou do prêmio. */ name?: string; city?: string; month?: boolean; src?: string; /** Compromisso já guardado no app. */ event?: CalEvent; own?: boolean }
export const ARTISTS: string[] = data.artists;
/** Artistas com datas no catálogo que só aparecem para quem os escreveu. */
export const KNOWN: string[] = [...ARTISTS, ...(data.more as string[])];
export const CHECKED: Day = data.checked;

/** Cor e sigla das bolinhas. Quem é do mesmo grupo tem a mesma cor. */
const LOOK: [number, Record<string, string>][] = [
  [0, { SEVENTEEN: 'SVT', Vernon: 'VN', 'S.Coups': 'SC', Mingyu: 'MG', Joshua: 'JSH', Wonwoo: 'WW' }], [4, { 'EXO-CBX': 'CBX', Baekhyun: 'BH', Xiumin: 'XM' }], [7, { SHINee: 'SHN', Key: 'KEY', Taemin: 'TM' }],
  [2, { 'NCT DREAM': 'DRM', Jaemin: 'JM', Chenle: 'CL', Jeno: 'JN', Renjun: 'RJ', Yuta: 'YT', 'NCT WISH': 'WISH' }], [6, { 'Stray Kids': 'SKZ', Hyunjin: 'HJ', Bangchan: 'BC', Jeongin: 'I.N', Seungmin: 'SM', 'Lee Know': 'LK' }], [8, { 'THE BOYZ': 'TBZ', 'Changmin (Q)': 'Q', Juyeon: 'JY', Younghoon: 'YH' }],
  [3, { ATEEZ: 'ATZ', Hongjoong: 'HJ', Seonghwa: 'SH', Yunho: 'YNH', Mingi: 'MGI' }], [7, { TXT: 'TXT', Yeonjun: 'YJ', Soobin: 'SB', Beomgyu: 'BG' }], [5, { 'MONSTA X': 'MX', 'I.M': 'I.M' }], [9, { ENHYPEN: 'EN-', Jake: 'JK', 'Ni-ki': 'NK', Jay: 'JAY', Sunghoon: 'SNG' }],
  [6, { 'G-Dragon': 'GD' }], [4, { V: 'V' }], [1, { '&TEAM': '&T' }], [2, { BOYNEXTDOOR: 'BND' }], [5, { CORTIS: 'CRT' }], [1, { 'ALPHA DRIVE ONE': 'AD1' }], [0, { AND2BLE: 'A2B' }], [4, { ZEROBASEONE: 'ZB1' }],
  [8, { 'Red Velvet': 'RV', Yeri: 'YR' }], [3, { EVAN: 'EVN', Heeseung: 'HS' }], [1, { WOODZ: 'WDZ' }], [6, { iKON: 'iKN', Jinhwan: 'JH' }], [4, { CHEN: 'CHN', Jongdae: 'JD', Kyungsoo: 'D.O' }], [2, { aespa: 'æ' }], [0, { TWICE: 'TWC' }], [9, { Gahyun: 'GH' }],
];
const looks = new Map(LOOK.flatMap(([tone, names]) => Object.entries(names).map(([a, short]) => [a, { tone, short }] as const)));
export const lookOf = (artist?: string) => looks.get(artist ?? '') ?? { tone: 5, short: artist ? nameOf(artist).slice(0, 3) : '♪' };
export const nameOf = (artist: string) => artist.replace(/ \(.*/, '');

/** De que grupo é cada pessoa da lista, para a coleção. */
const SOLO: Record<string, string> = { 'NCT WISH': 'NCT WISH', Yuta: 'NCT 127', V: 'BTS', Heeseung: 'ENHYPEN', CHEN: 'EXO', Jongdae: 'EXO', Kyungsoo: 'EXO', Gahyun: 'DREAMCATCHER' };
export const lineups = new Map(LOOK.flatMap(([, names]) => { const [first] = Object.keys(names); return Object.keys(names).map((a) => [nameOf(a), SOLO[a] ?? first] as const); }));

/** Quem canta só com o próprio nome, mesmo que já tenha sido de um grupo. */
const ALONE: Record<string, string> = { 'G-Dragon': 'solo', WOODZ: 'solo', EVAN: 'solo', Heeseung: 'solo' };
/** O grupo de uma pessoa, ou nada quando o nome já é de um grupo ou não está no catálogo. */
export const groupOf = (a: string): string | undefined => { const g = ALONE[a] ?? lineups.get(nameOf(a)); return g === a ? undefined : g; };

const GUESS: [KpopType, RegExp][] = [
  ['mag', /\b(revista|capa|vogue|elle|esquire|gq|w korea|bazaar|dazed|cosmopolitan|allure|photoshoot|ensaio|magazine|cover)\b/i],
  ['bday', /\b(anivers[aá]rio|birthday)\b/i],
  ['release', /\b(comeback|[aá]lbum|single|mv|teaser|lan[cç]amento|release|estreia)\b/i],
  ['show', /\b(show|concert|concerto|turn[eê]|tour|fan ?meeting|fancon)\b/i],
  ['tv', /\b(tv|youtube|live|weverse|programa|epis[oó]dio|r[aá]dio|entrevista|music bank|inkigayo|m countdown|mbc|kbs|sbs|tvn|netflix|variety)\b/i],
];
export const guessType = (text: string): KpopType => GUESS.find(([, re]) => re.test(text))?.[0] ?? 'event';
/** Encontra o artista como palavra inteira. Nomes de uma ou duas letras só contam em maiúsculas. */
export const whoIn = (text: string, among = ARTISTS): string[] => among.filter((a) => {
  const name = a.replace(/ \(.*/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}&.])${name}(?=$|[^\\p{L}\\p{N}])`, name.length < 4 ? 'u' : 'iu').test(text);
});

/** Outros jeitos de escrever quem está no catálogo. */
const ALSO: Record<string, string> = data.also;
const flat = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}&]/gu, '');
/** Separa o que foi escrito, um nome por vírgula ou linha, e reconhece os que já têm datas. */
export const namesIn = (text = ''): string[] => [...new Set(text.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).map((x) => ALSO[flat(x)] ?? KNOWN.find((a) => flat(a) === flat(x) || flat(nameOf(a)) === flat(x)) ?? x))];
/** Quem escreveu a própria lista só vê o que está nela, mesmo vazia. */
export const ownList = (s: Settings) => s.kpop?.groups !== undefined || s.kpop?.utts !== undefined;
const utts = (s: Settings) => namesIn(s.kpop?.utts);
export const artistsOf = (s: Settings): string[] => (ownList(s) ? [...new Set([...namesIn(s.kpop?.groups), ...utts(s)])] : ARTISTS);
/** Os grupos e as pessoas de quem usa o app, separados. Quem escreveu a própria lista já disse o que é cada um. */
export function following(s: Settings): { groups: string[]; utts: string[] } {
  const off = s.kpop?.off ?? [], on = (list: string[]) => list.filter((a) => !off.includes(a));
  if (!ownList(s)) return { groups: on(ARTISTS.filter((a) => !groupOf(a))), utts: on(ARTISTS.filter((a) => groupOf(a))) };
  const mine = utts(s);
  return { groups: on(namesIn(s.kpop?.groups).filter((a) => !mine.includes(a))), utts: on(mine) };
}
/** Ainda sem nenhuma data pesquisada. */
export const withoutDates = (s: Settings): string[] => (ownList(s) ? artistsOf(s).filter((a) => !KNOWN.includes(a)) : []);

type Clock = (at: string) => { day: Day; time: string };
const local: Clock = (at) => { const d = new Date(at); return { day: toDay(d), time: clock(d) }; };
const build = (here: Clock) => (data.events as Raw[]).map(({ at, ...r }): Item => ({ ...r, type: r.type as KpopType, day: r.day ?? '', ...(at ? here(at) : {}) }));
const device = build(local);
/** Uma data do catálogo, mesmo de quem a pessoa não acompanha. */
export const catalogItem = (id: string): Item | undefined => device.find((i) => i.id === id);
export const followId = (id: string) => `kp:${id}`;
export const laterId = (id: string) => `kpv:${id}`;

/** Catálogo dos artistas escolhidos mais o que a pessoa anotou, em ordem de data. */
export function kpopItems(db: Db, here?: Clock): Item[] {
  const catalog = here ? build(here) : device;
  const s = settingsOf(db), off = s.kpop?.off ?? [], mine = artistsOf(s), listed = ownList(s);
  const known = new Set(catalog.map((i) => followId(i.id)));
  const own = all(db, 'event').filter((e) => e.area === topicArea() && !known.has(e.id)).map((e): Item => ({ id: e.id, who: whoIn(e.title, mine), type: guessType(e.title), title: e.title, day: e.date, end: lastDay(e) !== e.date ? e.endDate : undefined, time: e.time, src: linkIn(e.note), event: e, own: true }));
  return [...catalog.filter((i) => i.who.some((w) => mine.includes(w) && !off.includes(w)) && (!listed || i.type !== 'bday' || i.who.some((w) => utts(s).includes(w)))).map((i) => ({ ...i, event: get(db, 'event', followId(i.id)) })), ...own]
    .sort((a, b) => a.day.localeCompare(b.day) || (a.time ?? '99').localeCompare(b.time ?? '99'));
}
/** Página de outro interesse: só o que a pessoa anotou. */
export const topicItems = (db: Db, topic: string): Item[] => all(db, 'event').filter((e) => e.area === topicArea(topic)).map((e): Item => ({ id: e.id, who: [], type: guessType(e.title), title: e.title, day: e.date, end: lastDay(e) !== e.date ? e.endDate : undefined, time: e.time, src: linkIn(e.note), event: e, own: true })).sort((a, b) => a.day.localeCompare(b.day) || (a.time ?? '99').localeCompare(b.time ?? '99'));
/** Datas de quem os dois acompanham. */
export const shared = (list: Item[], theirs: string[]): Item[] => { const t = new Set(theirs); return list.filter((i) => !i.own && i.who.some((w) => t.has(w))); };
export const upcoming = (list: Item[], today: Day) => list.filter((i) => !i.month && (i.end ?? i.day) >= today);
export const thisMonth = (list: Item[], today: Day) => list.filter((i) => i.month && i.day <= today && i.end! >= today);
export const justPassed = (list: Item[], today: Day) => list.filter((i) => !i.month && i.type !== 'bday' && (i.end ?? i.day) < today && (i.end ?? i.day) >= addDays(today, -7)).reverse();

export function toggleFollow(db: Db, c: Ctx, i: Item): Change {
  const e = i.event && get(db, 'event', i.event.id);
  if (e) return remove(c, e);
  return [{ ...newEvent(c, i.title, i.day, { endDate: i.end, time: i.end ? undefined : i.time, area: topicArea(), note: [i.place, i.src].filter(Boolean).join('\n') || undefined }), id: followId(i.id) }];
}
export const isLater = (db: Db, i: Item) => !!get(db, 'media', laterId(i.id));
/** "Ver depois" vai para a biblioteca, que nunca cobra. */
export function toggleLater(db: Db, c: Ctx, i: Item): Change {
  const m = get(db, 'media', laterId(i.id));
  return m ? remove(c, m) : [{ ...newMedia(c, 'kpop', i.title, { link: i.src, creator: i.who[0] }), id: laterId(i.id) }];
}

const linkIn = (text?: string) => text?.match(/https?:\/\/[^\s<>"]+/)?.[0];
const EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: string | number) => String(n).padStart(2, '0');
export interface Notice { title: string; date?: Day; endDate?: Day; time?: string; link?: string; /** Horário original, quando veio no fuso da Coreia ou do Japão. */ there?: string }
/** Lê um aviso colado, em português, inglês ou coreano, e passa o horário da Coreia para o deste aparelho. */
export function readNotice(text: string, today: Day, korea = false): Notice {
  const link = linkIn(text);
  let t = ` ${text.replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ')} `;
  const abroad = korea || /\b(KST|JST)\b|hor[aá]rio d[aoe] (coreia|jap[aã]o)|hora d[aoe] (coreia|jap[aã]o)|한국시간/i.test(t);
  t = t.replace(/\(?\b(KST|JST)\b\)?|\(?(no )?hor[aá]rio d[aoe] (coreia|jap[aã]o)\)?|\(?(na )?hora d[aoe] (coreia|jap[aã]o)\)?|한국시간/gi, ' ');
  const h24 = (h: string, m: string | undefined, pm: boolean) => ` ${(Number(h) % 12) + (pm ? 12 : 0)}h${m ?? ''} `;
  t = t.replace(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)(?![\p{L}])/giu, (_, h, m, x) => h24(h, m, /^p/i.test(x)))
    .replace(/(오전|오후)\s*(\d{1,2})시(?:\s*(\d{1,2})분)?/g, (_, x, h, m) => h24(h, m && pad(m), x === '오후'));
  const put = (y: string | number, m: string | number, d: string | number, raw: string) => (isDay(`${y}-${pad(m)}-${pad(d)}`) ? ` ${pad(d)}/${pad(m)}/${y} ` : raw);
  const near = (m: number, d: string, raw: string) => { const y = Number(today.slice(0, 4)); return put(`${y}-${pad(m)}-${pad(d)}` < addDays(today, -7) ? y + 1 : y, m, d, raw); };
  t = t.replace(/(20\d{2})[.\-/]\s?(\d{1,2})[.\-/]\s?(\d{1,2})\.?/g, (raw, y, m, d) => put(y, m, d, raw))
    .replace(/[[(]?\b(2\d)(\d{2})(\d{2})\b[\])]?/g, (raw, y, m, d) => put(`20${y}`, m, d, raw))
    .replace(/(\d{1,2})월\s*(\d{1,2})일/g, (raw, m, d) => near(Number(m), d, raw))
    .replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?!:)(?:,?\s*(20\d{2}))?/gi, (raw, m, d, y) => { const n = EN.indexOf(m.toLowerCase()) + 1; return y ? put(y, n, d, raw) : near(n, d, raw); })
    .replace(/(\d{1,2}) de (janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?: de (20\d{2}))?/gi, (raw, d, m, y) => { const n = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].indexOf(m.slice(0, 3).toLowerCase()) + 1; return y ? put(y, n, d, raw) : near(n, d, raw); });
  const dated = /\d\/\d|hoje|amanh|\bdia \d|segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado|domingo/i.test(t);
  const p = parseCapture(t, today);
  let title = p.title.replace(/^[\s,:;|·–—-]+|[\s,:;|·–—@-]+$/g, '').trim() || 'Compromisso de K-pop';
  if (title.length > 90) title = `${title.slice(0, 88).replace(/\s+\S*$/, '')}…`;
  if (!dated || !p.date) return { title, link, time: p.time };
  if (!abroad || !p.time || p.endDate) return { title, link, date: p.date, endDate: p.endDate, time: p.endDate ? undefined : p.time };
  const here = local(`${p.date}T${p.time}:00+09:00`);
  return { title, link, date: here.day, time: here.time, there: p.time };
}
export const addNotice = (c: Ctx, n: Notice, text: string, topic?: string): Change => [newEvent(c, n.title, n.date!, { endDate: n.endDate, time: n.time, area: topicArea(topic), note: text.trim() })];
/** Quem faz e o nome do evento, sempre juntos. Um show solo leva o nome da pessoa, não o do grupo. */
export const actOf = (i: Item): string => i.act ?? (i.who[0] ? nameOf(i.who[0]) : '');
export const eventOf = (i: Item): string => i.name ?? (i.type === 'bday' ? 'Aniversário' : i.title);
export const labelOf = (i: Item): string => (i.own || !actOf(i) ? i.title : [`${actOf(i)} · ${eventOf(i)}`, i.city].filter(Boolean).join(', '));
/** Data do grupo inteiro. Show solo ou de uma dupla não conta para os outros integrantes. */
const whole = (i: Item, group: string) => i.type !== 'bday' && actOf(i).split(/, | e /).includes(group);
/** O que é desta pessoa ou deste grupo. Para uma pessoa, entra o que ela faz com o grupo todo. */
export const isOf = (i: Item, a: string): boolean => { const g = groupOf(a); return i.who.includes(a) ? i.type !== 'bday' || !g || i.who[0] === a : !!g && i.who.includes(g) && whole(i, g); };
export const withGroup = (i: Item, a: string): boolean => { const g = groupOf(a); return !!g && whole(i, g); };
/** O grupo a mostrar ao lado do nome, quando a data é só de um integrante. */
export const sideOf = (i: Item): string | undefined => { const g = i.who.find((w) => !groupOf(w)) ?? (i.who[0] && groupOf(i.who[0])); return !g || g === 'solo' || i.own || actOf(i).includes(g) || i.who.filter((w) => !groupOf(w)).length > 1 ? undefined : g; };
/** O mais perto de alguém. Para uma pessoa, a revista do mês vem antes, porque já está nas bancas; para o grupo, a data marcada. */
export const nearest = (list: Item[], a: string, today: Day): Item | undefined => { const month = thisMonth(list, today), next = upcoming(list, today); return (groupOf(a) ? [...month, ...next] : [...next, ...month]).find((i) => isOf(i, a)); };
export interface Tour { item: Item; stops: Item[] }
const tourKey = (i: Item) => (i.type === 'show' && i.name && !i.own ? `${actOf(i)}|${i.name}` : i.id);
/** Cada turnê vira uma coisa só, no lugar da data mais perto, com todas as cidades dentro. */
export function tours(list: Item[]): Tour[] {
  const out = new Map<string, Tour>();
  for (const i of list) { const t = out.get(tourKey(i)); if (t) t.stops.push(i); else out.set(tourKey(i), { item: i, stops: [i] }); }
  return [...out.values()];
}
export const stopsOf = (list: Item[], item: Item, today: Day): Item[] => upcoming(list, today).filter((i) => tourKey(i) === tourKey(item));
export interface Bar { item: Item; from: number; size: number; lane: number; came: boolean; goes: boolean }
/** Põe as datas em fileiras sem uma cobrir a outra. `room` diz quantos dias o nome ocupa, quando é mais largo que a faixa. */
export function bars(list: Item[], first: Day, last: Day, room: (i: Item) => number = () => 1): Bar[] {
  const lanes: number[] = [], total = daysBetween(first, last) + 1;
  return list.flatMap((item) => {
    const end = item.end ?? item.day;
    if (item.month || end < first || item.day > last) return [];
    const from = Math.max(0, daysBetween(first, item.day)), size = Math.min(total, daysBetween(first, end) + 1) - from;
    // No fim do mês o nome cresce para a esquerda, para não sair da tela.
    const start = Math.max(0, Math.min(from, total - room(item))), busy = from + size > start + room(item) ? from + size : start + room(item);
    let lane = lanes.findIndex((until) => until <= start);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = busy;
    return [{ item, from, size, lane, came: item.day < first, goes: end > last }];
  });
}
