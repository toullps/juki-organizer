import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import * as A from '../core/actions';
import { fits, starter } from '../core/daily';
import { relativeDay } from '../core/dates';
import { houseOf, roomNow, turnIn, type Room, type RoomId } from '../core/house';
import { isLive, nextStep, tripOn } from '../core/items';
import { all, type Rule } from '../core/model';
import { describeRule } from '../core/recurrence';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Doll, useReact, useStill, useWho } from '../ui/doll';
import { Button, Card, useNarrow } from '../ui/kit';
import { EmViagem } from './Viagem';
import { PageTitle, TaskList } from './parts';

const week = (d: number): Rule => ({ freq: 'week', every: 1, weekdays: [d] });
/** Na ordem da semana: uma coisa principal por dia. As que não são da casa levam a própria área. */
const ROUTINES: { title: string; minutes: number; energy: 1 | 2 | 3; firstStep: string; rule: Rule; area?: string }[] = [
  { title: 'Lavar a louça', minutes: 15, energy: 1, firstStep: 'separar só os copos', rule: { freq: 'day', every: 1 } },
  { title: 'Tirar o lixo', minutes: 5, energy: 1, firstStep: 'pegar um saco novo', rule: { freq: 'week', every: 1, weekdays: [1, 4] } },
  { title: 'Guardar o que está fora do lugar', minutes: 10, energy: 1, firstStep: 'pôr uma música e começar pela mesa', rule: week(1) },
  { title: 'Cuidar do meu projeto pessoal', minutes: 30, energy: 2, firstStep: 'abrir de onde parei', rule: week(2), area: 'Pessoal' },
  { title: 'Varrer a casa', minutes: 15, energy: 2, firstStep: 'começar por um cômodo', rule: week(3) },
  { title: 'Ir ao mercado', minutes: 30, energy: 2, firstStep: 'abrir a geladeira e ver o que falta', rule: week(4) },
  { title: 'Olhar o dinheiro da semana', minutes: 5, energy: 1, firstStep: 'anotar o último gasto', rule: week(5), area: 'Finanças' },
  { title: 'Lavar roupa', minutes: 15, energy: 1, firstStep: 'juntar as peças claras', rule: week(6) },
  { title: 'Limpar o banheiro', minutes: 30, energy: 3, firstStep: 'passar um pano na pia', rule: week(6) },
  { title: 'Trocar a roupa de cama', minutes: 15, energy: 2, firstStep: 'tirar as fronhas', rule: { freq: 'week', every: 2, weekdays: [0] } },
  { title: 'Cozinhar 3 jantares para a semana', minutes: 60, energy: 2, firstStep: 'pôr o arroz no fogo', rule: week(0) },
];
const ART = import.meta.glob<string>('../assets/casa/*.png', { eager: true, import: 'default' });
const art = (name: string, look: string) => ART[`../assets/casa/${name}-${look}.png`];
/** Onde o bonequinho fica em cada cômodo, sem tampar o que importa. */
const SPOT: Record<RoomId, number> = { quarto: 0.62, banheiro: 0.44, lavanderia: 0.53, sala: 0.62, cozinha: 0.69, entrada: 0.74 };
const IN: Record<RoomId, string> = { quarto: 'No quarto', banheiro: 'No banheiro', lavanderia: 'Na lavanderia', sala: 'Na sala', cozinha: 'Na cozinha', entrada: 'Na entrada' };
/** Anda de lado até a coluna certa e, se for em outro andar, sobe ou desce. Lembra de onde parou. */
function Morador({ rooms, room, says, sweeping, look }: { rooms: Room[]; room: RoomId; says: string[]; sweeping: boolean; look: string }) {
  const store = useStore(), still = useStill(), who = useWho(), cols = useNarrow() ? 2 : 3, r = useReact(says);
  const key = `juki2027:casinha:${store.local.scope}`;
  const last = () => { try { const v = localStorage.getItem(key); return rooms.some((x) => x.id === v) ? (v as RoomId) : room; } catch { return room; } };
  const [at, setAt] = useState<{ x: RoomId; y: RoomId }>(() => { const v = still ? room : last(); return { x: v, y: v }; });
  const [going, setGoing] = useState(0);
  const shine = rooms.reduce((n, x) => n + x.done.length, 0), had = useRef(shine);
  const col = (id: RoomId) => rooms.findIndex((x) => x.id === id) % cols, row = (id: RoomId) => Math.floor(rooms.findIndex((x) => x.id === id) / cols), lines = Math.ceil(rooms.length / cols);
  useEffect(() => {
    if (shine > had.current) r.play('hop', rooms.find((x) => x.id === at.x)?.shining ? 'Brilhou!' : 'Mais uma!');
    had.current = shine;
  }, [shine]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    try { localStorage.setItem(key, room); } catch { /* sem espaço: começa no cômodo de agora */ }
    if (still || (at.x === room && at.y === room)) { setAt({ x: room, y: room }); return; }
    const secs = Math.max(0.5, Math.abs(col(room) + SPOT[room] - col(at.x) - SPOT[at.x]) * 1.1), up = row(room) !== row(at.y);
    const t = [window.setTimeout(() => { setGoing(secs); setAt((a) => ({ x: room, y: a.y })); }, 600)];
    t.push(window.setTimeout(() => { setGoing(up ? 0.4 : 0); setAt({ x: room, y: room }); }, 600 + secs * 1000));
    t.push(window.setTimeout(() => setGoing(0), 1000 + secs * 1000));
    return () => { t.forEach(window.clearTimeout); setGoing(0); };
  }, [room, still]); // eslint-disable-line react-hooks/exhaustive-deps
  const place = { left: `${((col(at.x) + SPOT[at.x]) / cols) * 100}%`, bottom: `${((lines - 1 - row(at.y)) / lines) * 100}%`, height: `${68.5 / lines}%`, transitionDuration: `${going}s` } as CSSProperties;
  return <button type="button" className={`morador ${col(at.x) === cols - 1 ? 'end' : ''} ${sweeping && !going ? 'sweeps' : ''}`} style={place} aria-label="Seu bonequinho em casa. Tocar para falar" onClick={r.poke}>
    {r.text && !going && <span className="doll-say" role="status">{r.text}</span>}
    <Doll who={who} act={going ? 'walk' : r.act} />
    {sweeping && !going && <img className="broom" src={art('vassoura', look)} alt="" />}
  </button>;
}
const SPARKS = [[12, 16], [84, 12], [68, 34], [26, 48]];
function Casinha({ rooms, room, onRoom, says, sweeping }: { rooms: Room[]; room: RoomId; onRoom: (id: RoomId) => void; says: string[]; sweeping: boolean }) {
  const { today } = useNow(), goth = useSettings().palette === 'gotico';
  const dark = document.documentElement.dataset.theme === 'dark', look = goth ? 'gotico' : dark ? 'noite' : 'dia';
  const note = (r: Room) => (r.today ? 'hoje' : r.shining || !r.open[0]?.day ? '' : relativeDay(r.open[0].day, today));
  return <div className="house"><i className="roof" aria-hidden="true" /><div className="rooms">
    {rooms.map((r) => <button type="button" key={r.id} className="room" aria-pressed={r.id === room} aria-label={`${r.name}${r.shining ? ', cuidado nesta semana' : ''}${note(r) ? `, ${note(r)}` : ''}`} onClick={() => onRoom(r.id)}>
      <img src={art(r.id, look)} alt="" draggable={false} />
      {r.shining && <span className="sparks" aria-hidden="true">{SPARKS.map(([x, y], i) => <i key={x} style={{ left: `${x}%`, top: `${y}%`, '--i': i } as CSSProperties} />)}</span>}
      <span className="room-tag">{r.shining && <i aria-hidden="true">✓</i>}<b>{r.name}</b>{note(r) && <small>{note(r)}</small>}</span>
    </button>)}
    <Morador rooms={rooms} room={room} says={says} sweeping={sweeping} look={look} />
  </div></div>;
}
/** Uma tarefa nova direto no cômodo aberto. */
function Nova({ room }: { room: Room }) {
  const store = useStore();
  const [text, set] = useState('');
  const add = (e: FormEvent) => { e.preventDefault(); const title = text.trim(); if (!title) return; store.run((_, c) => [A.newTask(c, title.slice(0, 300), { area: 'Casa', room: room.id })], 'Tarefa adicionada'); set(''); };
  const label = `Tarefa ${IN[room.id].toLowerCase()}`;
  return <form className="quick solo" onSubmit={add}><span aria-hidden="true">+</span><input aria-label={label} placeholder={label} enterKeyHint="done" value={text} onChange={(e) => set(e.target.value)} />{text.trim() && <Button type="submit">Pôr</Button>}</form>;
}
export function Casa() {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const go = useNavigate();
  const { today } = useNow();
  const { timer } = useSettings();
  const rooms = houseOf(db, today), call = roomNow(db, rooms, today), trip = tripOn(db, today);
  const mine = all(db, 'task').filter((t) => t.area === 'Casa' && isLive(t));
  const [picked, setPicked] = useState<RoomId>();
  const room = rooms.find((r) => r.id === (picked ?? call ?? 'sala'))!;
  const now = picked || call ? turnIn(db, room) : undefined, step = now && nextStep(now.task), min = Math.min(60, now?.task.minutes ?? 10);
  const [turn, setTurn] = useState<number>();
  const quick = turn === undefined ? [] : fits(db, 'Casa', today, 10, turn), begin = turn !== undefined && !quick.length ? starter(db, 'Casa', today) : undefined;
  const ideas = ROUTINES.filter((r) => !all(db, 'task').some((t) => isLive(t) && t.title === r.title));
  const done = rooms.flatMap((r) => r.done);
  // Quando o cômodo escolhido fica pronto, o bonequinho comemora e volta para onde a casa chama.
  const left = room.today, before = useRef({ id: room.id, left });
  useEffect(() => { const was = before.current; before.current = { id: room.id, left }; if (was.id !== room.id || !was.left || left) return; const t = window.setTimeout(() => setPicked(undefined), 2200); return () => window.clearTimeout(t); }, [room.id, left]);
  const says = [step ? `Que tal ${step}?` : now ? 'Vamos juntos?' : mine.length ? 'A casa pode esperar' : 'Oi! Essa é a sua casinha', 'Um pouquinho já conta', done.length ? 'Olha como ficou!' : 'Toque em um cômodo'];
  return (
    <div className="casa">
      <PageTitle icon="casa" title="Casa"><Button kind="main" className="wide-only" onClick={() => ui.capture({ to: 'task', area: 'Casa' })}>+ Tarefa da casa</Button></PageTitle>
      <EmViagem />
      <Casinha rooms={rooms} room={room.id} onRoom={setPicked} says={says} sweeping={!!timer && mine.some((t) => t.id === timer.of)} />
      {now ? <div className="nowdo m0"><div><small>{now.day === today ? 'só isso agora' : 'se quiser adiantar'}{step ? ` · ${now.task.title}` : ''}</small><b>{step ?? now.task.title}</b></div><Button kind="main" onClick={() => go(`/foco/${encodeURIComponent(now.key)}?min=${min}&de=casa`)}>Começar · {min} min</Button></div>
        : <p className="fine center">{!mine.length ? 'Escolha uma ideia de rotina aqui embaixo, ou ponha a sua em um cômodo.' : trip ? 'A casa espera você voltar.' : picked ? 'Nada por aqui agora.' : 'A casa pode esperar hoje.'}</p>}
      <div className="casa-two">
        <Card title={IN[room.id]}>{room.open.length > 0 && <TaskList key={room.id} items={room.open} showDay last timed />}<Nova key={`n${room.id}`} room={room} /></Card>
        {done.length > 0 && <Card title="Já brilhando"><TaskList items={done.slice(0, 6)} /></Card>}
      </div>
      {mine.length > 0 && turn === undefined && <Button className="start" onClick={() => setTurn(0)}>Tenho 10 minutos</Button>}
      {turn !== undefined && <Card title="Cabe em 10 minutos" action={<Button kind="text" className="mini" onClick={() => setTurn(undefined)}>fechar</Button>}>
        {quick.length ? <TaskList items={quick} timed /> : begin ? <><TaskList items={[begin]} timed /><p className="fine">Inteira não cabe, mas dá para só começar: {nextStep(begin.task)}.</p></> : <p className="fine">Nada curto por agora. Aproveite para descansar.</p>}
        {quick.length > 0 && <Button kind="text" className="start" onClick={() => setTurn(turn + quick.length)}>outra escolha</Button>}</Card>}
      {mine.length > 0 && <details className="card"><summary>Tudo da casa</summary>{rooms.filter((r) => r.open.length).map((r) => <section key={r.id} className="casa-all"><h3>{r.name}</h3><TaskList items={r.open} showDay last timed /></section>)}</details>}
      {ideas.length > 0 && <details open={!mine.length} className="card"><summary>Ideias de rotina</summary><p className="fine">Toque para adicionar. Dá para mudar tudo depois.</p>
        <ul className="rows">{ideas.map(({ rule, ...r }) => <li key={r.title} className="row"><div className="row-main"><b>{r.title}</b><small>{describeRule(rule)} · {r.minutes} min</small></div><Button onClick={() => store.run((_, c) => [A.newTask(c, r.title, { area: 'Casa', ...r, rule, date: today })], 'Rotina adicionada')}>+</Button></li>)}</ul></details>}
    </div>
  );
}
