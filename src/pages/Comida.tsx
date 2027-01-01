import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { remove } from '../core/actions';
import { addDays, relativeDay } from '../core/dates';
import { amountOf, findFood, goodCode, kcalOf, NUTRI, nutriOf, nutriText, type Food, type Per, type TacoRow } from '../core/food';
import { mealAt, mealNutri, MEALS, mealsOn, newMeal, sumKcal, sumNutri, usual } from '../core/meals';
import { get, type Meal, type MealTime } from '../core/model';
import { photoOk } from '../core/photo';
import { useDb, useNow, useStore } from '../app/store';
import { AutoText, Button, Card, DateInput, Field, Icon, Pick, Sheet } from '../ui/kit';
import { ImageButton } from '../ui/photos';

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
/** O que eu comi, um dia por vez. Dia em branco é só um dia em branco. */
export function Diary() {
  const db = useDb();
  const store = useStore();
  const { today, time } = useNow();
  const [back, setBack] = useState(0);
  const [picked, pick] = useState<MealTime>();
  const [text, setText] = useState('');
  const [open, setOpen] = useState<string>();
  const [table, setTable] = useState<Table>([]);
  const [food, setFood] = useState<Food>();
  const [scan, setScan] = useState(false);
  const [web, setWeb] = useState<{ q: string; list?: Food[]; bad?: boolean }>();
  const asked = useRef('');
  const day = addDays(today, -back), at = picked ?? mealAt(time), list = mealsOn(db, day), again = usual(db, at, day), q = text.trim(), sum = sumKcal(list), rest = sumNutri(list, table);
  useEffect(() => { void import('../data/taco.json').then((m) => setTable(m.default as unknown as Table)); }, []);
  const found = q ? findFood(table, q) : [], more = web?.q === q ? web : undefined;
  const add = (words: string, rest: Parameters<typeof newMeal>[4] = {}) => { store.run((_, c) => newMeal(c, words, day, at, rest), 'Anotado'); setText(''); };
  const submit = (e: FormEvent) => { e.preventDefault(); if (q) add(q); };
  const look = async () => {
    asked.current = q; setWeb({ q });
    try { const got = await products(`q=${encodeURIComponent(q)}`); if (asked.current === q) setWeb({ q, list: got }); } catch { if (asked.current === q) setWeb({ q, bad: true }); }
  };
  const meal = get(db, 'meal', open);
  const choice = (f: Food) => <li key={`${f.from}${f.name}`}><button type="button" onClick={() => setFood(f)}><b>{f.name}</b><small>{f.kcal} kcal em 100 g</small></button></li>;
  return <Card title="O que eu comi" icon="comida" action={<div className="day-nav"><button type="button" className="icon-btn" aria-label="Dia anterior" onClick={() => setBack(back + 1)}><Icon name="antes" /></button><span aria-live="polite">{relativeDay(day, today)}</span><button type="button" className="icon-btn" aria-label="Dia seguinte" disabled={!back} onClick={() => setBack(back - 1)}><Icon name="depois" /></button></div>}>
    {sum.known > 0 && <p className="day-kcal"><b>{sum.kcal} kcal</b>{sum.missing > 0 && <small>{sum.missing === 1 ? 'falta o valor de 1 item' : `falta o valor de ${sum.missing} itens`}</small>}</p>}
    {rest.total.some((x) => x !== null) && <><Nutri v={rest.total} />{rest.partial && <p className="fine nutri-note">Algum item está sem todos os valores. A soma conta só o que existe.</p>}</>}
    {MEALS.map(([id, name]) => { const mine = list.filter((m) => m.at === id), part = sumKcal(mine); return mine.length > 0 && <div key={id} className="meal"><h3>{name}{part.known > 1 && <small>{part.kcal} kcal</small>}</h3><ul className="rows">{mine.map((m) => <li key={m.id} className="row"><button type="button" className="row-main" onClick={() => setOpen(m.id)}><b>{m.text || 'Foto'}</b>{m.amount && <small>{m.amount.toLocaleString('pt-BR')} g</small>}</button>{photoOk(m.image) && <img className="meal-pic" src={m.image} alt="" />}{m.kcal !== undefined && <small>{m.kcal} kcal</small>}</li>)}</ul></div>; })}
    <form className="stack meal-add" onSubmit={submit}>
      <Pick label="Qual refeição" value={at} options={MEALS} onPick={(m) => pick(m)} />
      <div className="meal-line"><input aria-label="O que você comeu" placeholder="arroz" autoComplete="off" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} /><button type="button" className="icon-btn" aria-label="Ler código de barras" title="Ler código de barras" onClick={() => setScan(true)}><Icon name="codigo" /></button><ImageButton label="Anotar com foto" icon="foto" max={800} onPick={(image) => add(text, { image })} /></div>
      {q && <div className="foods">
        {found.length > 0 && <ul>{found.map(choice)}</ul>}
        {more?.list && (more.list.length ? <><h3>Produtos</h3><ul>{more.list.map(choice)}</ul></> : <p className="fine">Nenhum produto com esse nome.</p>)}
        {more?.bad && <p className="fine">A busca de produtos não respondeu. Tente de novo daqui a pouco.</p>}
        {!found.length && /,|\se\s/.test(q) && <p className="fine">Para ver as calorias, escreva uma comida por vez.</p>}
        <div className="actions">{q.length > 2 && !more?.list && <Button disabled={more && !more.bad} onClick={look}>{more && !more.bad ? 'Procurando' : 'Procurar produtos'}</Button>}<Button kind="text" type="submit">anotar sem calorias</Button></div>
      </div>}
      {!q && again.length > 0 && <div className="chips" role="group" aria-label="Comer de novo">{again.map((m) => <Button key={m.id} className="mini" aria-label={`Anotar ${m.text}`} onClick={() => add(m.text, { ...(m.kcal !== undefined ? { kcal: m.kcal } : {}), ...(m.amount ? { amount: m.amount } : {}), ...(m.per ? { per: m.per } : {}) })}>+ {m.text}</Button>)}</div>}
    </form>
    {scan && <Code onClose={() => setScan(false)} onFood={(f) => { setScan(false); setFood(f); }} />}
    {food && <Portion f={food} onClose={() => setFood(undefined)} onAdd={(amount) => { add(food.name, { amount, kcal: kcalOf(food, amount), ...(food.per ? { per: food.per } : {}) }); setFood(undefined); }} />}
    {meal && <Edit key={meal.id} m={meal} nutri={mealNutri(meal, table)} today={today} onClose={() => setOpen(undefined)} />}
  </Card>;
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
      : <div className="stack tight" role="status"><p>{state === 'wait' ? 'Procurando o produto' : state === 'none' ? 'Esse produto não está na base, ou está sem as calorias. Dá para anotar pelo nome e escrever as calorias do rótulo.' : 'A busca não respondeu. Veja a internet e tente de novo.'}</p>{state !== 'wait' && <div className="actions"><Button onClick={() => setState('scan')}>Ler outro</Button>{state === 'bad' && <Button onClick={() => find(code)}>Tentar de novo</Button>}</div>}</div>}
    <form className="meal-line" onSubmit={(e) => { e.preventDefault(); if (goodCode(code)) void find(code); }}><input aria-label="Números do código" inputMode="numeric" placeholder="ou digite os números" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 14))} /><Button type="submit" disabled={!goodCode(code) || state === 'wait'}>Procurar</Button></form>
  </div></Sheet>;
}
function Edit({ m, nutri, today, onClose }: { m: Meal; nutri?: Per; today: string; onClose: () => void }) {
  const store = useStore();
  const put = (patch: Partial<Meal>, say?: string) => store.run((d) => { const r = get(d, 'meal', m.id); return r ? [{ ...r, ...patch }] : []; }, say);
  // Mudar a quantidade refaz a conta na mesma proporção.
  const resize = (t: string) => { const n = amountOf(t); if (n && m.amount) put({ amount: n, ...(m.kcal !== undefined ? { kcal: Math.round((m.kcal * n) / m.amount) } : {}) }); };
  return <Sheet title="O que eu comi" onClose={onClose}><div className="stack">
    {photoOk(m.image) && <img className="note-pic" src={m.image} alt="" />}
    <Field label="O que foi">{(id) => <AutoText id={id} multiline required={!m.image} value={m.text} onSave={(text) => put({ text: text.trim().slice(0, 500) })} />}</Field>
    <div className="two">{m.amount && <Field label="Quantidade em g">{(id) => <AutoText id={id} inputMode="decimal" required value={String(m.amount).replace('.', ',')} onSave={resize} />}</Field>}
      <Field label="Calorias" hint={m.amount ? undefined : 'Opcional'}>{(id) => <AutoText key={m.kcal} id={id} inputMode="decimal" value={m.kcal === undefined ? '' : String(m.kcal)} onSave={(t) => { const n = amountOf(t, 10_000); if (!t.trim()) put({ kcal: undefined }); else if (n || t.trim() === '0') put({ kcal: Math.round(n ?? 0) }); }} />}</Field></div>
    {nutri && <Nutri v={nutri} />}
    <Field label="Refeição">{() => <Pick label="Refeição" value={m.at} options={MEALS} onPick={(at) => at && put({ at })} />}</Field>
    <Field label="Dia">{(id) => <DateInput id={id} max={today} value={m.date} onPick={(date) => date && date <= today && put({ date })} />}</Field>
    <div className="actions"><ImageButton label={m.image ? 'Trocar foto' : 'Pôr foto'} max={800} onPick={(image) => put({ image }, 'Foto guardada')} />{m.image && m.text && <Button kind="text" onClick={() => put({ image: undefined }, 'Foto retirada')}>Tirar foto</Button>}<Button kind="text" onClick={() => { onClose(); store.run((_, c) => remove(c, m), 'Apagado'); }}>Apagar</Button></div>
  </div></Sheet>;
}
