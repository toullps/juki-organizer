import { shelfOf } from './library';
import { all, type Db, type Rec } from './model';

export interface Found { id: string; kind: Rec['kind']; type: string; title: string; detail?: string; closed?: boolean }
/** Sem acentos e sem maiúsculas, para achar do jeito que a pessoa digitar. */
export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function* entries(db: Db): Generator<Found & { text: string }> {
  for (const r of all(db, 'task')) yield { id: r.id, kind: r.kind, type: 'tarefa', title: r.title, text: `${r.description ?? ''} ${r.firstStep ?? ''} ${r.area ?? ''} ${(r.steps ?? []).map((s) => s.title).join(' ')}`, closed: r.status === 'done' || r.status === 'archived' || r.status === 'cancelled' };
  for (const r of all(db, 'event')) yield { id: r.id, kind: r.kind, type: 'compromisso', title: r.title, text: r.note ?? '', detail: r.date.split('-').reverse().join('/') };
  for (const r of all(db, 'note')) { const [title, ...rest] = r.text.trim().split('\n'); yield { id: r.id, kind: r.kind, type: 'anotação', title: title || 'Anotação', text: `${rest.join(' ')} ${r.tags ?? ''} ${r.folder ?? ''}`, detail: r.folder }; }
  for (const r of all(db, 'inbox')) if (r.status === 'open') yield { id: r.id, kind: r.kind, type: 'caixa de entrada', title: r.text.split('\n')[0], text: r.text };
  for (const r of all(db, 'project')) yield { id: r.id, kind: r.kind, type: 'projeto', title: r.name, text: `${r.description ?? ''} ${r.stages.map((s) => s.title).join(' ')}`, closed: r.status === 'done' || r.status === 'archived' };
  for (const r of all(db, 'goal')) yield { id: r.id, kind: r.kind, type: 'meta', title: r.name, text: `${r.why ?? ''} ${r.success ?? ''}`, closed: r.status === 'done' || r.status === 'dropped' };
  for (const r of all(db, 'habit')) yield { id: r.id, kind: r.kind, type: 'hábito', title: r.name, text: `${r.minimum ?? ''} ${r.routine ?? ''}` };
  for (const r of all(db, 'topic')) yield { id: r.id, kind: r.kind, type: r.sphere === 'study' ? 'estudo' : 'trabalho', title: r.name, text: `${r.place ?? ''} ${r.note ?? ''}`, closed: r.status === 'done' };
  for (const r of all(db, 'media')) yield { id: r.id, kind: r.kind, type: shelfOf(r.shelf).name.toLowerCase(), title: r.title, text: `${r.creator ?? ''} ${r.genre ?? ''} ${r.platform ?? ''} ${r.fandom ?? ''} ${r.ship ?? ''} ${r.tags ?? ''} ${r.note ?? ''}` };
  for (const r of all(db, 'wish')) if (r.status !== 'removed') yield { id: r.id, kind: r.kind, type: 'wishlist', title: r.title, text: `${r.store ?? ''} ${r.category ?? ''} ${r.why ?? ''}` };
  for (const r of all(db, 'money')) if (!r.adjust) yield { id: r.id, kind: r.kind, type: 'dinheiro', title: r.title, text: `${r.category ?? ''} ${r.note ?? ''}`, detail: r.date.split('-').reverse().join('/') };
}
/** Todas as palavras precisam aparecer. Quem tem a palavra no título vem antes; o que já terminou, depois. */
export function search(db: Db, query: string, limit = 60): Found[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out: (Found & { rank: number })[] = [];
  for (const { text, ...e } of entries(db)) {
    const title = plain(e.title), body = `${title} ${plain(text)}`;
    if (!words.every((w) => body.includes(w))) continue;
    out.push({ ...e, rank: (title.startsWith(words[0]) ? 0 : words.every((w) => title.includes(w)) ? 1 : 2) + (e.closed ? 3 : 0) });
  }
  return out.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title, 'pt-BR')).slice(0, limit).map(({ rank: _, ...f }) => f);
}
