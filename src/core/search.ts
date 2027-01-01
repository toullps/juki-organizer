import { DR } from './drs';
import { isOpenNote, notesOf } from './actions';
import type { Day } from './dates';
import { kpopItems, labelOf } from './kpop';
import { shelfOf } from './library';
import { LASTFM, LISTENBRAINZ, local, type UsRow } from './us';
import { all, type Db, type Rec } from './model';

export interface Found { id: string; kind: Rec['kind'] | 'kpop' | 'us'; type: string; /** Endereço do que não abre em ficha. */ to?: string; title: string; detail?: string; closed?: boolean }
/** Sem acentos e sem maiúsculas, para achar do jeito que a pessoa digitar. */
export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

type Entry = Found & { text: string };
function* entries(db: Db): Generator<Entry> {
  for (const r of all(db, 'task')) yield { id: r.id, kind: r.kind, type: 'tarefa', title: r.title, text: `${r.description ?? ''} ${r.firstStep ?? ''} ${r.area ?? ''} ${(r.steps ?? []).map((s) => s.title).join(' ')}`, closed: r.status === 'done' || r.status === 'archived' || r.status === 'cancelled' };
  for (const r of all(db, 'event')) yield { id: r.id, kind: r.kind, type: 'compromisso', title: r.title, text: r.note ?? '', detail: r.date.split('-').reverse().join('/') };
  for (const r of notesOf(db)) { const [title, ...rest] = r.text.trim().split('\n'); yield { id: r.id, kind: r.kind, type: 'anotação', title: title || 'Anotação', text: `${rest.join(' ')} ${r.tags ?? ''} ${r.folder ?? ''}`, detail: r.folder, closed: !isOpenNote(r) }; }
  for (const r of all(db, 'project')) yield { id: r.id, kind: r.kind, type: 'projeto', title: r.name, text: `${r.description ?? ''} ${r.stages.map((s) => s.title).join(' ')} ${(r.entries ?? []).map((e) => `${e.title} ${e.note ?? ''}`).join(' ')}`, closed: r.status === 'done' || r.status === 'archived' };
  for (const r of all(db, 'goal')) yield { id: r.id, kind: r.kind, type: 'meta', title: r.name, text: `${r.why ?? ''} ${r.success ?? ''}`, closed: r.status === 'done' || r.status === 'dropped' };
  for (const r of all(db, 'habit')) if (r.id !== 'agua') yield { id: r.id, kind: r.kind, type: 'hábito', title: r.name, text: `${r.minimum ?? ''} ${r.routine ?? ''}` };
  for (const r of all(db, 'topic')) yield { id: r.id, kind: r.kind, type: r.sphere === 'study' ? 'estudo' : 'trabalho', title: r.name, text: `${r.place ?? ''} ${r.note ?? ''}`, closed: r.status === 'done' };
  for (const r of all(db, 'media')) yield { id: r.id, kind: r.kind, type: shelfOf(r.shelf).name.toLowerCase(), title: r.title, text: `${r.creator ?? ''} ${r.genre ?? ''} ${r.platform ?? ''} ${r.fandom ?? ''} ${r.ship ?? ''} ${r.tags ?? ''} ${r.note ?? ''} ${(r.quotes ?? []).map((q) => q.text).join(' ')}` };
  for (const r of all(db, 'wish')) if (r.status !== 'removed') yield { id: r.id, kind: r.kind, type: 'wishlist', title: r.title, text: `${r.store ?? ''} ${r.category ?? ''} ${r.why ?? ''}` };
  for (const r of all(db, 'flash')) yield { id: r.id, kind: r.kind, type: 'cartão de revisão', title: r.front, text: r.back, to: `/estudos/${r.topicId}` };
  for (const r of all(db, 'meal')) if (r.text) yield { id: r.id, kind: r.kind, type: 'comida', title: r.text, text: '', detail: r.date.split('-').reverse().join('/'), to: '/alimentacao' };
  for (const r of all(db, 'piece')) yield { id: r.id, kind: r.kind, type: 'coleção', title: r.title, text: `${r.group} ${r.member ?? ''}`, detail: [r.group, r.member, r.have ? 'tenho' : 'procuro'].filter(Boolean).join(', '), to: `/kpop?peca=${encodeURIComponent(r.id)}` };
  for (const r of all(db, 'money')) if (!r.adjust) yield { id: r.id, kind: r.kind, type: 'dinheiro', title: r.title, text: `${r.category ?? ''} ${r.note ?? ''}`, detail: r.date.split('-').reverse().join('/') };
}
/** Datas dos artistas que a pessoa acompanha. As que ela mesma anotou já vêm como compromisso. */
export const kpopEntries = (db: Db, today: Day): Entry[] => kpopItems(db).filter((i) => !i.own).map((i) => ({ id: i.id, kind: 'kpop', type: 'K-pop', title: labelOf(i), text: `${i.title} ${i.who.join(' ')} ${i.place ?? ''}`, detail: i.month ? undefined : i.day.split('-').reverse().join('/'), closed: (i.end ?? i.day) < today, to: `/kpop?ver=${encodeURIComponent(i.id)}` }));
/** O que está no us. Presentes e respostas da semana ficam de fora, para a busca não contar segredo. */
export function usEntries(items: UsRow[]): Entry[] {
  const out: Entry[] = [];
  const add = (r: UsRow, type: string, title: string | undefined, text: string, to: string) => { if (title?.trim()) out.push({ id: r.id, kind: 'us', type: `us, ${type}`, title: title.trim(), text, detail: local(r.at).day.split('-').reverse().join('/'), to }); };
  for (const r of items) {
    const d = r.data;
    if (r.kind === 'post') add(r, 'feed', d.text || d.card?.title, `${d.card?.title ?? ''} ${d.card?.sub ?? ''}`, '/us');
    else if (r.kind === 'reply') add(r, 'resposta', d.text, '', '/us');
    else if (r.kind === 'plan' && !d.off) add(r, 'plano', d.title, d.note ?? '', '/us/planos');
    else if (r.kind === 'wish') add(r, 'desejo', d.title, d.note ?? '', '/us/desejos');
    else if (r.kind === 'item' && d.list === 'song') add(r, 'música da semana', d.title, d.card?.sub ?? '', '/us/musicas');
    else if (r.kind === 'item' && d.list === DR) add(r, r.parent ? 'nas drs' : 'dr', d.title, `${d.bit?.note ?? ''} ${d.bit?.role ?? ''} ${d.bit?.group ?? ''} ${d.bit?.quote ?? ''} ${d.bit?.past ?? ''} ${d.bit?.facts?.flat().join(' ') ?? ''} ${d.dr?.world ?? ''}`, `/us/drs/${r.parent ?? r.id}${!r.parent ? '' : d.bit?.block === 'who' ? `/${r.id}` : `?ver=${r.id}`}`);
    else if (r.kind === 'item' && d.list && !['ask', 'face', 'walk', LASTFM, LISTENBRAINZ].includes(d.list)) add(r, 'lista', d.title, d.list, '/us/listas');
  }
  return out;
}
/** Todas as palavras precisam aparecer. Quem tem a palavra no título vem antes; o que já terminou, depois. */
export function search(db: Db, query: string, limit = 60, more: Entry[] = []): Found[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out: (Found & { rank: number })[] = [];
  for (const { text, ...e } of [...entries(db), ...more]) {
    const title = plain(e.title), body = `${title} ${plain(text)}`;
    if (!words.every((w) => body.includes(w))) continue;
    out.push({ ...e, rank: (title.startsWith(words[0]) ? 0 : words.every((w) => title.includes(w)) ? 1 : 2) + (e.closed ? 3 : 0) });
  }
  return out.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title, 'pt-BR')).slice(0, limit).map(({ rank: _, ...f }) => f);
}
