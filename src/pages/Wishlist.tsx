import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import * as A from '../core/actions';
import * as M from '../core/money';
import { shelfFor, toMedia, twin } from '../core/library';
import { photoOk } from '../core/photo';
import { suggestCosts } from '../core/shop';
import { arrived, askAgain, findLink, grabber, isResting, REST_DAYS, restUntil, typeName, WISH_TYPES } from '../core/link';
import { relativeDay } from '../core/dates';
import { capLeft, wishSpent } from '../core/extras';
import { all, get, type Jar, type Wish, type WishStatus } from '../core/model';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { cloud } from '../data/cloud';
import { useUi } from '../app/ui';
import { AutoText, Button, Card, DateInput, Empty, Field, Icon, Pick, Sheet, Toggle } from '../ui/kit';
import { shrink } from '../ui/photos';
import { JarBox } from './Dinheiro';
import { Bar, MoneyInput } from './moneyparts';
import { PageTitle } from './parts';
import { pullInfo, saveLink } from './wishlink';
import { OCCASIONS, wishCard, wishData } from '../core/us';
import { useUs } from '../app/us';
import { Mandar } from './Mandar';

const STATUS: Record<WishStatus, string> = { want: 'Desejado', research: 'Pesquisando', plan: 'Planejado', unlocked: 'Desbloqueado', redeemed: 'Resgatado na loja', got: 'Já tenho', removed: 'Não quero mais' };
const isOpen = (w: Wish) => w.status !== 'got' && w.status !== 'removed';
export const WishPic = ({ wish }: { wish: Wish }) => (photoOk(wish.image) ? <img className="wish-pic" src={wish.image} alt="" /> : <span className="wish-pic" aria-hidden="true"><Icon name="desejo" scale={3} /></span>);

