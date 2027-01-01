import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import * as A from '../core/actions';
import { addDays, addMonths, relativeDay, toDay } from '../core/dates';
import { TONE_NAMES } from '../core/category';
import { get, type Inbox, type Note } from '../core/model';
import { dropCat, joinNote, nextTone, noteCats, saveCat, splitNote, TITLE_MAX, type NoteCat } from '../core/notes';
import { photoOk } from '../core/photo';
import { plain } from '../core/search';
import { useDb, useNow, useStore } from '../app/store';
import { usePatch, useUi } from '../app/ui';
import { AutoText, Button, Card, DateInput, Field, Icon, Pick, Sheet } from '../ui/kit';
import { ImageButton } from '../ui/photos';
import { PageTitle } from './parts';

const CONVERT: [A.ConvertTo, string][] = [['task', 'Tarefa'], ['event', 'Compromisso'], ['habit', 'Hábito'], ['project', 'Projeto'], ['wish', 'Desejo'], ['media', 'Biblioteca'], ['goal', 'Meta']];
const IDEAS = ['Ideias', 'Listas', 'Estudos', 'Lembrar'];
const isLink = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());
/** Endereço de uma página em branco. A anotação só passa a existir quando algo é escrito. */
export const blankNote = (cat?: string) => `/notas/${crypto.randomUUID()}?nova=1${cat ? `&c=${encodeURIComponent(cat)}` : ''}`;
const home = (cat?: string | null) => (cat ? `/notas?c=${encodeURIComponent(cat)}` : '/notas');
const toneClass = (cats: NoteCat[], name?: string) => { const c = cats.find((x) => x.name === name); return c ? `sticky t${c.tone}` : 'sticky'; };

