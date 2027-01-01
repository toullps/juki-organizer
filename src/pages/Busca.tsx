import { useDeferredValue, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { kpopEntries, search, usEntries, type Found } from '../core/search';
import { get } from '../core/model';
import { useDb, useNow, useSettings } from '../app/store';
import { useUs } from '../app/us';
import { useUi } from '../app/ui';
import type { IconName } from '../ui/kit';
import { Card, Empty, Icon } from '../ui/kit';
import { PageTitle } from './parts';

const ICON: Partial<Record<Found['kind'], IconName>> = { kpop: 'musica', piece: 'musica', meal: 'comida', flash: 'estudos', us: 'us', task: 'tarefas', event: 'agenda', note: 'nota', inbox: 'nota', project: 'projetos', goal: 'meta', habit: 'habitos', topic: 'estudos', media: 'biblioteca', wish: 'desejo', money: 'moeda' };
export function Busca() {
  const db = useDb();
  const ui = useUi();
  const go = useNavigate();
  const [params, set] = useSearchParams();
  const q = params.get('q') ?? '';
  const { today } = useNow();
  const { items, state } = useUs();
  const off = useSettings().hidden.includes('kpop');
  const more = useMemo(() => [...(state === 'on' ? usEntries(items) : []), ...(off ? [] : kpopEntries(db, today))], [items, state, off, db, today]);
  const list = search(db, useDeferredValue(q), 60, more);
  const open = (f: Found) => {
    if (f.to) return go(f.to);
    switch (f.kind) {
      case 'task': return ui.task(f.id);
      case 'event': return ui.event(f.id);
      case 'habit': return ui.habit(f.id);
      case 'media': return ui.media(f.id);
      case 'wish': return ui.wish(f.id);
      case 'money': return ui.money(f.id);
      case 'project': return go(`/projetos/${f.id}`);
      case 'goal': return go(`/metas/${f.id}`);
      case 'topic': return go(`/${get(db, 'topic', f.id)?.sphere === 'work' ? 'trabalho' : 'estudos'}/${f.id}`);
      default: return go(`/notas?q=${encodeURIComponent(f.title)}`);
    }
  };
  return (
    <>
      <PageTitle icon="busca" title="Buscar" />
      <input type="search" autoFocus aria-label="Buscar em tudo" placeholder="Uma palavra já basta" value={q} onChange={(e) => set(e.target.value ? { q: e.target.value } : {}, { replace: true })} />
      {q.trim() ? list.length ? <Card><ul className="rows">{list.map((f) => <li key={f.id} className={`row ${f.closed ? 'done' : ''}`}><Icon name={ICON[f.kind] ?? 'nota'} /><button type="button" className="row-main" onClick={() => open(f)}><b>{f.title}</b><small>{[f.type, f.detail].filter(Boolean).join(' · ')}</small></button></li>)}</ul></Card>
        : <Empty icon="busca">Nada com essas palavras.</Empty> : <Empty icon="busca">Procura em tarefas, agenda, anotações, projetos, metas, biblioteca, wishlist, dinheiro, K-pop e us.</Empty>}
    </>
  );
}
