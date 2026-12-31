import { useDeferredValue } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { search, type Found } from '../core/search';
import { get } from '../core/model';
import { useDb } from '../app/store';
import { useUi } from '../app/ui';
import type { IconName } from '../ui/kit';
import { Card, Empty, Icon } from '../ui/kit';
import { PageTitle } from './parts';

const ICON: Partial<Record<Found['kind'], IconName>> = { task: 'tarefas', event: 'agenda', note: 'nota', inbox: 'caixa', project: 'projetos', goal: 'meta', habit: 'habitos', topic: 'estudos', media: 'biblioteca', wish: 'desejo', money: 'moeda' };
export function Busca() {
  const db = useDb();
  const ui = useUi();
  const go = useNavigate();
  const [params, set] = useSearchParams();
  const q = params.get('q') ?? '';
  const list = search(db, useDeferredValue(q));
  const open = (f: Found) => {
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
      case 'note': return go(`/notas?q=${encodeURIComponent(f.title)}`);
      default: return go('/caixa');
    }
  };
  return (
    <>
      <PageTitle icon="busca" title="Buscar" />
      <input type="search" autoFocus aria-label="Buscar em tudo" placeholder="Uma palavra já basta" value={q} onChange={(e) => set(e.target.value ? { q: e.target.value } : {}, { replace: true })} />
      {q.trim() ? list.length ? <Card><ul className="rows">{list.map((f) => <li key={f.id} className={`row ${f.closed ? 'done' : ''}`}><Icon name={ICON[f.kind] ?? 'nota'} /><button type="button" className="row-main" onClick={() => open(f)}><b>{f.title}</b><small>{[f.type, f.detail].filter(Boolean).join(' · ')}</small></button></li>)}</ul></Card>
        : <Empty icon="busca">Nada com essas palavras.</Empty> : <Empty icon="busca">Procura em tarefas, agenda, anotações, projetos, metas, biblioteca, wishlist e dinheiro.</Empty>}
    </>
  );
}