export function Wishlist() {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const { rest } = useSettings();
  const { today } = useNow();
  useShared();
  const [text, set] = useState('');
  const [cat, setCat] = useState<string>();
  const [past, setPast] = useState(false);
  const everything = all(db, 'wish');
  const open = everything.filter(isOpen).sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || b.createdAt.localeCompare(a.createdAt));
  const used = [...new Set([...WISH_TYPES.map(([k]) => k), ...open.map((w) => w.category ?? '')])].filter((k) => k && open.some((w) => w.category === k));
  const filter = used.length > 1 || (used.length === 1 && open.some((w) => !w.category));
  const asking = past ? undefined : askAgain(db, today);
  const list = (past ? everything.filter((w) => !isOpen(w)) : open).filter((w) => !cat || w.category === cat);
  const priced = open.filter((w) => w.cents);
  const kept = open.reduce((n, w) => { const j = M.jarOfWish(db, w.id); return n + (j ? M.jarBalance(db, j.id) : 0); }, 0);
  const total = priced.reduce((n, w) => n + w.cents!, 0);
  const planned = priced.filter((w) => w.status === 'plan').reduce((n, w) => n + w.cents!, 0);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (findLink(text)) { const id = saveLink(store, text, cat); set(''); if (id) ui.wish(id); return; }
    const p = M.parseMoney(text, '2027-01-01');
    // Só tira o valor do nome quando ele vem escrito como dinheiro: "Persona 5" continua inteiro.
    const money = /R\$|reais|\d,\d{1,2}(\s|$)/i.test(text) && p.cents && p.title;
    store.run((_, c) => [A.newWish(c, money ? p.title : text, { cents: money ? p.cents : undefined, category: cat, restUntil: restUntil(c.today, rest) })], 'Desejo guardado');
    set('');
  };
  return (
    <>
      <PageTitle icon="desejo" title="Wishlist" />
      <form className="quick solo" onSubmit={add}><span aria-hidden="true">+</span><input aria-label="Novo desejo" placeholder="O que você quer? Escreva ou cole um link" enterKeyHint="done" value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <Button kind="main" type="submit">Pôr</Button>}</form>
      {(filter || everything.some((w) => !isOpen(w))) && <div className="pick" role="group" aria-label="Filtrar">
        <button type="button" aria-pressed={!cat && !past} onClick={() => { setCat(undefined); setPast(false); }}>Tudo</button>
        {filter && used.map((k) => <button type="button" key={k} aria-pressed={cat === k} onClick={() => { setCat(cat === k ? undefined : k); setPast(false); }}>{typeName(k)}</button>)}
        {everything.some((w) => !isOpen(w)) && <button type="button" aria-pressed={past} onClick={() => { setPast(!past); setCat(undefined); }}>Já tenho</button>}
      </div>}
      {asking && <AskAgain key={asking.id} wish={asking} />}
      {list.length ? <div className="wishes">{list.map((w) => { const jar = M.jarOfWish(db, w.id); const has = jar ? M.jarBalance(db, jar.id) : 0; return (
        <button type="button" key={w.id} className="card wish" onClick={() => ui.wish(w.id)}>
          <WishPic wish={w} />
          <span className="wish-text"><b>{w.favorite && <><Icon name="favorito" scale={1.4} /><span className="sr">Prioridade: </span></>}{w.title}</b>{w.cents ? <span>{M.brl(w.cents)}</span> : w.abroad ? <span>{w.abroad}</span> : null}{w.status !== 'want' && <small>{STATUS[w.status]}</small>}
            {isOpen(w) && jar && w.cents ? <><Bar value={has} total={w.cents} label={`Guardado ${M.brl(has)}`} /><small>{has >= w.cents ? 'já dá para comprar' : `faltam ${M.brl(w.cents - has)}`}</small></> : has > 0 ? <small>{M.brl(has)} guardados</small> : null}{isResting(w, today) && !jar && <small>descansando até {relativeDay(w.restUntil!, today)}</small>}</span>
        </button>); })}</div> : <Empty icon="desejo">{past ? 'Nada por aqui ainda.' : 'Escreva só o nome. Ou cole o link da loja, e eu procuro foto e preço.'}</Empty>}
      {!past && total > 0 && <Card title="Somando"><dl className="facts"><div><dt>Tudo que tem preço</dt><dd>{M.brl(total)}</dd></div>{planned > 0 && <div><dt>Planejados</dt><dd>{M.brl(planned)}</dd></div>}<div><dt>Guardado para eles</dt><dd>{M.brl(kept)}</dd></div></dl></Card>}
      {!past && open.length > 0 && <Cap />}
      {!past && store.guest && <><FromComputer /><FromPhone /><details className="plain-details"><summary>Esperar antes de comprar</summary><div className="stack tight"><p className="fine">Um desejo novo descansa esses dias. Depois, pergunto aqui se você ainda quer.</p><RestDays /></div></details></>}
    </>
  );
}
/** Endereço que chegou pelo Compartilhar do iPhone ou pelo botão de favoritos. */
function useShared() {
  const store = useStore();
  const ui = useUi();
  const go = useNavigate();
  const { search, hash } = useLocation();
  const done = useRef<string>(undefined);
  useEffect(() => {
    const got = arrived(search, hash);
    if (!got || done.current === got.link) return;
    done.current = got.link;
    go('/wishlist', { replace: true });
    const id = saveLink(store, got.link, undefined, got.html);
    if (id) ui.wish(id);
  }, [search, hash, store, ui, go]);
}
function AskAgain({ wish }: { wish: Wish }) {
  const store = useStore();
  const { rest } = useSettings();
  const { today } = useNow();
  const answer = (f: Partial<Wish>, m: string) => store.run((d) => { const r = get(d, 'wish', wish.id); return r ? [{ ...r, ...f }] : []; }, m);
  return (
    <section className="card soft ask-again" aria-label="Ainda quer?">
      <WishPic wish={wish} />
      <div className="grow"><p>Ainda quer <b>{wish.title}</b>?</p>
        <div className="actions"><Button kind="main" onClick={() => answer({ restUntil: undefined }, 'Continua na lista')}>Ainda quero</Button><Button onClick={() => answer({ restUntil: undefined, status: 'removed' }, 'Saiu da lista')}>Não quero mais</Button><Button kind="text" onClick={() => answer({ restUntil: restUntil(today, rest || REST_DAYS) }, 'Pergunto de novo depois')}>depois</Button></div></div>
    </section>
  );
}
/** Um limite que a pessoa escolhe. Avisa na hora da compra, e não impede nada. */
function Cap() {
  const db = useDb();
  const store = useStore();
  const { wishCap } = useSettings();
  const { today } = useNow();
  const left = capLeft(db, today), spent = wishSpent(db, today);
  return <Card title="Teto do mês"><div className="stack tight">
    {left !== undefined && <><Bar value={spent} total={wishCap!} label={`${M.brl(spent)} de ${M.brl(wishCap!)}`} /><p className="fine">{left >= 0 ? `Cabem mais ${M.brl(left)} este mês.` : `Passou ${M.brl(-left)} este mês.`} Conta o que você registra como compra aqui.</p></>}
    <label className="field"><span className={left === undefined ? 'fine' : 'sr'}>Quanto quer gastar por mês com desejos? É opcional.</span><MoneyInput optional label="Teto do mês" value={wishCap} onSave={(v) => store.run((d, c) => A.saveSettings(d, c, { wishCap: v || undefined }), v ? 'Teto guardado' : 'Sem teto')} /></label>
  </div></Card>;
}
function RestDays() {
  const store = useStore();
  const { rest = REST_DAYS } = useSettings();
  return <Pick label="Dias de descanso" value={rest} options={[[0, 'não esperar'], [3, '3 dias'], [7, '7 dias'], [15, '15 dias'], [30, '30 dias']]} onPick={(v) => store.run((d, c) => A.saveSettings(d, c, { rest: v }), 'Vale para os próximos desejos')} />;
}
// O React não aceita endereço "javascript:", então ele entra direto no elemento. É um texto fixo do app.
const Grabber = () => <a className="btn mini" draggable ref={(el) => { el?.setAttribute('href', grabber(location.origin)); }} onClick={(e) => e.preventDefault()}>Guardar na wishlist</a>;
const shortcut = () => `${location.origin}/wishlist?link=`;
const copyShortcut = (say: (m: string) => void) => navigator.clipboard.writeText(shortcut()).then(() => say('Endereço copiado'), () => say('Não consegui copiar. Selecione o endereço e copie.'));
/** Os ajustes da wishlist, sem o passo a passo. Ficam em Ajustes para quem já leu as explicações. */
export function WishSettings() {
  const store = useStore();
  return <Card title="Wishlist"><div className="stack">
    <Field label="Esperar antes de comprar">{() => <RestDays />}</Field>
    <div className="from-pc"><Field label="Botão para a barra de favoritos">{() => <div><Grabber /></div>}</Field></div>
    <Field label="Endereço do atalho do iPhone">{() => <div className="stack tight"><code className="secret">{shortcut()}</code><div><Button className="mini" onClick={() => copyShortcut((m) => store.say(m))}>copiar</Button></div></div>}</Field>
  </div></Card>;
}
function FromComputer() {
  return <details className="plain-details from-pc"><summary>Salvar direto do computador</summary><div className="stack tight">
    <p className="fine">Mercado Livre, Magalu, Shopee e KaBuM! não deixam o app ler a página pelo link. Este botão lê a página que você está vendo, com foto e preço.</p>
    <ol className="how">
      <li>Mostre a barra de favoritos do navegador (Ctrl + Shift + B, ou ⌘ + Shift + B no Mac).</li>
      <li>Arraste este botão para ela: <Grabber /></li>
      <li>Na página do produto, clique nele.</li>
    </ol>
  </div></details>;
}
function FromPhone() {
  const store = useStore();
  return <details className="plain-details"><summary>Salvar direto do iPhone</summary><div className="stack tight">
    <p className="fine">Você monta um atalho uma vez. Depois, em qualquer loja: Compartilhar e Guardar na wishlist.</p>
    <ol className="how">
      <li>Copie este endereço: <code>{shortcut()}</code> <Button className="mini" onClick={() => copyShortcut((m) => store.say(m))}>copiar</Button></li>
      <li>No app Atalhos, toque em + e adicione a ação <b>Abrir URLs</b>.</li>
      <li>No campo da ação, cole o endereço. Logo depois dele, sem espaço, escolha a variável <b>Entrada do Atalho</b>.</li>
      <li>Nas informações do atalho (o i), ligue <b>Mostrar na Folha de Compartilhamento</b>. Nos tipos que ele recebe, deixe só <b>URLs</b>.</li>
      <li>Dê o nome de <b>Guardar na wishlist</b> e toque em OK.</li>
    </ol>
    <p className="fine">Ele abre no Safari. {cloud ? 'Se você usa o app pela Tela de Início, entre na mesma conta também no Safari, uma vez, para o desejo aparecer nos dois.' : 'O desejo fica guardado no Safari.'}</p>
  </div></details>;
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
  const [pulling, setPulling] = useState(false);
  const [sure, setSure] = useState(false);
  const linked = useUs(), shared = linked.items.find((i) => i.id === `wish:${id}` && i.mine);
  const w = get(db, 'wish', id);
  if (!w) return null;
  const save = (f: Partial<Wish>, m?: string) => store.run((d) => { const r = get(d, 'wish', id); return r ? [{ ...r, ...f }, ...('title' in f || 'image' in f ? twin(d, r, 'title' in f ? { title: f.title } : { image: f.image }) : [])] : []; }, m);
  const media = get(db, 'media', w.mediaId);
  const shelf = shelfFor(w.category);
  const jar = M.jarOfWish(db, id);
  const loose = jar ? [] : all(db, 'jar').filter((j) => !j.wishId);
  const cards = all(db, 'card');
  const room = capLeft(db, today);
  const link = w.link && /^https?:\/\//i.test(w.link) ? w.link : undefined;
  const finish = (register: boolean) => { store.run((d, c) => { const out = M.buyWish(d, c, w, register ? { cents: w.cents!, cardId: cardId || undefined } : undefined); return !media && shelf && keep ? [...toMedia(c, { ...w, status: 'got' }, shelf.id, true), ...out.slice(1)] : out; }, register ? 'Compra registrada em Dinheiro' : 'Marcado como já tenho'); onClose(); };
  const image = async (f?: File) => { if (!f) return; try { const data = await shrink(f, 640); save({ image: data }, 'Imagem guardada'); } catch { store.say('Não consegui abrir essa imagem. Tente uma em JPG ou PNG.'); } };
  const occasion = <Field label="Para quando">{() => <Pick label="Para quando" clearable value={w.occasion} options={OCCASIONS.map((o) => [o, o] as const)} onPick={(o) => save({ occasion: o })} />}</Field>;
  return (
    <Sheet title="Desejo" onClose={onClose}>
      <div className="stack">
        <AutoText className="big" aria-label="Nome" required value={w.title} onSave={(title) => save({ title })} />
        {photoOk(w.image) && <img className="wish-big" src={w.image} alt="" />}
        <div className="two">
          <Field label="Preço" hint={!w.cents && w.abroad ? `Na loja: ${w.abroad}` : undefined}>{(x) => <MoneyInput id={x} optional value={w.cents} onSave={(cents) => save({ cents: cents || undefined })} />}</Field>
          <Field label="Link">{(x) => <AutoText id={x} inputMode="url" placeholder="https://" value={w.link ?? ''} onSave={(v) => save({ link: v.trim() ? (/^[a-z]+:/i.test(v.trim()) ? v.trim() : `https://${v.trim()}`) : undefined })} />}</Field>
        </div>
        {link && <p><a href={link} target="_blank" rel="noreferrer noopener">Abrir {w.store ? `em ${w.store}` : 'a página'}</a>{isOpen(w) && (!w.image || !w.cents) && <> <Button kind="text" className="mini" disabled={pulling} onClick={async () => { setPulling(true); await pullInfo(store, id); setPulling(false); }}>{pulling ? 'procurando' : 'puxar foto e preço'}</Button></>}</p>}
        <Field label="Tipo">{() => <Pick label="Tipo" clearable value={w.category} options={[...WISH_TYPES, ...(w.category && !WISH_TYPES.some(([k]) => k === w.category) ? [[w.category, w.category] as [string, string]] : [])]} onPick={(category) => save({ category })} />}</Field>
        {isOpen(w) && w.status !== 'redeemed' && (jar
          ? <Card className="soft" title="Guardando para isso"><JarBox jar={jar} /></Card>
          : <Button onClick={() => store.run((_, c) => [{ ...c.base(), kind: 'jar', name: w.title, wishId: id } as Jar, { ...w, status: 'plan' }], 'Reserva criada')}>Juntar dinheiro para isso</Button>)}
        {isOpen(w) && w.status !== 'redeemed' && loose.length > 0 && <Field label="Ou use uma reserva que você já tem">{() => <div className="pick">{loose.map((j) => <button type="button" key={j.id} onClick={() => store.run(() => [{ ...j, wishId: id }, { ...w, status: 'plan' }], 'Reserva ligada a este desejo')}>{j.name || 'Reserva'} <small>{M.brl(M.jarBalance(db, j.id))}</small></button>)}</div>}</Field>}
        {isOpen(w) && linked.state === 'on' && <Toggle label={`Abrir para ${linked.name}`} hint="Aparece em Desejos, no us" on={!!shared} onChange={(on) => { if (on) linked.us.put('wish', { ...wishData(w, w.cents ? M.brl(w.cents) : w.abroad), photo: photoOk(w.image) ? linked.us.addPhoto(w.image) : undefined }, {}, `wish:${w.id}`); else if (shared) linked.us.remove(shared); }} />}
        {isOpen(w) && linked.state === 'on' && !!shared && occasion}
        {isOpen(w) && (buying && shared && !sure
          ? <div className="note stack tight"><p>Este desejo está aberto para {linked.name}. Quer perguntar antes de comprar?</p><p className="fine">O app sempre pergunta isso em desejos abertos.</p><div className="actions"><Button onClick={() => setSure(true)}>Já tenho mesmo</Button><Button kind="text" onClick={() => setBuying(false)}>Vou perguntar</Button></div></div>
          : buying
          ? <div className="note stack tight"><p>{w.cents ? `Quer registrar ${M.brl(w.cents)} como gasto em Dinheiro?` : 'Sem preço, só marco como "já tenho". Para registrar o gasto, escreva o preço acima.'}</p>
            {!!w.cents && room !== undefined && <p className="fine">{w.cents <= room ? `Cabe no teto do mês. Sobram ${M.brl(room - w.cents)}.` : `Passa ${M.brl(w.cents - Math.max(0, room))} do teto que você escolheu para o mês. Você decide.`}</p>}
            {!!w.cents && cards.length > 0 && <Pick label="Como pagou" value={cardId} options={[['', 'Na conta'], ...cards.map((k) => [k.id, k.name] as [string, string])]} onPick={(v) => setCard(v ?? '')} />}
            {!media && shelf && <Toggle label={`Pôr em ${shelf.name} na biblioteca`} on={keep} onChange={setKeep} />}
            {media && <p className="fine">Na biblioteca, vai ficar marcado como seu.</p>}
            <div className="actions">{!!w.cents && <Button kind="main" onClick={() => finish(true)}>Sim, registrar</Button>}<Button onClick={() => finish(false)}>{w.cents ? 'Não, só marcar' : 'Marcar'}</Button><Button kind="text" onClick={() => setBuying(false)}>Voltar</Button></div></div>
          : <Button kind="main" onClick={() => setBuying(true)}>Já tenho</Button>)}
        <details>
          <summary>Mais opções</summary>
          <div className="stack">
            {!shared && occasion}
            <Toggle label="É prioridade" on={!!w.favorite} onChange={(favorite) => save({ favorite })} />
            <Field label="Situação">{() => <Pick label="Situação" value={w.status} options={(['want', 'research', 'plan', ...(w.status === 'redeemed' ? ['redeemed'] : []), 'got', 'removed'] as WishStatus[]).map((k) => [k, STATUS[k]] as const)} onPick={(v) => { if (v === 'got' && shared && !sure) setBuying(true); else if (v) save({ status: v }); }} />}</Field>
            {game && <Field label="Custo em pontos na loja" hint="Preencha para ele aparecer na loja de recompensas.">{(x) => <><input id={x} type="number" min={0} max={100000} value={w.points ?? ''} onChange={(e) => save({ points: Math.max(0, Math.min(100000, Math.round(Number(e.target.value) || 0))) || undefined })} /><Suggest today={today} onPick={(points) => save({ points })} /></>}</Field>}
            <div className="two"><Field label="Loja">{(x) => <AutoText id={x} value={w.store ?? ''} onSave={(v) => save({ store: v || undefined })} />}</Field><Field label="Queria até">{(x) => <DateInput id={x} value={w.wantBy ?? ''} onPick={(d) => save({ wantBy: d || undefined })} />}</Field></div>
            {w.wantBy && <p className="fine">{relativeDay(w.wantBy, today)}, sem compromisso.</p>}
            {isOpen(w) && <Field label="Perguntar se ainda quero em">{(x) => <DateInput id={x} value={w.restUntil ?? ''} onPick={(d) => save({ restUntil: d || undefined })} />}</Field>}
            <Field label="Por que eu quero">{(x) => <AutoText id={x} multiline value={w.why ?? ''} onSave={(v) => save({ why: v || undefined })} />}</Field>
            <div className="photo-row"><WishPic wish={w} /><div className="actions"><Button onClick={() => file.current?.click()}>{w.image ? 'Trocar imagem' : 'Pôr imagem'}</Button>{w.image && <Button kind="text" onClick={() => save({ image: undefined }, 'Imagem retirada')}>tirar</Button>}</div><input ref={file} type="file" accept="image/*" hidden data-slot="wish" onChange={(e) => { void image(e.target.files?.[0]); e.target.value = ''; }} /></div>
          </div>
        </details>
        <div className="actions quiet"><Mandar card={(note) => wishCard(w, w.cents ? M.brl(w.cents) : w.abroad, note)} image={w.image} note={w.why ? 'o motivo que escrevi' : undefined} /><Button kind="text" onClick={() => { store.run((d, c) => [...A.remove(c, w), ...(jar ? M.removeJar(d, c, jar) : [])], 'Desejo apagado'); onClose(); }}>Apagar</Button>{media ? <Button kind="text" onClick={() => ui.media(media.id)}>ver na biblioteca</Button> : shelf && <Button kind="text" onClick={() => store.run((_, c) => toMedia(c, w, shelf.id), `Também está em ${shelf.name}`)}>pôr na biblioteca</Button>}{jar && <Link className="btn text" to="/dinheiro" onClick={onClose}>ver em Dinheiro</Link>}</div>
      </div>
    </Sheet>
  );
}
export function Suggest({ today, onPick }: { today: string; onPick: (n: number) => void }) {
  const db = useDb();
  return <div className="pick" role="group" aria-label="Sugestões de custo">{suggestCosts(db, today).map(([name, n]) => <button type="button" key={name} onClick={() => onPick(n)}>{n} pts <small>{name}</small></button>)}</div>;
}