export function Notas() {
  const db = useDb();
  const store = useStore();
  const patch = usePatch();
  const ui = useUi();
  const go = useNavigate();
  const { today } = useNow();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [old, setOld] = useState(false);
  const [editing, edit] = useState<NoteCat | 'new'>();
  const cats = noteCats(db), chosen = cats.find((c) => c.name === params.get('c')), cat = chosen?.name;
  const filter = (c?: string) => setParams(c ? { c } : {}, { replace: true });
  const words = plain(q).split(/\s+/).filter(Boolean);
  const every = A.notesOf(db), notes = every.filter(A.isOpenNote), closed = every.filter((n) => !A.isOpenNote(n));
  const list = notes.filter((n) => (!cat || n.folder === cat) && words.every((w) => plain(`${n.text} ${n.tags ?? ''} ${n.folder ?? ''}`).includes(w)));
  const open = (n: Note | Inbox) => go(`/notas/${n.id}${cat ? `?c=${encodeURIComponent(cat)}` : ''}`);
  const show = (n: Note | Inbox) => {
    const r = n.convertedTo ? db.get(n.convertedTo) : undefined;
    if (!r || r.deletedAt) return undefined;
    if (r.kind === 'task') return () => ui.task(r.id);
    if (r.kind === 'event') return () => ui.event(r.id);
    if (r.kind === 'habit') return () => ui.habit(r.id);
    if (r.kind === 'wish') return () => ui.wish(r.id);
    if (r.kind === 'media') return () => ui.media(r.id);
    if (r.kind === 'goal') return () => go(`/metas/${r.id}`);
    if (r.kind === 'project') return () => go(`/projetos/${r.id}`);
    return undefined;
  };
  return (
    <>
      <PageTitle icon="nota" title="Anotações">{chosen && <Button kind="text" onClick={() => edit(chosen)}>Editar categoria</Button>}<Button kind="main" className="wide-only" onClick={() => go(blankNote(cat))}>+ Anotação</Button></PageTitle>
      {(notes.length > 5 || q) && <input type="search" aria-label="Buscar anotação" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />}
      <div className="pick strip cats" role="group" aria-label="Categorias">
        {cats.length > 0 && <button type="button" aria-pressed={!cat} onClick={() => filter()}>Todas</button>}
        {cats.map((c) => <button type="button" key={c.name} aria-pressed={c.name === cat} onClick={() => filter(c.name === cat ? undefined : c.name)}><i className={`sticky t${c.tone}`} aria-hidden="true" />{c.name}</button>)}
        {!cats.length && IDEAS.map((name) => <button type="button" key={name} onClick={() => store.run((d, c) => saveCat(d, c, undefined, { name, tone: nextTone(noteCats(d)) }), 'Categoria criada')}>+ {name}</button>)}
        <button type="button" className="ghost" onClick={() => edit('new')}>+ categoria</button>
      </div>
      {!list.length && (words.length > 0 || cat) && <p className="fine">{words.length ? 'Nada com essas palavras.' : 'Nenhuma anotação nesta categoria ainda.'}</p>}
      <div className="stickies">
        {!words.length && <button type="button" className="note-new" onClick={() => go(blankNote(cat))}><Icon name="soma" />Nova anotação</button>}
        {list.map((n) => {
          const { title, body } = splitNote(n.text), name = title.trim() || body.trim().slice(0, 40) || 'em branco';
          return (
            <article key={n.id} className={`note-card ${toneClass(cats, n.folder)}`}>
              <button type="button" className="note-open" aria-label={`Abrir ${name}`} onClick={() => open(n)}>
                <small className="note-date"><Icon name="agenda" />{relativeDay(toDay(new Date(n.createdAt)), today)}</small>
                {photoOk(n.image) && <img src={n.image} alt="" />}
                {title.trim() && <b>{title}</b>}
                <span className="note-text">{body.trim() || (title.trim() ? '' : 'Em branco')}</span>
                {n.folder && <small className="note-cat">{n.folder}</small>}
              </button>
              <button type="button" className="note-pin" aria-pressed={!!n.favorite} aria-label={`${n.favorite ? 'Tirar do topo' : 'Fixar no topo'}: ${name}`} title={n.favorite ? 'Tirar do topo' : 'Fixar no topo'} onClick={() => patch(n.kind, n.id, { favorite: !n.favorite }, n.favorite ? 'Fora do topo' : 'Fixada no topo')}><Icon name="fixar" full={!!n.favorite} /></button>
            </article>
          );
        })}
      </div>
      {closed.length > 0 && <Button kind="text" className="start" onClick={() => setOld(!old)}>{old ? 'Esconder' : 'Ver'} o que já foi organizado</Button>}
      {old && <ul className="rows card">{closed.map((n) => { const to = show(n); return <li key={n.id} className="row"><div className="row-main"><b className="pre">{n.text.trim()}</b><small>{n.status === 'archived' ? 'arquivada' : 'organizada'}</small></div>{to && <Button kind="text" className="mini" onClick={to}>abrir</Button>}<Button kind="text" className="mini" onClick={() => patch(n.kind, n.id, { status: 'open' }, 'De volta às anotações')}>devolver</Button></li>; })}</ul>}
      {editing && <CatSheet cat={editing === 'new' ? undefined : editing} onClose={() => edit(undefined)} onDone={filter} />}
    </>
  );
}

/** Nome e cor de uma categoria, nova ou já criada. */
function CatSheet({ cat, onClose, onDone }: { cat?: NoteCat; onClose: () => void; onDone: (name?: string) => void }) {
  const db = useDb();
  const store = useStore();
  const [name, setName] = useState(cat?.name ?? '');
  const [tone, setTone] = useState(cat?.tone ?? nextTone(noteCats(db)));
  const save = () => { if (!name.trim()) return; store.run((d, c) => saveCat(d, c, cat?.name, { name, tone }), cat ? 'Categoria guardada' : 'Categoria criada'); onDone(name.trim()); onClose(); };
  return (
    <Sheet title={cat ? 'Categoria' : 'Nova categoria'} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Nome">{(x) => <input id={x} autoFocus maxLength={30} placeholder="Ex.: receitas" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Cor">{() => <div className="paints start">{TONE_NAMES.map((n, t) => <button type="button" key={t} className={`sticky t${t}`} aria-label={n} aria-pressed={tone === t} onClick={() => setTone(t)} />)}</div>}</Field>
        <Button kind="main" type="submit" disabled={!name.trim()}>Guardar</Button>
        {cat && <div className="actions quiet"><Button kind="text" onClick={() => { store.run((d, c) => dropCat(d, c, cat.name), 'Categoria apagada. As anotações continuam.'); onDone(); onClose(); }}>Apagar categoria</Button></div>}
      </form>
    </Sheet>
  );
}

