import { Link } from 'react-router-dom';
import * as A from '../core/actions';
import { relativeDay } from '../core/dates';
import { habitCounts, habitsOn, itemsOn, logOf } from '../core/items';
import { kpopItems, upcoming } from '../core/kpop';
import { active } from '../core/library';
import { brl, overview } from '../core/money';
import { all, settingsOf, type Db } from '../core/model';
import { liters, waterOn } from '../core/water';
import { saveSettings } from '../core/actions';
import type { Day } from '../core/dates';
import { canUse, GROUPS, isOn, MODULES, modulesOf, toggleModule, US_PAGES } from '../app/modules';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { Button, Card, Icon, type IconName } from '../ui/kit';
import { UsDot } from './Us';
import { ThemeButton } from './Hoje';

const many = (n: number, one: string, more: string, none: string) => (!n ? none : n === 1 ? `1 ${one}` : `${n} ${more}`);
/** Uma linha sobre cada página, para saber como está sem abrir. Nada aqui cobra o que atrasou. */
function glance(db: Db, today: Day, id: string): string | undefined {
  const left = itemsOn(db, today).filter((i) => !i.done);
  switch (id) {
    case 'tarefas': return many(left.length, 'para hoje', 'para hoje', 'nada para hoje');
    case 'casa': return many(left.filter((i) => i.task.area === 'Casa').length, 'para hoje', 'para hoje', 'nada para hoje');
    case 'notas': return many(A.notesOf(db).filter(A.isOpenNote).length, 'guardada', 'guardadas', 'nenhuma ainda');
    case 'habitos': { const care = habitsOn(db, today); return care.length ? `${care.filter((h) => habitCounts(logOf(db, h.id, today))).length} de ${care.length} hoje` : 'nenhum para hoje'; }
    case 'alimentacao': return `${liters(waterOn(db, today))} de água hoje`;
    case 'projetos': return many(all(db, 'project').filter((p) => p.status === 'open').length, 'em andamento', 'em andamento', 'nenhum aberto');
    case 'metas': return many(all(db, 'goal').filter((g) => g.status === 'open').length, 'em andamento', 'em andamento', 'nenhuma aberta');
    case 'dinheiro': return all(db, 'money').length ? `sobra ${brl(overview(db, today).after)}` : undefined;
    case 'biblioteca': return many(all(db, 'media').filter(active).length, 'em andamento', 'em andamento', 'nada começado');
    case 'wishlist': return many(all(db, 'wish').filter((w) => w.status === 'want').length, 'desejo', 'desejos', 'nenhum desejo');
    case 'kpop': { const next = upcoming(kpopItems(db), today)[0]; return next && (next.day <= today ? 'acontecendo agora' : `próximo ${relativeDay(next.day, today)}`); }
    default: return undefined;
  }
}
interface Place { path: string; name: string; icon: IconName; note?: string; dot?: 'feed' | 'planos' }
export function Tudo() {
  const db = useDb();
  const s = useSettings();
  const store = useStore();
  const { today } = useNow();
  const on = modulesOf(s), off = MODULES.filter((m) => !isOn(m, s) && canUse(m, s));
  const group = (name: string): Place[] => on.filter((m) => !m.fixed && m.id !== 'us' && m.id !== 'agenda' && GROUPS.some(([g, ids]) => (g || 'Minha vida') === name && ids.includes(m.id))).map((m) => ({ ...m, note: glance(db, today, m.id) }));
  const topics = (s.topics ?? []).map((t): Place => ({ path: `/interesse/${encodeURIComponent(t)}`, name: t, icon: 'favorito' }));
  const us: Place[] = on.some((m) => m.id === 'us') ? US_PAGES.map((p) => ({ ...p, dot: p.path === '/us' ? 'feed' : p.path === '/us/planos' ? 'planos' : undefined })) : [];
  const sections: [string, Place[]][] = [['Minha vida', group('Minha vida')], ['Para mim', [...group('Para mim'), ...topics]], ['us', us]];
  return (
    <>
      <header className="all-head"><h1>{s.title || 'pearl'}</h1><ThemeButton /><Link to="/lembretes" className="icon-btn" aria-label="Lembretes"><Icon name="aviso" /></Link><Link to="/ajustes" className="icon-btn" aria-label="Ajustes"><Icon name="ajustes" /></Link></header>
      <Link to="/busca" className="all-search"><Icon name="busca" />Buscar em tudo</Link>
      {sections.map(([name, list]) => list.length > 0 && <section key={name}><h2 className="part">{name}</h2><div className="all">{list.map((p) => <Link key={p.path} to={p.path} className="tile"><Icon name={p.icon} scale={2.4} /><span><b>{p.name}{p.dot && <UsDot at={p.dot} />}</b>{p.note && <small>{p.note}</small>}</span></Link>)}</div></section>)}
      {off.length > 0 && <Card title="Páginas desligadas" className="tile"><p className="fine">Ligue só o que for usar. Dá para desligar depois em Ajustes.</p><ul className="rows">{off.map((m) => <li key={m.id} className="row"><Icon name={m.icon} /><b className="grow">{m.name}</b><Button aria-label={`Ligar ${m.name}`} onClick={() => store.run((d, c) => saveSettings(d, c, toggleModule(m, settingsOf(d))), `${m.name} está no menu`)}>Ligar</Button></li>)}</ul></Card>}
    </>
  );
}
