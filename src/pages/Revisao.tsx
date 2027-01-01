import { useState, type FormEvent } from 'react';
import * as A from '../core/actions';
import { answered, cardsOf, dueCards } from '../core/cards';
import { get, type Flash } from '../core/model';
import { useDb, useNow, useStore } from '../app/store';
import { usePatch } from '../app/ui';
import { AutoText, Button, Card } from '../ui/kit';

/** Um cartão por vez, poucos por dia. Quando acabam, o cartão some até o próximo dia. */
export function Revisar() {
  const db = useDb();
  const store = useStore();
  const { today } = useNow();
  const [open, set] = useState<string>();
  const list = dueCards(db, today), f = list[0];
  if (!f) return null;
  const say = (knew: boolean) => { store.run((d) => { const r = get(d, 'flash', f.id); return r ? [answered(r, knew, today)] : []; }); set(undefined); };
  return <Card title="Revisar um pouco" icon="estudos" action={<small className="fine">{list.length === 1 ? 'só este' : `${list.length} cartões`}</small>}>
    <div className="flash" aria-live="polite"><small>{get(db, 'topic', f.topicId)?.name}</small><p>{f.front}</p>{open === f.id && <p className="flash-back">{f.back}</p>}</div>
    <div className="actions">{open === f.id ? <><Button kind="main" onClick={() => say(true)}>Lembrei</Button><Button onClick={() => say(false)}>Ainda não</Button></> : <Button onClick={() => set(f.id)}>Ver a resposta</Button>}</div>
  </Card>;
}
export function CartoesDe({ topicId }: { topicId: string }) {
  const db = useDb();
  const store = useStore();
  const patch = usePatch();
  const [front, setFront] = useState(''), [back, setBack] = useState('');
  const list = cardsOf(db, topicId);
  const add = (e: FormEvent) => { e.preventDefault(); if (!front.trim() || !back.trim()) return; store.run((_, c) => [{ ...c.base(), kind: 'flash', topicId, front: front.trim(), back: back.trim(), box: 0, due: c.today } as Flash], 'Cartão guardado'); setFront(''); setBack(''); };
  return <Card title="Cartões de revisão" icon="estudos">
    <form className="stack tight" onSubmit={add}><input aria-label="Pergunta" placeholder="Pergunta" maxLength={400} value={front} onChange={(e) => setFront(e.target.value)} /><input aria-label="Resposta" placeholder="Resposta" maxLength={800} value={back} onChange={(e) => setBack(e.target.value)} /><Button type="submit" className="start" disabled={!front.trim() || !back.trim()}>Pôr cartão</Button></form>
    <p className="fine">Aparecem em Estudos, poucos por dia. O que você lembra demora mais para voltar.</p>
    {list.length > 0 && <details><summary>Ver {list.length === 1 ? 'o cartão' : `os ${list.length} cartões`}</summary><ul className="rows">{list.map((f) => <li key={f.id} className="row"><div className="row-main"><AutoText className="bare" aria-label="Pergunta do cartão" required value={f.front} onSave={(v) => patch('flash', f.id, { front: v })} /><AutoText className="bare" aria-label="Resposta do cartão" required value={f.back} onSave={(v) => patch('flash', f.id, { back: v })} /></div><Button kind="text" className="mini" aria-label={`Apagar ${f.front}`} onClick={() => store.run((_, c) => A.remove(c, f), 'Cartão apagado')}>×</Button></li>)}</ul></details>}
  </Card>;
}
