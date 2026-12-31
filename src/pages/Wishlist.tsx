import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import * as A from '../core/actions';
import * as M from '../core/money';
import { shelfFor, toMedia, twin } from '../core/library';
import { photoOk } from '../core/photo';
import { suggestCosts } from '../core/shop';
import { relativeDay } from '../core/dates';
import { all, get, type Jar, type Wish, type WishStatus } from '../core/model';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { AutoText, Button, Card, DateInput, Empty, Field, Icon, Pick, Sheet, Toggle } from '../ui/kit';
import { shrink } from '../ui/photos';
import { JarBox } from './Dinheiro';
import { Bar, MoneyInput } from './moneyparts';
import { PageTitle } from './parts';

export const CATEGORIES = ['Jogos', 'Livros', 'K-pop', 'Colecionáveis', 'Roupas', 'Decoração', 'Eletrônicos', 'Experiências', 'Viagens', 'Outros'];
const STATUS: Record<WishStatus, string> = { want: 'Desejado', research: 'Pesquisando', plan: 'Planejado', unlocked: 'Desbloqueado', redeemed: 'Resgatado na loja', got: 'Já tenho', removed: 'Não quero mais' };
const isOpen = (w: Wish) => w.status !== 'got' && w.status !== 'removed';
export const WishPic = ({ wish }: { wish: Wish }) => (photoOk(wish.image) ? <img className="wish-pic" src={wish.image} alt="" /> : <span className="wish-pic" aria-hidden="true"><Icon name="desejo" scale={3} /></span>);

