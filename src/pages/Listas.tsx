import { useState } from 'react';
import * as A from '../core/actions';
import { fits, starter } from '../core/daily';
import { isLive, itemsOn, nextItem, nextStep } from '../core/items';
import { all, type Rule } from '../core/model';
import { describeRule } from '../core/recurrence';
import { useDb, useNow, useStore } from '../app/store';
import { useUi } from '../app/ui';
import { Button, Card } from '../ui/kit';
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
export function Casa() {
  const db = useDb();
  const store = useStore();
  const ui = useUi();
  const { today } = useNow();
  const mine = all(db, 'task').filter((t) => t.area === 'Casa' && isLive(t));
  const now = itemsOn(db, today).filter((i) => i.task.area === 'Casa');
  const later = mine.filter((t) => !now.some((i) => i.task.id === t.id)).map((t) => nextItem(db, t, today)).filter((i) => !!i).sort((a, b) => (a.day ?? '9').localeCompare(b.day ?? '9'));
  const [turn, setTurn] = useState<number>();
  const quick = turn === undefined ? [] : fits(db, 'Casa', today, 10, turn), begin = turn !== undefined && !quick.length ? starter(db, 'Casa', today) : undefined;
  const ideas = ROUTINES.filter((r) => !all(db, 'task').some((t) => isLive(t) && t.title === r.title));
  return (
    <>
      <PageTitle icon="casa" title="Casa"><Button kind="main" className="wide-only" onClick={() => ui.capture({ to: 'task', area: 'Casa' })}>+ Tarefa da casa</Button></PageTitle>
      <EmViagem />
      {mine.length > 0 && turn === undefined && <Button className="start" onClick={() => setTurn(0)}>Tenho 10 minutos</Button>}
      {turn !== undefined && <Card title="Cabe em 10 minutos" action={<Button kind="text" className="mini" onClick={() => setTurn(undefined)}>fechar</Button>}>
        {quick.length ? <TaskList items={quick} timed /> : begin ? <><TaskList items={[begin]} timed /><p className="fine">Inteira não cabe, mas dá para só começar: {nextStep(begin.task)}.</p></> : <p className="fine">Nada curto por agora. Aproveite para descansar.</p>}
        {quick.length > 0 && <Button kind="text" className="start" onClick={() => setTurn(turn + quick.length)}>outra escolha</Button>}</Card>}
      <div className="columns">
        <Card title="Hoje">{now.length ? <TaskList items={now} last timed /> : <p className="fine">A casa pode esperar hoje.</p>}</Card>
        {later.length > 0 && <Card title="Depois"><TaskList items={later.slice(0, 12)} showDay last timed /></Card>}
      </div>
      {ideas.length > 0 && <details open={!mine.length} className="card"><summary>Ideias de rotina</summary><p className="fine">Toque para adicionar. Dá para mudar tudo depois.</p>
        <ul className="rows">{ideas.map(({ rule, ...r }) => <li key={r.title} className="row"><div className="row-main"><b>{r.title}</b><small>{describeRule(rule)} · {r.minutes} min</small></div><Button onClick={() => store.run((_, c) => [A.newTask(c, r.title, { area: 'Casa', ...r, rule, date: today })], 'Rotina adicionada')}>+</Button></li>)}</ul></details>}
    </>
  );
}
