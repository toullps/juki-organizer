import { addDays, type Day } from './dates';
import { blockers, byDay, doneDay, isLive, itemsOn, nextItem, taskView, type TaskItem } from './items';
import { all, type Db, type Task } from './model';
import { plain } from './search';

/** A casinha: cada tarefa da área Casa mora em um cômodo. Cada conta tem a própria casa. */
export const ROOMS = [['quarto', 'Quarto'], ['banheiro', 'Banheiro'], ['lavanderia', 'Lavanderia'], ['sala', 'Sala'], ['cozinha', 'Cozinha'], ['entrada', 'Entrada']] as const;
export type RoomId = (typeof ROOMS)[number][0];
/** Primeiro o nome do lugar, depois o que se faz nele. "Limpar a pia do banheiro" é do banheiro. */
const PLACES: [RoomId, RegExp][] = [['banheiro', /banheir|lavabo/], ['cozinha', /cozinha\b/], ['quarto', /quarto/], ['lavanderia', /lavanderia|area de servico/], ['sala', /\bsala\b/], ['entrada', /\bentrada\b|corredor|garagem/]];
const DEEDS: [RoomId, RegExp][] = [
  ['quarto', /\bcamas?\b|lenco(l|is)\b|fronha|guarda.?roupa|armario|colchao|travesseiro/],
  ['banheiro', /vaso sanitario|privada|\bbox\b|chuveiro|espelho|papel higienico/],
  ['cozinha', /louca|\bcopos?\b|\bpratos?\b|panela|fogao|\bforno|geladeira|freezer|micro.?ondas|\bpia\b|cozinh|mercado|\bfeira\b|comida|almoco|\bjantar|marmita|filtro|despensa/],
  ['lavanderia', /roupa|varal|lavadora|maquina de lavar|\bpassar (a |as )?(roupa|camisa)|tenis|meias?\b|toalha/],
  ['entrada', /\blixo|recicl|correio|encomenda|sapato|\bporta\b|chave|portao/],
];
export function roomOf(t: Pick<Task, 'title' | 'room'>): RoomId {
  if (ROOMS.some(([id]) => id === t.room)) return t.room as RoomId;
  const s = plain(t.title);
  return [...PLACES, ...DEEDS].find(([, r]) => r.test(s))?.[0] ?? 'sala';
}
export interface Room { id: RoomId; name: string; /** De hoje primeiro, depois o que vem. */ open: TaskItem[]; /** Quantas das abertas são para hoje. */ today: number; /** Feitas nos últimos 7 dias, cada tarefa uma vez. */ done: TaskItem[]; shining: boolean }

/** O que ficou para trás aparece sem data: nenhum cômodo mostra atraso. */
export function houseOf(db: Db, today: Day): Room[] {
  const rooms = ROOMS.map(([id, name]): Room => ({ id, name, open: [], today: 0, done: [], shining: false }));
  const at = (t: Task) => rooms.find((r) => r.id === roomOf(t))!;
  const mine = (i: TaskItem) => i.task.area === 'Casa', due = new Set<string>(), did = new Set<string>();
  for (const i of itemsOn(db, today)) if (mine(i) && !i.done) { const r = at(i.task); r.open.push(i); r.today++; due.add(i.task.id); }
  const later = all(db, 'task').filter((t) => t.area === 'Casa' && isLive(t) && !due.has(t.id)).map((t) => nextItem(db, t, today)).filter((i) => !!i);
  for (const i of later.map((x) => (x.day && x.day < today ? { ...x, day: undefined } : x)).sort((a, b) => (a.day ?? '9').localeCompare(b.day ?? '9') || byDay(a, b))) at(i.task).open.push(i);
  const from = addDays(today, -6);
  for (const i of taskView(db, 'done', today)) {
    const d = doneDay(db, i);
    if (mine(i) && d && d >= from && d <= today && !did.has(i.task.id)) { at(i.task).done.push(i); did.add(i.task.id); }
  }
  for (const r of rooms) r.shining = !r.today && r.done.length > 0;
  return rooms;
}
/** A tarefa da vez em um cômodo, pulando a que espera outra. */
export const turnIn = (db: Db, r: Room): TaskItem | undefined => r.open.find((i) => !blockers(db, i.task).length);
/** Onde a casa pede algo hoje. Sem nada para hoje, ninguém chama. */
export function roomNow(db: Db, rooms: Room[], today: Day): RoomId | undefined {
  const first = itemsOn(db, today).find((i) => i.task.area === 'Casa' && !i.done && !blockers(db, i.task).length);
  return first && rooms.find((r) => r.open.some((i) => i.key === first.key))?.id;
}
