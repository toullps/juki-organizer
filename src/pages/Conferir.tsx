import { useState } from 'react';
import { acceptBank, alreadyIn, cardOf, dropBank, kindFor, pendingBank } from '../core/bank';
import { niceTime, relativeDay } from '../core/dates';
import { all, type Bank } from '../core/model';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { Button, Card, DateInput, Field, Pick, Sheet } from '../ui/kit';
import { Cash, MoneyInput } from './moneyparts';

/** Gastos e entradas que chegaram pelo aviso do banco. Só contam depois do ok. */
export function Conferir() {
  const db = useDb();
  const store = useStore();
  const { today } = useNow();
  const [edit, setEdit] = useState<string>();
  const list = pendingBank(db), clear = list.filter((b) => b.title && b.cents), open = list.find((b) => b.id === edit);
  if (!list.length) return null;
  const ok = (bs: Bank[], text: string) => store.run((d, c) => {
    const seen = new Map(d);
    return bs.flatMap((b) => { const recs = acceptBank(seen, c, b); recs.forEach((r) => seen.set(r.id, r)); return recs; });
  }, text);
  return (
    <Card title="Para conferir" icon="aviso" action={clear.length > 1 && <Button kind="text" onClick={() => ok(clear, `${clear.length} conferidos`)}>todos estão certos</Button>}>
      <ul className="rows check-rows">{list.map((b) => { const card = cardOf(db, b), kind = kindFor(db, b); return (
        <li key={b.id} className="row"><button type="button" className="row-main" onClick={() => setEdit(b.id)}><b>{b.title || 'Não entendi este aviso'}</b><small>{b.title ? [`${relativeDay(b.date, today)}${b.time ? `, ${niceTime(b.time)}` : ''}`, b.flow === 'in' ? 'entrou' : card?.name ?? 'na conta', b.times && `em ${b.times} vezes`, kind].filter(Boolean).join(' · ') : b.text}</small></button>
          {!!b.cents && <Cash cents={b.cents} />}{b.title ? <Button className="mini" aria-label={`${b.title} está certo`} onClick={() => ok([b], 'Conferido')}>ok</Button> : <Button className="mini" aria-label="Completar este aviso" onClick={() => setEdit(b.id)}>completar</Button>}</li>); })}</ul>
      {open && <Correct key={open.id} b={open} onClose={() => setEdit(undefined)} />}
    </Card>
  );
}
function Correct({ b, onClose }: { b: Bank; onClose: () => void }) {
  const db = useDb();
  const store = useStore();
  const { spend } = useSettings();
  const [title, setTitle] = useState(b.title);
  const [cents, setCents] = useState(b.cents);
  const [flow, setFlow] = useState(b.flow);
  const [date, setDate] = useState(b.date);
  const [cardId, setCard] = useState(cardOf(db, b)?.id ?? '');
  const [category, setCategory] = useState(kindFor(db, b));
  const cards = all(db, 'card'), cats = [...new Set([...spend, ...(category ? [category] : [])])];
  const save = () => { if (!cents) return store.say('Escreva o valor, como 45,90.'); store.run((d, c) => acceptBank(d, c, b, { title, cents, flow, date, cardId, category }), 'Conferido'); onClose(); };
  return (
    <Sheet title="Conferir" onClose={onClose}><div className="stack">
      <p className="note">{b.text}</p>
      <Field label="Nome">{(x) => <input id={x} value={title} placeholder="Onde foi" onChange={(e) => setTitle(e.target.value)} />}</Field>
      <div className="two"><Field label="Valor">{(x) => <MoneyInput id={x} value={cents} onSave={setCents} />}</Field><Field label="Dia">{(x) => <DateInput id={x} value={date} onPick={(d) => d && setDate(d)} />}</Field></div>
      <Pick label="Tipo" value={flow} options={[['out', 'Gastei'], ['in', 'Recebi']]} onPick={(f) => f && setFlow(f)} />
      {flow === 'out' && <Field label="Categoria">{() => <Pick label="Categoria" clearable value={category} options={cats.map((x) => [x, x] as const)} onPick={setCategory} />}</Field>}
      {cards.length > 0 && <Field label="De onde saiu">{() => <Pick label="De onde saiu" value={cardId} options={[['', 'Conta'], ...cards.map((k) => [k.id, k.name] as [string, string])]} onPick={(v) => setCard(v ?? '')} />}</Field>}
      {alreadyIn(db, { ...b, cents, flow, date }, cardId) && <p className="fine">Essa compra já veio com a fatura. O ok só tira o aviso daqui, sem repetir o gasto.</p>}
      <div className="actions"><Button kind="main" onClick={save}>Está certo</Button><Button kind="text" onClick={() => { store.run((_, c) => dropBank(c, b), 'Tirado da lista'); onClose(); }}>Não é gasto</Button></div>
    </div></Sheet>
  );
}
