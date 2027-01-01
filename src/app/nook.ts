import * as A from '../core/actions';
import { all, get, type Entry, type Head, type Project, type Step } from '../core/model';
import { photoOf, setPhoto } from '../core/photo';
import * as P from '../core/projects';
import type { UsRow } from '../core/us';
import { useDb, useNow, useStore } from './store';
import { useUs, useUsPhoto } from './us';

/** O cantinho fala só com isto. Por baixo, é o projeto da pessoa ou os itens do us. */
export interface Nook {
  id: string; shared: boolean; head: Head; steps: Step[]; entries: Entry[]; tone: number;
  setHead: (f: Partial<Head>, message?: string) => void;
  setSteps: (s: Step[]) => void;
  toggleStep: (id: string) => void;
  add: (block: string, e: Omit<Partial<Entry>, 'photo'> & { title: string }, photo?: string) => void;
  edit: (id: string, f: Partial<Entry>, message?: string) => void;
  drop: (id: string, message?: string) => void;
  /** Troca o nome provisório de um link pelo da página, se ninguém mexeu nele. */
  name: (key: string, auto: string, title: string) => void;
}
export const mineKey = (project: string, step: string) => `p~${project}~${step}`, oursKey = (project: string, step: string) => `u~${project}~${step}`;

export function useMyNook(p: Project | undefined, goth: boolean): Nook | undefined {
  const store = useStore(), db = useDb();
  if (!p) return undefined;
  const id = p.id;
  const on = (f: (p: Project) => Project, message?: string) => { store.run((d) => { const now = get(d, 'project', id); return now ? [f(now)] : []; }, message); };
  return {
    id, shared: false, head: p, steps: p.stages, entries: p.entries ?? [], tone: P.projectTone(db, p, goth),
    setHead: (f, m) => on((x) => ({ ...x, ...f }), m),
    setSteps: (stages) => on((x) => ({ ...x, stages })),
    toggleStep: (s) => { store.run((d, c) => A.toggleStage(d, c, get(d, 'project', id)!, s), 'Etapa atualizada'); },
    add: (block, e, photo) => { store.run((d, c) => { const x = get(d, 'project', id); if (!x) return []; const made: Entry = { ...e, id: crypto.randomUUID(), block, ...(photo ? { photo: '1' } : {}) }; return [P.putEntry(x, made), ...(photo ? setPhoto(d, c, `p-${made.id}`, { data: photo }) : [])]; }); },
    edit: (e, f, m) => on((x) => P.setEntry(x, e, f), m),
    drop: (e, m) => { store.run((d, c) => { const x = get(d, 'project', id); return x ? P.dropEntry(d, c, x, e) : []; }, m); },
    name: (key, auto, title) => on((x) => ({ ...x, entries: (x.entries ?? []).map((e) => (e.say === key && e.title === auto ? { ...e, title, say: undefined } : e)) })),
  };
}
export function useOurNook(id: string): Nook | undefined {
  const { us, items, state } = useUs(), { today } = useNow();
  const row = P.sharedHeads(items).find((r) => r.id === id);
  if (state !== 'on' || !row) return undefined;
  const rows = P.sharedEntries(items, id), list = rows.map(P.entryOf), head = P.headOf(row), steps = list.filter((e) => e.block === P.STAGES).map((e): Step => ({ id: e.id, title: e.title, done: !!e.done }));
  /** Sempre a partir do que há de mais novo, para não desfazer o que a outra conta acabou de mudar. */
  const fresh = (x: string) => us.snapshot().items.find((r) => r.id === x);
  const put = (e: Omit<Partial<Entry>, 'photo'> & { title: string }, photo?: string) => us.put('item', P.entryData({ ...e, photo: photo && us.addPhoto(photo) }), { parent: id });
  const edit = (x: string, f: Partial<Entry>) => { const r = fresh(x); if (r) us.edit(r, P.entryData({ ...P.entryOf(r), ...f })); };
  const gone = (r: UsRow | undefined, m?: string) => { if (r) us.remove(r, m); };
  return {
    id, shared: true, head, steps, entries: list.filter((e) => e.block !== P.STAGES), tone: head.tone ?? 4,
    setHead: (f) => { const r = fresh(id); if (r) us.edit(r, P.headData({ ...P.headOf(r), ...f })); },
    setSteps: (next) => { const d = P.stepsDiff(steps, next); d.add.forEach((s) => put({ block: P.STAGES, title: s.title, done: s.done, pos: s.pos })); d.edit.forEach((e) => edit(e.id, e.f)); d.drop.forEach((x) => gone(fresh(x), 'Etapa tirada')); },
    toggleStep: (s) => { const r = fresh(s); if (r) edit(s, { done: !P.entryOf(r).done, seen: today }); },
    add: (block, e, photo) => { put({ ...e, block, pos: Date.now() }, photo); },
    edit: (x, f) => edit(x, f),
    drop: (x, m) => gone(fresh(x), m),
    name: (key, auto, title) => { const r = us.snapshot().items.find((i) => i.parent === id && i.data.entry?.say === key && i.data.title === auto); if (r) edit(r.id, { title, say: undefined }); },
  };
}
export function useEntryPhoto(n: Nook, e?: Entry): string | undefined {
  const db = useDb(), ours = useUsPhoto(n.shared ? e?.photo : undefined);
  return !e ? undefined : n.shared ? ours : photoOf(db, `p-${e.id}`)?.data;
}
/** A etapa, ou a tarefa dos dois, de um projeto aberta pelo timer, a partir do endereço. */
export function useStep(key: string): { title: string; /** Como chamar no botão de terminar. */ what: string; project: string; to: string; finish: () => void } | undefined {
  const [kind, project, step] = key.split('~'), db = useDb(), store = useStore(), { us, items } = useUs();
  if (kind === 'p') { const s = get(db, 'project', project)?.stages.find((x) => x.id === step); return s && { title: s.title, what: 'esta etapa', project, to: `/projetos/${project}`, finish: () => { store.run((d, c) => P.finishStage(d, c, project, step)); } }; }
  if (kind !== 'u') return undefined;
  const r = items.find((x) => x.id === step && x.parent === project);
  return r && { title: r.data.title ?? '', what: r.data.entry?.block === P.STAGES ? 'esta etapa' : 'a tarefa', project, to: `/us/projetos/${project}`, finish: () => { const now = us.snapshot().items.find((x) => x.id === step); if (now) us.edit(now, P.entryData({ ...P.entryOf(now), done: true })); } };
}
export const notesIn = (db: ReturnType<typeof useDb>, id: string) => all(db, 'note').filter((x) => x.projectId === id && x.status !== 'archived');