export function Wishlist() {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const [text, set] = useState('');
  const [cat, setCat] = useState<string>();
  const [past, setPast] = useState(false);
  const everything = all(db, 'wish');
  const open = everything.filter(isOpen).sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || b.createdAt.localeCompare(a.createdAt));
  const used = CATEGORIES.filter((k) => open.some((w) => w.category === k));
  const list = (past ? everything.filter((w) => !isOpen(w)) : open).filter((w) => !cat || w.category === cat);
  const priced = open.filter((w) => w.cents);
  const kept = open.reduce((n, w) => { const j = M.jarOfWish(db, w.id); return n + (j ? M.jarBalance(db, j.id) : 0); }, 0);
  const total = priced.reduce((n, w) => n + w.cents!, 0);
  const planned = priced.filter((w) => w.status === 'plan').reduce((n, w) => n + w.cents!, 0);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const p = M.parseMoney(text, '2027-01-01');
    // Só tira o valor do nome quando ele vem escrito como dinheiro: "Persona 5" continua inteiro.
    const money = /R\$|reais|\d,\d{1,2}(\s|$)/i.test(text) && p.cents && p.title;
    store.run((_, c) => [A.newWish(c, money ? p.title : text, { cents: money ? p.cents : undefined, category: cat })], 'Desejo guardado');
    set('');
  };
  return (
    <>
      <PageTitle icon="desejo" title="Wishlist" />
      <form className="quick solo" onSubmit={add}><span aria-hidden="true">+</span><input aria-label="Novo desejo" placeholder="O que você quer?" enterKeyHint="done" value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <Button kind="main" type="submit">Pôr</Button>}</form>
      {(used.length > 1 || everything.some((w) => !isOpen(w))) && <div className="pick" role="group" aria-label="Filtrar">
        <button type="button" aria-pressed={!cat && !past} onClick={() => { setCat(undefined); setPast(false); }}>Tudo</button>
        {used.length > 1 && used.map((k) => <button type="button" key={k} aria-pressed={cat === k} onClick={() => { setCat(cat === k ? undefined : k); setPast(false); }}>{k}</button>)}
        {everything.some((w) => !isOpen(w)) && <button type="button" aria-pressed={past} onClick={() => { setPast(!past); setCat(undefined); }}>Já tenho</button>}
      </div>}
      {list.length ? <div className="wishes">{list.map((w) => { const jar = M.jarOfWish(db, w.id); const has = jar ? M.jarBalance(db, jar.id) : 0; return (
        <button type="button" key={w.id} className="card wish" onClick={() => ui.wish(w.id)}>
          <WishPic wish={w} />
          <span className="wish-text"><b>{w.favorite && <><Icon name="favorito" scale={1.4} /><span className="sr">Prioridade: </span></>}{w.title}</b>{w.cents ? <span>{M.brl(w.cents)}</span> : null}{w.status !== 'want' && <small>{STATUS[w.status]}</small>}
            {isOpen(w) && jar && w.cents ? <><Bar value={has} total={w.cents} label={`Guardado ${M.brl(has)}`} /><small>{has >= w.cents ? 'já dá para comprar' : `faltam ${M.brl(w.cents - has)}`}</small></> : null}</span>
        </button>); })}</div> : <Empty icon="desejo">{past ? 'Nada por aqui ainda.' : 'Escreva só o nome. O preço e o link podem vir depois.'}</Empty>}
      {!past && total > 0 && <Card title="Somando"><dl className="facts"><div><dt>Tudo que tem preço</dt><dd>{M.brl(total)}</dd></div>{planned > 0 && <div><dt>Planejados</dt><dd>{M.brl(planned)}</dd></div>}<div><dt>Guardado para eles</dt><dd>{M.brl(kept)}</dd></div></dl></Card>}
    </>
  );
}
export function WishSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const db = useDb();
  const store = useStore();
  const { game } = useSettings();
  const { today } = useNow();
  const ui = useUi();
  const file = useRef<HTMLInputElement>(null);
  const [keep, setKeep] = useState(true);
  const [buying, setBuying] = useState(false);
  const [cardId, setCard] = useState('');
  const w = get(db, 'wish', id);
  if (!w) return null;
  const save = (f: Partial<Wish>, m?: string) => store.run((d) => { const r = get(d, 'wish', id); return r ? [{ ...r, ...f }, ...('title' in f || 'image' in f ? twin(d, r, 'title' in f ? { title: f.title } : { image: f.image }) : [])] : []; }, m);
  const media = get(db, 'media', w.mediaId);
  const shelf = shelfFor(w.category);
  const jar = M.jarOfWish(db, id);
  const cards = all(db, 'card');
  const link = w.link && /^https?:\/\//i.test(w.link) ? w.link : undefined;
  const finish = (register: boolean) => { store.run((d, c) => { const out = M.buyWish(d, c, w, register ? { cents: w.cents!, cardId: cardId || undefined } : undefined); return !media && shelf && keep ? [...toMedia(c, { ...w, status: 'got' }, shelf.id, true), ...out.slice(1)] : out; }, register ? 'Compra registrada em Dinheiro' : 'Marcado como já tenho'); onClose(); };
  const image = async (f?: File) => { if (!f) return; try { const data = await shrink(f, 640); save({ image: data }, 'Imagem guardada'); } catch { store.say('Não consegui abrir essa imagem. Tente uma em JPG ou PNG.'); } };
  return (
    <Sheet title="Desejo" onClose={onClose}>
      <div className="stack">
        <AutoText className="big" aria-label="Nome" required value={w.title} onSave={(title) => save({ title })} />
        <div className="two">
          <Field label="Preço">{(x) => <MoneyInput id={x} optional value={w.cents} onSave={(cents) => save({ cents: cents || undefined })} />}</Field>
          <Field label="Link">{(x) => <AutoText id={x} inputMode="url" placeholder="https://" value={w.link ?? ''} onSave={(v) => save({ link: v.trim() ? (/^[a-z]+:/i.test(v.trim()) ? v.trim() : `https://${v.trim()}`) : undefined })} />}</Field>
        </div>
        {link && <p><a href={link} target="_blank" rel="noreferrer noopener">Abrir a página</a></p>}
        {isOpen(w) && w.status !== 'redeemed' && (jar
          ? <Card className="soft" title="Guardando para isso"><JarBox jar={jar} /></Card>
          : <Button onClick={() => store.run((_, c) => [{ ...c.base(), kind: 'jar', name: w.title, wishId: id } as Jar, { ...w, status: 'plan' }], 'Reserva criada')}>Juntar dinheiro para isso</Button>)}
        {isOpen(w) && (buying
          ? <div className="note stack tight"><p>{w.cents ? `Quer registrar ${M.brl(w.cents)} como gasto em Dinheiro?` : 'Sem preço, só marco como "já tenho". Para registrar o gasto, escreva o preço acima.'}</p>
            {!!w.cents && cards.length > 0 && <Pick label="Como pagou" value={cardId} options={[['', 'Na conta'], ...cards.map((k) => [k.id, k.name] as [string, string])]} onPick={(v) => setCard(v ?? '')} />}
            {!media && shelf && <Toggle label={`Pôr em ${shelf.name} na biblioteca`} on={keep} onChange={setKeep} />}
            {media && <p className="fine">Na biblioteca, vai ficar marcado como seu.</p>}
            <div className="actions">{!!w.cents && <Button kind="main" onClick={() => finish(true)}>Sim, registrar</Button>}<Button onClick={() => finish(false)}>{w.cents ? 'Não, só marcar' : 'Marcar'}</Button><Button kind="text" onClick={() => setBuying(false)}>Voltar</Button></div></div>
          : <Button kind="main" onClick={() => setBuying(true)}>Já tenho</Button>)}
        <details>
          <summary>Mais opções</summary>
          <div className="stack">
            <Toggle label="É prioridade" on={!!w.favorite} onChange={(favorite) => save({ favorite })} />
            <Field label="Categoria">{() => <Pick label="Categoria" clearable value={w.category} options={CATEGORIES.map((k) => [k, k] as const)} onPick={(category) => save({ category })} />}</Field>
            <Field label="Situação">{() => <Pick label="Situação" value={w.status} options={(['want', 'research', 'plan', ...(w.status === 'redeemed' ? ['redeemed'] : []), 'got', 'removed'] as WishStatus[]).map((k) => [k, STATUS[k]] as const)} onPick={(v) => v && save({ status: v })} />}</Field>
            {game && <Field label="Custo em pontos na loja" hint="Preencha para ele aparecer na loja de recompensas.">{(x) => <><input id={x} type="number" min={0} max={100000} value={w.points ?? ''} onChange={(e) => save({ points: Math.max(0, Math.min(100000, Math.round(Number(e.target.value) || 0))) || undefined })} /><Suggest today={today} onPick={(points) => save({ points })} /></>}</Field>}
            <div className="two"><Field label="Loja">{(x) => <AutoText id={x} value={w.store ?? ''} onSave={(v) => save({ store: v || undefined })} />}</Field><Field label="Queria até">{(x) => <DateInput id={x} value={w.wantBy ?? ''} onPick={(d) => save({ wantBy: d || undefined })} />}</Field></div>
            {w.wantBy && <p className="fine">{relativeDay(w.wantBy, today)}, sem compromisso.</p>}
            <Field label="Por que eu quero">{(x) => <AutoText id={x} multiline value={w.why ?? ''} onSave={(v) => save({ why: v || undefined })} />}</Field>
            <div className="photo-row"><WishPic wish={w} /><div className="actions"><Button onClick={() => file.current?.click()}>{w.image ? 'Trocar imagem' : 'Pôr imagem'}</Button>{w.image && <Button kind="text" onClick={() => save({ image: undefined }, 'Imagem retirada')}>tirar</Button>}</div><input ref={file} type="file" accept="image/*" hidden data-slot="wish" onChange={(e) => { void image(e.target.files?.[0]); e.target.value = ''; }} /></div>
          </div>
        </details>
        <div className="actions quiet"><Button kind="text" onClick={() => { store.run((d, c) => [...A.remove(c, w), ...(jar ? M.removeJar(d, c, jar) : [])], 'Desejo apagado'); onClose(); }}>Apagar</Button>{media ? <Button kind="text" onClick={() => ui.media(media.id)}>ver na biblioteca</Button> : shelf && <Button kind="text" onClick={() => store.run((_, c) => toMedia(c, w, shelf.id), `Também está em ${shelf.name}`)}>pôr na biblioteca</Button>}{jar && <Link className="btn text" to="/dinheiro" onClick={onClose}>ver em Dinheiro</Link>}</div>
      </div>
    </Sheet>
  );
}
export function Suggest({ today, onPick }: { today: string; onPick: (n: number) => void }) {
  const db = useDb();
  return <div className="pick" role="group" aria-label="Sugestões de custo">{suggestCosts(db, today).map(([name, n]) => <button type="button" key={name} onClick={() => onPick(n)}>{n} pts <small>{name}</small></button>)}</div>;
}
