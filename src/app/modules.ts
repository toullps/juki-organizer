import type { IconName } from '../ui/kit';
import type { Settings } from '../core/model';

export interface Module { id: string; path: string; name: string; icon: IconName; fixed?: boolean; /** Começa desligada; a pessoa liga em Mais ou Ajustes. */ optional?: boolean }
export const MODULES: Module[] = [
  { id: 'hoje', path: '/', name: 'Hoje', icon: 'sol', fixed: true },
  { id: 'notas', path: '/notas', name: 'Anotações', icon: 'nota' },
  { id: 'agenda', path: '/agenda', name: 'Agenda', icon: 'agenda' },
  { id: 'tarefas', path: '/tarefas', name: 'Tarefas', icon: 'tarefas' },
  { id: 'us', path: '/us', name: 'us', icon: 'us' },
  { id: 'casa', path: '/casa', name: 'Casa', icon: 'casa' },
  { id: 'habitos', path: '/habitos', name: 'Hábitos', icon: 'habitos' },
  { id: 'alimentacao', path: '/alimentacao', name: 'Alimentação', icon: 'comida' },
  { id: 'projetos', path: '/projetos', name: 'Projetos', icon: 'projetos' },
  { id: 'metas', path: '/metas', name: 'Metas', icon: 'meta' },
  { id: 'dinheiro', path: '/dinheiro', name: 'Dinheiro', icon: 'moeda' },
  { id: 'areas', path: '/areas', name: 'Áreas da vida', icon: 'areas', optional: true },
  { id: 'estudos', path: '/estudos', name: 'Estudos', icon: 'estudos', optional: true },
  { id: 'trabalho', path: '/trabalho', name: 'Trabalho', icon: 'trabalho', optional: true },
  { id: 'biblioteca', path: '/biblioteca', name: 'Biblioteca', icon: 'biblioteca' },
  { id: 'kpop', path: '/kpop', name: 'K-pop', icon: 'musica' },
  { id: 'wishlist', path: '/wishlist', name: 'Wishlist', icon: 'desejo' },
  { id: 'loja', path: '/loja', name: 'Loja', icon: 'loja' },
  { id: 'pontos', path: '/evolucao', name: 'Evolução', icon: 'pontos' },
];
/** O us é uma categoria: cada parte é uma página. */
export const US_PAGES: { path: string; name: string; icon: IconName }[] = [{ path: '/us', name: 'Feed', icon: 'us' }, { path: '/us/planos', name: 'Planos', icon: 'agenda' }, { path: '/us/musicas', name: 'Músicas', icon: 'musica' }, { path: '/us/projetos', name: 'Projetos', icon: 'projetos' }, { path: '/us/drs', name: 'Nossas drs', icon: 'pena' }, { path: '/us/listas', name: 'Listas', icon: 'lista' }, { path: '/us/desejos', name: 'Desejos', icon: 'presente' }];
/** Os grupos do menu. A ordem escolhida pela pessoa vale dentro de cada um. */
export const GROUPS: [string, string[]][] = [['', ['hoje', 'notas', 'agenda', 'tarefas']], ['us', ['us']], ['Minha vida', ['casa', 'habitos', 'alimentacao', 'projetos', 'metas', 'dinheiro', 'areas', 'estudos', 'trabalho']], ['Para mim', ['kpop', 'biblioteca', 'wishlist', 'loja', 'pontos']]];
/** A loja só existe com XP e pontos ligados; o us, só para contas ligadas a outra. */
export const canUse = (m: Module, s: Settings) => (m.id !== 'loja' || s.game) && (m.id !== 'us' || !!s.us?.on);
export const isOn = (m: Module, s: Settings) => !!m.fixed || (m.optional ? s.extra.includes(m.id) : !s.hidden.includes(m.id));
/** Liga ou desliga uma página do menu. Nada dentro dela é apagado. */
export function toggleModule(m: Module, s: Settings): Partial<Settings> {
  const flip = (list: string[]) => (list.includes(m.id) ? list.filter((x) => x !== m.id) : [...list, m.id]);
  return m.optional ? { extra: flip(s.extra) } : { hidden: flip(s.hidden) };
}
const groupOf = (m: Module) => GROUPS.findIndex(([, ids]) => ids.includes(m.id));
/** Todas as páginas, também as desligadas, na ordem do menu. */
function ordered(s: Settings): Module[] {
  const rank = (m: Module) => { const n = s.order.indexOf(m.id); return n < 0 ? 100 + MODULES.indexOf(m) : n; };
  return [...MODULES].sort((a, b) => Number(!!b.fixed) - Number(!!a.fixed) || groupOf(a) - groupOf(b) || rank(a) - rank(b));
}
export const modulesOf = (s: Settings): Module[] => ordered(s).filter((m) => isOn(m, s) && canUse(m, s));
/** Para Ajustes: cada grupo com as páginas do menu primeiro e as desligadas no fim. */
export const menuOf = (s: Settings): { name: string; on: Module[]; off: Module[] }[] => GROUPS.map(([name, ids]) => {
  const list = ordered(s).filter((m) => !m.fixed && ids.includes(m.id)), on = list.filter((m) => isOn(m, s) && canUse(m, s));
  return { name, on, off: list.filter((m) => !on.includes(m)) };
});
/** Sobe uma página acima da anterior que aparece no menu. */
export function raise(m: Module, s: Settings): Partial<Settings> {
  const on = menuOf(s).find((g) => g.on.includes(m))?.on ?? [], above = on[on.indexOf(m) - 1];
  if (!above) return {};
  const ids = ordered(s).filter((x) => !x.fixed && x.id !== m.id).map((x) => x.id);
  ids.splice(ids.indexOf(above.id), 0, m.id);
  return { order: ids };
}
