import { useState, type FormEvent } from 'react';
import * as A from '../core/actions';
import { groupsOf, membersOf, PIECES, shelves, spelled } from '../core/collection';
import { artistsOf } from '../core/kpop';
import { get, type Piece } from '../core/model';
import { photoOk } from '../core/photo';
import { useDb, useSettings, useStore } from '../app/store';
import { Button, Empty, Field, Icon, Pick, Sheet } from '../ui/kit';
import { ImageButton } from '../ui/photos';

type Draft = Omit<Piece, 'id' | 'kind' | 'createdAt' | 'updatedAt' | 'deletedAt'>;
const count = (have: number, want: number) => [have && `${have} tenho`, want && `${want} procuro`].filter(Boolean).join(' · ');

/** Álbuns e photocards, por grupo e, dentro do grupo, por integrante. */
export function Colecao({ first }: { first?: string }) {
  const db = useDb();
  const [show, setShow] = useState<'have' | 'want'>();
  const [group, setGroup] = useState<string>();
  const [open, set] = useState<string | undefined>(() => (first && get(db, 'piece', first) ? first : undefined));
  const all = shelves(db), list = shelves(db, show, group);
  return <section className="stack">
    <div className="kc-tools"><Button kind="main" onClick={() => set('novo')}>+ Item</Button>{all.length > 0 && <Pick label="Mostrar" value={show ?? 'all'} options={[['all', 'Tudo'], ['have', 'Tenho'], ['want', 'Procuro']]} onPick={(v) => setShow(v === 'all' ? undefined : v)} />}
      {all.length > 1 && <select aria-label="Grupo" value={group ?? ''} onChange={(e) => setGroup(e.target.value || undefined)}><option value="">Todos os grupos</option>{all.map((s) => <option key={s.group}>{s.group}</option>)}</select>}</div>
    {!all.length ? <Empty icon="musica">Guarde aqui os álbuns e photocards que você tem e os que procura.</Empty> : !list.length && <Empty icon="musica">Nada aqui com esse filtro.</Empty>}
    {list.map((s) => <section key={s.group} className="kc-group card"><h2>{s.group} <small>{count(s.have, s.want)}</small></h2>
      {s.members.map((m) => <div key={m.name ?? ''} className="kc-member"><h3>{m.name ?? 'Do grupo'}</h3><ul className="kc-grid">{m.items.map((p) => <li key={p.id}><button type="button" className={`kc-item ${p.type} ${p.have ? '' : 'want'}`} onClick={() => set(p.id)}>{photoOk(p.image) ? <img src={p.image} alt="" /> : <span aria-hidden="true"><Icon name={p.type === 'album' ? 'musica' : 'foto'} scale={2.4} /></span>}<b>{p.title}</b>{!p.have && <small>procuro</small>}</button></li>)}</ul></div>)}</section>)}
    {open && <PieceSheet key={open} id={open === 'novo' ? undefined : open} group={group} onClose={() => set(undefined)} />}
  </section>;
}
function PieceSheet({ id, group, onClose }: { id?: string; group?: string; onClose: () => void }) {
  const db = useDb();
  const store = useStore();
  const s = useSettings();
  const old = get(db, 'piece', id);
  const [p, set] = useState<Draft>(() => old ?? { group: group ?? '', title: '', type: 'card', have: true });
  const put = (f: Partial<Draft>) => set((x) => ({ ...x, ...f }));
  const groups = groupsOf(db, artistsOf(s)), members = membersOf(db, spelled(p.group, groups));
  const ready = !!(p.group.trim() && p.title.trim());
  const save = (again: boolean) => {
    if (!ready) return;
    const made = { ...p, group: spelled(p.group, groups), member: p.member?.trim() ? spelled(p.member, members) : undefined, title: p.title.trim() };
    store.run((d, c) => [{ ...(get(d, 'piece', id) ?? c.base()), ...made, kind: 'piece' } as Piece], 'Guardado na coleção');
    if (again) set({ ...made, title: '', image: undefined, wishId: undefined }); else onClose();
  };
  const wish = () => store.run((d, c) => { const r = get(d, 'piece', id); if (!r) return []; const w = A.newWish(c, [r.title, r.member ?? r.group].join(', '), { category: 'Álbuns e photocards', image: r.image }); return [w, { ...r, wishId: w.id }]; }, 'Está na wishlist');
  return <Sheet title={old ? 'Item da coleção' : 'Novo item'} onClose={onClose}><form className="stack" onSubmit={(e: FormEvent) => { e.preventDefault(); save(false); }}>
    {photoOk(p.image) && <img className="kc-big" src={p.image} alt="" />}
    <Pick label="Tipo" value={p.type} options={PIECES} onPick={(type) => type && put({ type })} />
    <Pick label="Situação" value={p.have ? 'have' : 'want'} options={[['have', 'Tenho'], ['want', 'Procuro']]} onPick={(v) => v && put({ have: v === 'have' })} />
    <div className="two"><Field label="Grupo ou artista">{(x) => <input id={x} list="pc-grupos" maxLength={60} value={p.group} onChange={(e) => put({ group: e.target.value })} />}</Field>
      <Field label="Integrante" hint="Vazio vale para o grupo todo">{(x) => <input id={x} list="pc-pessoas" maxLength={60} value={p.member ?? ''} onChange={(e) => put({ member: e.target.value })} />}</Field></div>
    <Field label="Nome" hint="O álbum, a versão ou de onde é o card">{(x) => <input id={x} maxLength={120} value={p.title} onChange={(e) => put({ title: e.target.value })} />}</Field>
    <div className="actions"><ImageButton label={p.image ? 'Trocar imagem' : 'Pôr imagem'} max={560} onPick={(image) => put({ image })} />{p.image && <Button kind="text" onClick={() => put({ image: undefined })}>Tirar imagem</Button>}{old && !old.have && !get(db, 'wish', old.wishId) && <Button onClick={wish}>Pôr na wishlist</Button>}</div>
    <div className="actions"><Button kind="main" type="submit" disabled={!ready}>Guardar</Button>{!old && <Button disabled={!ready} onClick={() => save(true)}>Guardar e pôr outro</Button>}{old && <Button kind="text" onClick={() => { store.run((_, c) => A.remove(c, old), 'Tirado da coleção'); onClose(); }}>Apagar</Button>}</div>
    <datalist id="pc-grupos">{groups.map((g) => <option key={g} value={g} />)}</datalist><datalist id="pc-pessoas">{members.map((m) => <option key={m} value={m} />)}</datalist>
  </form></Sheet>;
}
