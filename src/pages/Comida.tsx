import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { remove, saveSettings } from '../core/actions';
import { addDays, relativeDay, type Day } from '../core/dates';
import { amountOf, findFood, goodCode, kcalOf, NUTRI, nutriOf, nutriText, type Food, type Per, type TacoRow } from '../core/food';
import { mealNutri, MEALS, mealsOn, mealWords, newMeal, sumKcal, sumNutri, usual } from '../core/meals';
import { get, type Meal, type MealTime } from '../core/model';
import { photoOk } from '../core/photo';
import { doodleOf, plateOf, type DoodleId } from '../core/plate';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUs } from '../app/us';
import { AutoText, Button, DateInput, Field, Icon, Pick, Sheet, Toggle } from '../ui/kit';
import { ImageButton } from '../ui/photos';
import { Dish, Doodle, flatten, useGoth } from '../ui/plate';
import { Choose, MontarPrato } from './Prato';

const Scanner = lazy(() => import('./Scanner'));
/** Pergunta ao servidor do app, que procura no Open Food Facts. */
async function products(ask: string): Promise<Food[]> {
  const res = await fetch(`/api/comida?v=2&${ask}`);
  if (!res.ok) throw new Error();
  return (await res.json() as { list: Food[] }).list;
}
type Table = TacoRow[];
function Nutri({ v }: { v: Per }) {
  return <dl className="nutri">{NUTRI.map(([name, unit], i) => <div key={name}><dt>{name}</dt><dd>{v[i] == null ? <span aria-label="sem informação">–</span> : nutriText(v[i]!, unit)}</dd></div>)}</dl>;
}
/** Contar calorias é uma escolha. Desligado, a página fica só com os pratinhos. */
const useCount = () => useSettings().calories !== false;
const TONE: Record<MealTime, number> = { morning: 3, lunch: 2, snack: 0, dinner: 4 };
const FACE: Record<MealTime, DoodleId> = { morning: 'cafe', lunch: 'arroz', snack: 'morango', dinner: 'sopa' };
/** O que eu comi, um dia por vez: um pratinho para cada refeição. Dia em branco é só um dia em branco. */
export function Diary({ day, setDay }: { day: Day; setDay: (d: Day) => void }) {
  const db = useDb();
  const store = useStore();
  const count = useCount();
  const { today } = useNow();
  const [open, setOpen] = useState<string>();
  const [adding, setAdding] = useState<MealTime>();
  const [table, setTable] = useState<Table>([]);
  const list = mealsOn(db, day), sum = sumKcal(list), rest = sumNutri(list, table), meal = get(db, 'meal', open);
  useEffect(() => { void import('../data/taco.json').then((m) => setTable(m.default as unknown as Table)); }, []);
  return <section className="diary" aria-label="O que eu comi">
    <header><h2>Minhas comidinhas</h2><div className="day-nav"><button type="button" className="icon-btn" aria-label="Dia anterior" onClick={() => setDay(addDays(day, -1))}><Icon name="antes" /></button><span aria-live="polite">{relativeDay(day, today)}</span><button type="button" className="icon-btn" aria-label="Dia seguinte" disabled={day >= today} onClick={() => setDay(addDays(day, 1))}><Icon name="depois" /></button></div></header>
    <div className="plates">{MEALS.map(([at, name]) => <MealCard key={at} at={at} name={name} list={list.filter((m) => m.at === at)} onAdd={() => setAdding(at)} onOpen={setOpen} />)}</div>
    {count && (sum.known > 0 || rest.total.some((x) => x !== null)) && <div className="day-sum"><p className="day-kcal">{sum.known > 0 && <b>{sum.kcal} kcal</b>}{sum.missing > 0 && <small>{sum.missing === 1 ? 'falta o valor de 1 item' : `falta o valor de ${sum.missing} itens`}</small>}</p>
      {rest.total.some((x) => x !== null) && <Nutri v={rest.total} />}{rest.partial && rest.total.some((x) => x !== null) && <p className="fine">Algum item está sem todos os valores. A soma conta só o que existe.</p>}</div>}
    <Toggle label="Contar calorias" hint={count ? 'Mostra calorias e nutrientes. Desligar não apaga nada.' : 'Só os pratinhos e o que tinha neles'} on={count} onChange={(calories) => store.run((d, c) => saveSettings(d, c, { calories }))} />
    {adding && <Add key={adding} at={adding} day={day} table={table} onClose={() => setAdding(undefined)} />}
    {meal && <Edit key={meal.id} m={meal} nutri={mealNutri(meal, table)} today={today} onClose={() => setOpen(undefined)} />}
  </section>;
}
function MealCard({ at, name, list, onAdd, onOpen }: { at: MealTime; name: string; list: Meal[]; onAdd: () => void; onOpen: (id: string) => void }) {
  const { state, name: who } = useUs();
  const count = useCount();
  const [send, setSend] = useState(false);
  const pics = list.filter((m) => photoOk(m.image)), [first, ...more] = pics, part = sumKcal(list), names = list.map((m) => m.text).filter(Boolean), t = TONE[at];
  return <article className={`meter plate-card m${t} ${list.length ? 'on' : ''}`}>
    <header><span className={`meter-icon t${t}`}><Doodle id={FACE[at]} /></span><h3>{name}</h3>{count && part.known > 0 && <small>{part.kcal} kcal</small>}<button type="button" className="plate-add" aria-label={`Anotar em ${name}`} title="Anotar" onClick={onAdd}><Icon name="soma" /></button></header>
    {list.length ? <div className="plate-in">
      <div className="plate-pics"><button type="button" className="plate-pic" aria-label={first ? `Abrir ${first.text || 'a foto'}` : `Anotar mais em ${name}`} onClick={() => (first ? onOpen(first.id) : onAdd())}><Dish at={at} of={first} names={names} /></button>{more.length > 0 && <span className="plate-more">{more.map((m) => <button type="button" key={m.id} aria-label={`Abrir ${m.text || 'a foto'}`} onClick={() => onOpen(m.id)}><Dish at={at} of={m} /></button>)}</span>}</div>
      <div className="plate-list"><ul>{list.map((m) => <li key={m.id}><button type="button" onClick={() => onOpen(m.id)}><Doodle id={m.text ? doodleOf(m.text) : 'prato'} /><span><b>{m.text || 'Foto'}</b>{count && (m.amount || m.kcal !== undefined) && <small>{[m.amount && `${m.amount.toLocaleString('pt-BR')} g`, m.kcal !== undefined && `${m.kcal} kcal`].filter(Boolean).join(', ')}</small>}</span></button></li>)}</ul>
        {state === 'on' && <button type="button" className="linkish plate-send" onClick={() => setSend(true)}><Icon name="us" scale={1.7} />mandar para {who}</button>}</div>
    </div> : <button type="button" className="plate-empty" aria-label={`Anotar em ${name}, pratinho vazio`} onClick={onAdd}><Dish at={at} /></button>}
    {send && <SendMeal at={at} name={name} list={list} onClose={() => setSend(false)} />}
  </article>;
}
/** Vai a imagem do pratinho e os nomes. Calorias e quantidades ficam só aqui. */
function SendMeal({ at, name, list, onClose }: { at: MealTime; name: string; list: Meal[]; onClose: () => void }) {
  const { us, name: who } = useUs();
  const store = useStore();
  const goth = useGoth();
  const pics = list.filter((m) => photoOk(m.image)), what = mealWords(list);
  const [picked, pick] = useState(pics[0]?.id);
  const [text, setText] = useState('');
  const [names, setNames] = useState(true);
  const [busy, setBusy] = useState(false);
  const pic = pics.find((m) => m.id === picked), words = list.map((m) => m.text).filter(Boolean);
  const send = async () => {
    setBusy(true);
    try {
      const photo = us.addPhoto(await flatten(at, goth, pic, words));
      us.put('post', { text: text.trim() || undefined, photo, meal: { name, ...(names && what ? { what } : {}) } });
      store.say('Foi para o us'); onClose();
    } catch { setBusy(false); store.say('Não consegui montar a imagem. Tente de novo.'); }
  };
  return <Sheet title={`Mandar para ${who}`} onClose={onClose}><div className="stack">
    <figure className="us-meal preview"><Dish at={at} of={pic} names={words} /><figcaption><b>{name}</b>{names && what && <span>{what}</span>}</figcaption></figure>
    {pics.length > 1 && <div className="minis" role="group" aria-label="Qual pratinho">{pics.map((m) => <button type="button" key={m.id} aria-pressed={m.id === picked} aria-label={m.text || 'Foto'} onClick={() => pick(m.id)}><Dish at={at} of={m} /></button>)}</div>}
    <Field label="Escrever algo junto">{(x) => <textarea id={x} rows={2} maxLength={2000} placeholder="Opcional" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
    {what && <Toggle label="Dizer o que tinha" on={names} onChange={setNames} />}
    <p className="fine">Calorias e quantidades não vão junto.</p>
    <div className="actions"><Button kind="main" disabled={busy} onClick={() => void send()}>{busy ? 'Enviando' : 'Enviar'}</Button><Button kind="text" onClick={onClose}>Cancelar</Button></div>
  </div></Sheet>;
}
/** Anotar em uma refeição. Continua aberto, para pôr uma coisa depois da outra no prato. */
function Add({ at, day, table, onClose }: { at: MealTime; day: Day; table: Table; onClose: () => void }) {
  const db = useDb();
  const store = useStore();
  const goth = useGoth();
  const count = useCount();
  const [text, setText] = useState('');
  const [food, setFood] = useState<Food>();
  const [scan, setScan] = useState(false);
  const [photo, setPhoto] = useState<string>();
  const [web, setWeb] = useState<{ q: string; list?: Food[]; bad?: boolean }>();
  const asked = useRef('');
  const q = text.trim(), here = mealsOn(db, day).filter((m) => m.at === at), again = usual(db, at, day), found = q ? findFood(table, q) : [], more = web?.q === q ? web : undefined;
  const add = (words: string, rest: Parameters<typeof newMeal>[4] = {}) => { store.run((_, c) => newMeal(c, words, day, at, rest), 'Anotado'); setText(''); };
  const submit = (e: FormEvent) => { e.preventDefault(); if (q) add(q); };
  const look = async () => {
    asked.current = q; setWeb({ q });
    try { const got = await products(`q=${encodeURIComponent(q)}`); if (asked.current === q) setWeb({ q, list: got }); } catch { if (asked.current === q) setWeb({ q, bad: true }); }
  };
  // Sem contar, tocar na comida já anota: não precisa dizer a quantidade.
  const choose = (f: Food) => (count ? setFood(f) : add(f.name));
  const choice = (f: Food) => <li key={`${f.from}${f.name}`}><button type="button" onClick={() => choose(f)}><Doodle id={doodleOf(f.name)} /><span><b>{f.name}</b>{count && <small>{f.kcal} kcal em 100 g</small>}</span></button></li>;
  if (photo) return <MontarPrato photo={photo} at={at} onClose={() => setPhoto(undefined)} onDone={(p) => { add(text, p); onClose(); }} />;
  if (scan) return <Code onClose={() => setScan(false)} onFood={(f) => { setScan(false); choose(f); }} />;
  if (food) return <Portion f={food} onClose={() => setFood(undefined)} onAdd={(amount) => { add(food.name, { amount, kcal: kcalOf(food, amount), ...(food.per ? { per: food.per } : {}) }); setFood(undefined); }} />;
  return <Sheet title={MEALS.find(([id]) => id === at)![1]} onClose={onClose}><form className="stack" onSubmit={submit}>
    <div className="adding"><Dish at={at} names={here.map((m) => m.text).filter(Boolean)} /><div><ImageButton label="Foto do prato" max={1000} onPick={setPhoto} /><Button onClick={() => setScan(true)}><Icon name="codigo" />Código de barras</Button><small>{goth ? 'A foto é recortada e vai para um prato desenhado.' : 'A foto é recortada e vai para um pratinho desenhado.'}</small></div></div>
    <input aria-label="O que você comeu" placeholder="ou escreva: arroz, café, maçã" autoComplete="off" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
    {q && <div className="foods">
      {found.length > 0 && <ul>{found.map(choice)}</ul>}
      {more?.list && (more.list.length ? <><h3>Produtos</h3><ul>{more.list.map(choice)}</ul></> : <p className="fine">Nenhum produto com esse nome.</p>)}
      {more?.bad && <p className="fine">A busca de produtos não respondeu. Tente de novo daqui a pouco.</p>}
      {count && !found.length && /,|\se\s/.test(q) && <p className="fine">Para ver as calorias, escreva uma comida por vez.</p>}
      <div className="actions">{q.length > 2 && !more?.list && <Button disabled={more && !more.bad} onClick={look}>{more && !more.bad ? 'Procurando' : 'Procurar produtos'}</Button>}<Button kind="text" type="submit">{count ? 'anotar sem calorias' : 'anotar'}</Button></div>
    </div>}
    {!q && again.length > 0 && <div className="chips" role="group" aria-label="Comer de novo">{again.map((m) => <Button key={m.id} aria-label={`Anotar ${m.text}`} onClick={() => add(m.text, !count ? {} : { ...(m.kcal !== undefined ? { kcal: m.kcal } : {}), ...(m.amount ? { amount: m.amount } : {}), ...(m.per ? { per: m.per } : {}) })}><Doodle id={doodleOf(m.text)} />{m.text}</Button>)}</div>}
  </form></Sheet>;
}
function Portion({ f, onAdd, onClose }: { f: Food; onAdd: (amount: number) => void; onClose: () => void }) {
  const [text, setText] = useState(String(f.serving ?? 100)), n = amountOf(text);
  const sizes = [...(f.serving ? [[f.serving, `1 porção, ${f.serving} g`] as const, [f.serving / 2, 'Meia porção'] as const] : []), ...[30, 50, 100, 150, 200].filter((x) => x !== f.serving && x * 2 !== f.serving).map((x) => [x, `${x} g`] as const)];
  return <Sheet title={f.name} onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); if (n) onAdd(n); }}>
    <p className="portion" aria-live="polite"><b>{n ? kcalOf(f, n) : '–'} kcal</b><small>{f.kcal} kcal em 100 g</small></p>
    {f.per && n && <Nutri v={nutriOf(f.per, n)} />}
    <Field label="Quantidade" hint="O quanto você comeu, em gramas. Para bebidas, em mL. A conta muda junto.">{(id) => <input id={id} inputMode="decimal" autoComplete="off" value={text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} />}</Field>
    <Pick label="Quantidades comuns" value={n} options={sizes} onPick={(x) => x && setText(String(x).replace('.', ','))} />
    <Button kind="main" type="submit" disabled={!n}>Anotar</Button>
    <p className="fine">{f.from === 'taco' ? 'Valor médio da tabela TACO, da Unicamp.' : 'Valor do Open Food Facts, preenchido por voluntários. Se puder, confira no rótulo.'}</p>
  </form></Sheet>;
}
function Code({ onFood, onClose }: { onFood: (f: Food) => void; onClose: () => void }) {
  const count = useCount();
  const [code, setCode] = useState('');
  const [state, setState] = useState<'scan' | 'wait' | 'none' | 'bad'>('scan');
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const find = async (c: string) => {
    setCode(c); setState('wait');
    try { const [f] = await products(`codigo=${c}`); if (!live.current) return; if (f) onFood(f); else setState('none'); } catch { if (live.current) setState('bad'); }
  };
  return <Sheet title="Código de barras" onClose={onClose}><div className="stack">
    {state === 'scan' ? <Suspense fallback={<p className="fine">Abrindo o leitor</p>}><Scanner onCode={find} /></Suspense>
      : <div className="stack tight" role="status"><p>{state === 'wait' ? 'Procurando o produto' : state === 'none' ? (count ? 'Esse produto não está na base, ou está sem as calorias. Dá para anotar pelo nome e escrever as calorias do rótulo.' : 'Esse produto não está na base. Dá para anotar pelo nome.') : 'A busca não respondeu. Veja a internet e tente de novo.'}</p>{state !== 'wait' && <div className="actions"><Button onClick={() => setState('scan')}>Ler outro</Button>{state === 'bad' && <Button onClick={() => find(code)}>Tentar de novo</Button>}</div>}</div>}
    <form className="meal-line" onSubmit={(e) => { e.preventDefault(); if (goodCode(code)) void find(code); }}><input aria-label="Números do código" inputMode="numeric" placeholder="ou digite os números" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 14))} /><Button type="submit" disabled={!goodCode(code) || state === 'wait'}>Procurar</Button></form>
  </div></Sheet>;
}
function Edit({ m, nutri, today, onClose }: { m: Meal; nutri?: Per; today: string; onClose: () => void }) {
  const store = useStore();
  const put = (patch: Partial<Meal>, say?: string) => store.run((d) => { const r = get(d, 'meal', m.id); return r ? [{ ...r, ...patch }] : []; }, say);
  // Mudar a quantidade refaz a conta na mesma proporção.
  const resize = (t: string) => { const n = amountOf(t); if (n && m.amount) put({ amount: n, ...(m.kcal !== undefined ? { kcal: Math.round((m.kcal * n) / m.amount) } : {}) }); };
  const count = useCount(), goth = useGoth(), look = plateOf(m.at, goth, m);
  const [photo, setPhoto] = useState<string>();
  if (photo) return <MontarPrato photo={photo} at={m.at} was={m} onClose={() => setPhoto(undefined)} onDone={(p) => { put(p, 'Pratinho guardado'); setPhoto(undefined); }} />;
  return <Sheet title="O que eu comi" onClose={onClose}><div className="stack">
    {photoOk(m.image) && <><div className="plating"><Dish at={m.at} of={m} /></div><Choose goth={goth} plate={look.plate} scene={look.scene} setPlate={(plate) => put({ plate, scene: look.scene })} setScene={(scene) => put({ scene, plate: look.plate })} /></>}
    <Field label="O que foi">{(id) => <AutoText id={id} multiline required={!m.image} value={m.text} onSave={(text) => put({ text: text.trim().slice(0, 500) })} />}</Field>
    {count && <div className="two">{m.amount && <Field label="Quantidade em g">{(id) => <AutoText id={id} inputMode="decimal" required value={String(m.amount).replace('.', ',')} onSave={resize} />}</Field>}
      <Field label="Calorias" hint={m.amount ? undefined : 'Opcional'}>{(id) => <AutoText key={m.kcal} id={id} inputMode="decimal" value={m.kcal === undefined ? '' : String(m.kcal)} onSave={(t) => { const n = amountOf(t, 10_000); if (!t.trim()) put({ kcal: undefined }); else if (n || t.trim() === '0') put({ kcal: Math.round(n ?? 0) }); }} />}</Field></div>}
    {count && nutri && <Nutri v={nutri} />}
    <Field label="Refeição">{() => <Pick label="Refeição" value={m.at} options={MEALS} onPick={(at) => at && put({ at })} />}</Field>
    <Field label="Dia">{(id) => <DateInput id={id} max={today} value={m.date} onPick={(date) => date && date <= today && put({ date })} />}</Field>
    <div className="actions"><ImageButton label={m.image ? 'Trocar foto' : 'Pôr foto'} max={1000} onPick={setPhoto} />{photoOk(m.image) && !m.cut && <Button onClick={() => setPhoto(m.image)}>Recortar a comida</Button>}{m.image && m.text && <Button kind="text" onClick={() => put({ image: undefined, cut: undefined }, 'Foto retirada')}>Tirar foto</Button>}<Button kind="text" onClick={() => { onClose(); store.run((_, c) => remove(c, m), 'Apagado'); }}>Apagar</Button></div>
  </div></Sheet>;
}