export function Nota() {
  const { id = '' } = useParams();
  return <NotaPage key={id} id={id} />;
}
function NotaPage({ id }: { id: string }) {
  const db = useDb();
  const store = useStore();
  const patch = usePatch();
  const ui = useUi();
  const go = useNavigate();
  const { today } = useNow();
  const params = new URLSearchParams(useLocation().search), from = params.get('c') ?? undefined;
  const n = get(db, 'note', id) ?? get(db, 'inbox', id);
  const [draft, setDraft] = useState<Partial<Note>>({ folder: from });
  const [more, setMore] = useState(false);
  const [adding, add] = useState(false);
  const body = useRef<HTMLTextAreaElement>(null);
  const isNew = !n && params.has('nova') && !db.has(id);
  const [text, setText] = useState(n?.text ?? '');
  const saved = useRef(text), latest = useRef({ text, draft });
  latest.current = { text, draft };
  // O que veio de outro aparelho entra, a menos que haja algo ainda não salvo aqui.
  const stored = n?.text;
  useEffect(() => { if (stored === undefined || stored === saved.current) return; if (latest.current.text === saved.current) setText(stored); saved.current = stored; }, [stored]);
  const flush = () => {
    const { text: t, draft: extra } = latest.current;
    if (t === saved.current) return;
    saved.current = t;
    store.run((d, c) => {
      const old = get(d, 'note', id) ?? get(d, 'inbox', id);
      // Uma anotação apagada continua na lista interna, então não volta a existir por aqui.
      return old ? [{ ...old, text: t }] : d.has(id) || !t.trim() ? [] : [{ ...A.newNote(c, t), ...extra, id }];
    });
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => { const t = window.setTimeout(() => flushRef.current(), 500); return () => window.clearTimeout(t); }, [text]);
  useEffect(() => { const now = () => flushRef.current(); window.addEventListener('pagehide', now); return () => { window.removeEventListener('pagehide', now); now(); }; }, []);
  if (!n && !isNew) return <Card><p>Essa anotação não existe mais. <Link to="/notas">Ver as anotações</Link></p></Card>;

  const cats = noteCats(db), note: Partial<Note> = n ? { ...n, kind: 'note' } : draft, parts = splitNote(text);
  const change = (f: Partial<Note>, message?: string) => {
    flush();
    if (get(store.db, 'note', id)) patch('note', id, f, message); else if (get(store.db, 'inbox', id)) patch('inbox', id, f as Partial<Inbox>, message);
    else setDraft({ ...draft, ...f });
  };
  const convert = (to: A.ConvertTo, name: string) => {
    flush();
    const now = get(store.db, 'note', id) ?? get(store.db, 'inbox', id);
    if (!now) return;
    const [made] = store.run((d, c) => A.convertNote(d, c, now, to), `Virou ${name.toLowerCase()}`);
    go(home(from));
    if (to === 'event') ui.event(made.id);
    if (to === 'media') ui.media(made.id);
  };
  const project = get(db, 'project', note.projectId);
  return (
    <div className="note-page">
      <div className="note-bar"><Link to={home(from)}>‹ Anotações</Link>
        {n && <><Button kind="text" aria-pressed={!!n.favorite} onClick={() => change({ favorite: !n.favorite })}>{n.favorite ? 'Tirar do topo' : 'Fixar no topo'}</Button><Button kind="text" aria-expanded={more} onClick={() => setMore(!more)}>Organizar</Button><Button kind="text" onClick={() => { flush(); const now = store.db.get(id); if (now) store.run((_, c) => A.remove(c, now as Note), 'Anotação apagada'); go(home(from), { replace: true }); }}>Apagar</Button></>}</div>
      <div className={`note-band ${toneClass(cats, note.folder)}`} aria-hidden="true" />
      <div className="growing note-name" data-text={parts.title || 'Sem título'}><textarea autoFocus={isNew} rows={1} maxLength={TITLE_MAX} aria-label="Título" placeholder="Sem título" value={parts.title} onChange={(e) => setText(joinNote(e.target.value, parts.body))} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); body.current?.focus(); } }} /></div>
      <div className="stack note-facts">
        <div className="pick strip cats" role="group" aria-label="Categoria">
          {cats.map((c) => <button type="button" key={c.name} aria-pressed={c.name === note.folder} onClick={() => change({ folder: c.name === note.folder ? undefined : c.name })}><i className={`sticky t${c.tone}`} aria-hidden="true" />{c.name}</button>)}
          <button type="button" className="ghost" onClick={() => add(true)}>+ categoria</button>
        </div>
        <small>{[n && relativeDay(toDay(new Date(n.createdAt)), today), note.tags, n?.kind === 'note' && n.showOn && `volta ${relativeDay(n.showOn, today)}`].filter(Boolean).join(' · ') || 'Salva sozinha enquanto você escreve'}{project && <> · <Link to={`/projetos/${project.id}`}>{project.name}</Link></>}</small>
      </div>
      {more && n && <div className="stack note-more">
        <small>Transformar em</small><div className="pick" role="group" aria-label="Transformar em">{CONVERT.map(([to, name]) => <button type="button" key={to} onClick={() => convert(to, name)}>{name}</button>)}<button type="button" className="ghost" onClick={() => { change({ status: 'archived' }, 'Arquivada'); go(home(from)); }}>Arquivar</button></div>
        <Field label="Etiquetas" hint="Separe por vírgula">{(x) => <AutoText id={x} value={n.tags ?? ''} onSave={(v) => change({ tags: v.trim() || undefined })} />}</Field>
        {n.kind === 'note' && <Field label="Me mostrar de novo" hint={n.showOn ? `Volta em Hoje: ${relativeDay(n.showOn, today)}` : 'Aparece na tela Hoje no dia escolhido'}>{(x) => <div className="when"><Pick label="Quando mostrar" clearable value={n.showOn} options={[[addDays(today, 1), 'Amanhã'], [addDays(today, 7), 'Em uma semana'], [addMonths(today, 1), 'Em um mês']]} onPick={(d) => change({ showOn: d }, d ? `Volta ${relativeDay(d, today)}` : undefined)} /><DateInput id={x} min={today} value={n.showOn ?? ''} onPick={(d) => change({ showOn: d || undefined })} /></div>}</Field>}
        <div className="actions"><ImageButton label={n.image ? 'Trocar imagem' : 'Pôr imagem'} onPick={(image) => change({ image }, 'Imagem guardada')} />{n.image && <Button kind="text" onClick={() => change({ image: undefined }, 'Imagem retirada')}>Tirar imagem</Button>}</div>
      </div>}
      {isLink(text) && <a href={text.trim()} target="_blank" rel="noreferrer">Abrir o link</a>}
      {photoOk(note.image) && <img className="note-pic" src={note.image} alt="" />}
      <div className="growing note-body" data-text={parts.body}><textarea ref={body} aria-label="Texto" placeholder="Escreva aqui" value={parts.body} onChange={(e) => setText(joinNote(parts.title, e.target.value))} /></div>
      {adding && <CatSheet onClose={() => add(false)} onDone={(name) => name && change({ folder: name })} />}
    </div>
  );
}
