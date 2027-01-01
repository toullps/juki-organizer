import { useState, type FormEvent } from 'react';
import { remove } from '../core/actions';
import { addDays, relativeDay } from '../core/dates';
import { mealAt, MEALS, mealsOn, newMeal, usual } from '../core/meals';
import { get, type Meal, type MealTime } from '../core/model';
import { photoOk } from '../core/photo';
import { useDb, useNow, useStore } from '../app/store';
import { AutoText, Button, Card, DateInput, Field, Icon, Pick, Sheet } from '../ui/kit';
import { ImageButton } from '../ui/photos';

/** O que eu comi, um dia por vez. Dia em branco é só um dia em branco. */
export function Diary() {
  const db = useDb();
  const store = useStore();
  const { today, time } = useNow();
  const [back, setBack] = useState(0);
  const [picked, pick] = useState<MealTime>();
  const [text, setText] = useState('');
  const [open, setOpen] = useState<string>();
  const day = addDays(today, -back), at = picked ?? mealAt(time), list = mealsOn(db, day), again = usual(db, at, day);
  const add = (words: string, image?: string) => store.run((_, c) => newMeal(c, words, day, at, image), 'Anotado');
  const submit = (e: FormEvent) => { e.preventDefault(); if (!text.trim()) return; add(text); setText(''); };
  const meal = get(db, 'meal', open);
  return <Card title="O que eu comi" icon="comida" action={<div className="day-nav"><button type="button" className="icon-btn" aria-label="Dia anterior" onClick={() => setBack(back + 1)}><Icon name="antes" /></button><span aria-live="polite">{relativeDay(day, today)}</span><button type="button" className="icon-btn" aria-label="Dia seguinte" disabled={!back} onClick={() => setBack(back - 1)}><Icon name="depois" /></button></div>}>
    {MEALS.map(([id, name]) => { const mine = list.filter((m) => m.at === id); return mine.length > 0 && <div key={id} className="meal"><h3>{name}</h3><ul className="rows">{mine.map((m) => <li key={m.id} className="row"><button type="button" className="row-main" onClick={() => setOpen(m.id)}><b>{m.text || 'Foto'}</b></button>{photoOk(m.image) && <img className="meal-pic" src={m.image} alt="" />}</li>)}</ul></div>; })}
    <form className="stack meal-add" onSubmit={submit}>
      <Pick label="Qual refeição" value={at} options={MEALS} onPick={(m) => pick(m)} />
      <div className="meal-line"><input aria-label="O que você comeu" placeholder="arroz, feijão e salada" autoComplete="off" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} /><ImageButton label="Anotar com foto" icon="foto" max={800} onPick={(image) => { add(text, image); setText(''); }} /><Button kind="main" type="submit" disabled={!text.trim()}>Anotar</Button></div>
      {again.length > 0 && <div className="chips" role="group" aria-label="Comer de novo">{again.map((t) => <Button key={t} className="mini" aria-label={`Anotar ${t}`} onClick={() => add(t)}>+ {t}</Button>)}</div>}
    </form>
    {meal && <Edit key={meal.id} m={meal} today={today} onClose={() => setOpen(undefined)} />}
  </Card>;
}
function Edit({ m, today, onClose }: { m: Meal; today: string; onClose: () => void }) {
  const store = useStore();
  const put = (patch: Partial<Meal>, say?: string) => store.run((d) => { const r = get(d, 'meal', m.id); return r ? [{ ...r, ...patch }] : []; }, say);
  return <Sheet title="O que eu comi" onClose={onClose}><div className="stack">
    {photoOk(m.image) && <img className="note-pic" src={m.image} alt="" />}
    <Field label="O que foi">{(id) => <AutoText id={id} multiline required={!m.image} value={m.text} onSave={(text) => put({ text: text.trim().slice(0, 500) })} />}</Field>
    <Field label="Refeição">{() => <Pick label="Refeição" value={m.at} options={MEALS} onPick={(at) => at && put({ at })} />}</Field>
    <Field label="Dia">{(id) => <DateInput id={id} max={today} value={m.date} onPick={(date) => date && date <= today && put({ date })} />}</Field>
    <div className="actions"><ImageButton label={m.image ? 'Trocar foto' : 'Pôr foto'} max={800} onPick={(image) => put({ image }, 'Foto guardada')} />{m.image && m.text && <Button kind="text" onClick={() => put({ image: undefined }, 'Foto retirada')}>Tirar foto</Button>}<Button kind="text" onClick={() => { onClose(); store.run((_, c) => remove(c, m), 'Apagado'); }}>Apagar</Button></div>
  </div></Sheet>;
}
