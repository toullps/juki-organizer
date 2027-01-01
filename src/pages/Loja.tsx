import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import * as A from '../core/actions';
import { shortDay } from '../core/dates';
import { affordable, surprise } from '../core/extras';
import { balance } from '../core/ledger';
import { all, type Treat, type Wish } from '../core/model';
import { newTreat, redeem, shopWishes, treats } from '../core/shop';
import { useDb, useNow, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card, Icon, Sheet } from '../ui/kit';
import { Bar } from './moneyparts';
import { PageTitle } from './parts';
import { Suggest, WishPic } from './Wishlist';

export function Loja() {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const { points } = balance(db);
  const [ask, setAsk] = useState<Wish | Treat>();
  const [drawn, setDrawn] = useState(false);
  const [making, setMaking] = useState(false);
  const goods = [...treats(db), ...shopWishes(db)].sort((a, b) => a.points! - b.points!);
  const can = affordable(db);
  const history = all(db, 'redeem').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const buy = () => { const it = ask!; const done = store.run((d, c) => redeem(d, c, it), `Resgatado: ${it.title}`); if (!done.length) store.say('Os pontos mudaram e não dão mais para esse resgate.'); setAsk(undefined); };
  return (
    <>
      <PageTitle icon="loja" title="Loja de recompensas"><Button kind="main" onClick={() => setMaking(true)}>+ Recompensa</Button></PageTitle>
      <section className="card purse"><Icon name="pontos" scale={3} /><div><p className="number">{points} pontos</p><p className="fine">{points < 0 ? 'Ficou negativo porque algo foi desfeito depois de um resgate. O que você resgatou continua seu.' : 'Resgatar gasta pontos, nunca XP.'}</p></div>{can.length > 1 && <Button className="end" onClick={() => { setDrawn(true); setAsk(surprise(db)); }}>Surpresa</Button>}</section>
      {goods.length ? <div className="wishes">{goods.map((g) => { const can = points >= g.points!; return (
        <section key={g.id} className={`card good ${can ? 'can' : ''}`} aria-label={g.title}>
          {g.kind === 'wish' ? <WishPic wish={g} /> : <span className="wish-pic" aria-hidden="true"><Icon name="presente" scale={3} /></span>}
          <h2>{g.title}</h2><p className="cost"><Icon name="pontos" scale={1.4} />{g.points}</p>
          <Bar value={Math.max(0, points)} total={g.points!} label={`${Math.max(0, Math.min(points, g.points!))} de ${g.points} pontos`} />
          {can ? <Button kind="main" onClick={() => { setDrawn(false); setAsk(g); }}>Resgatar</Button> : <p className="fine">faltam {g.points! - points}</p>}
          <Button kind="text" className="mini" aria-label={`${g.kind === 'wish' ? 'Ver' : 'Apagar'} ${g.title}`} onClick={() => g.kind === 'wish' ? ui.wish(g.id) : store.run((_, c) => A.remove(c, g), 'Recompensa apagada')}>{g.kind === 'wish' ? 'ver' : 'apagar'}</Button>
        </section>); })}</div> : <div className="empty"><Icon name="loja" scale={4} /><p>A loja está vazia. Crie uma recompensa ou dê um custo em pontos a algo da wishlist. <Link className="btn text" to="/wishlist">abrir</Link></p></div>}
      {history.length > 0 && <Card title="Resgatadas" icon="presente"><ul className="rows">{history.map((r) => <li key={r.id} className={`row ${r.used ? 'done' : ''}`}><div className="row-main"><b>{r.title}</b><small>{shortDay(r.date)} · {r.points} pontos</small></div><Button kind="text" className="mini" onClick={() => store.run(() => [{ ...r, used: !r.used }])}>{r.used ? 'aproveitada' : 'já aproveitei'}</Button></li>)}</ul></Card>}
      <p className="fine center">Descanso, comida, lazer e cuidados são seus sempre. Não precisam de pontos.</p>
      {making && <NewTreat onClose={() => setMaking(false)} />}
      {ask && <Sheet title={drawn ? 'Saiu esta' : 'Resgatar'} onClose={() => setAsk(undefined)}><div className="stack"><p><b>{ask.title}</b> custa {ask.points} pontos. Você fica com {points - ask.points!}.</p><p className="fine">Isso não faz nenhuma compra e não mexe no seu dinheiro.</p><div className="actions"><Button kind="main" onClick={buy}>Resgatar</Button>{drawn && can.length > 1 && <Button onClick={() => setAsk(surprise(db, ask.id))}>Sortear outra</Button>}<Button kind="text" onClick={() => setAsk(undefined)}>Agora não</Button></div></div></Sheet>}
    </>
  );
}
function NewTreat({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const { today } = useNow();
  const [title, setTitle] = useState('');
  const [cost, setCost] = useState('');
  const n = Math.round(Number(cost));
  const save = (e: FormEvent) => { e.preventDefault(); if (!title.trim() || !(n > 0)) return; store.run((_, c) => [newTreat(c, title, n)], 'Recompensa criada'); onClose(); };
  return (
    <Sheet title="Nova recompensa" onClose={onClose}><form className="stack" onSubmit={save}>
      <input autoFocus aria-label="Nome da recompensa" placeholder="Uma tarde especial de jogo" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input aria-label="Custo em pontos" placeholder="Custo em pontos" type="number" min={1} max={100000} value={cost} onChange={(e) => setCost(e.target.value)} />
      <Suggest today={today} onPick={(v) => setCost(String(v))} />
      <p className="fine">Os custos sugeridos seguem o quanto você costuma ganhar. Ela pode ser resgatada várias vezes.</p>
      <Button kind="main" type="submit" disabled={!title.trim() || !(n > 0)}>Criar</Button>
    </form></Sheet>
  );
}
