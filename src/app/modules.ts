import type { IconName } from '../ui/kit';
import type { Settings } from '../core/model';

export interface Module { id: string; path: string; name: string; icon: IconName; fixed?: boolean; /** Começa desligada; a pessoa liga em Mais ou Ajustes. */ optional?: boolean }
export const MODULES: Module[] = [
  { id: 'hoje', path: '/', name: 'Hoje', icon: 'sol', fixed: true },
  { id: 'caixa', path: '/caixa', name: 'Caixa de entrada', icon: 'caixa' },
  { id: 'agenda', path: '/agenda', name: 'Agenda', icon: 'agenda' },
  { id: 'tarefas', path: '/tarefas', name: 'Tarefas', icon: 'tarefas' },
  { id: 'casa', path: '/casa', name: 'Casa', icon: 'casa' },
  { id: 'habitos', path: '/habitos', name: 'Hábitos', icon: 'habitos' },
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
  { id: 'notas', path: '/notas', name: 'Anotações', icon: 'nota' },
  { id: 'pontos', path: '/evolucao', name: 'Evolução', icon: 'pontos' },
];
export const isOn = (m: Module, s: Settings) => !!m.fixed || (m.optional ? s.extra.includes(m.id) : !s.hidden.includes(m.id));
/** Liga ou desliga uma página do menu. Nada dentro dela é apagado. */
export function toggleModule(m: Module, s: Settings): Partial<Settings> {
  const flip = (list: string[]) => (list.includes(m.id) ? list.filter((x) => x !== m.id) : [...list, m.id]);
  return m.optional ? { extra: flip(s.extra) } : { hidden: flip(s.hidden) };
}
export function modulesOf(s: Settings): Module[] {
  const rank = (m: Module) => { const n = s.order.indexOf(m.id); return n < 0 ? 100 + MODULES.indexOf(m) : n; };
  return [...MODULES].sort((a, b) => Number(!!b.fixed) - Number(!!a.fixed) || rank(a) - rank(b)).filter((m) => isOn(m, s) && (m.id !== 'loja' || s.game));
}
