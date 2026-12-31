import type { IconName } from '../ui/kit';
import type { Settings } from '../core/model';

export interface Module { id: string; path: string; name: string; icon: IconName; fixed?: boolean }
export const MODULES: Module[] = [
  { id: 'hoje', path: '/', name: 'Hoje', icon: 'sol', fixed: true },
  { id: 'caixa', path: '/caixa', name: 'Caixa de entrada', icon: 'caixa' },
  { id: 'agenda', path: '/agenda', name: 'Agenda', icon: 'agenda' },
  { id: 'tarefas', path: '/tarefas', name: 'Tarefas', icon: 'tarefas' },
  { id: 'casa', path: '/casa', name: 'Casa', icon: 'casa' },
  { id: 'habitos', path: '/habitos', name: 'Hábitos', icon: 'habitos' },
  { id: 'projetos', path: '/projetos', name: 'Projetos', icon: 'projetos' },
  { id: 'dinheiro', path: '/dinheiro', name: 'Dinheiro', icon: 'moeda' },
  { id: 'wishlist', path: '/wishlist', name: 'Wishlist', icon: 'desejo' },
  { id: 'loja', path: '/loja', name: 'Loja', icon: 'loja' },
  { id: 'notas', path: '/notas', name: 'Anotações', icon: 'nota' },
  { id: 'pontos', path: '/pontos', name: 'XP e pontos', icon: 'pontos' },
];
export function modulesOf(s: Settings): Module[] {
  const rank = (m: Module) => { const n = s.order.indexOf(m.id); return n < 0 ? 100 + MODULES.indexOf(m) : n; };
  return [...MODULES].sort((a, b) => Number(!!b.fixed) - Number(!!a.fixed) || rank(a) - rank(b)).filter((m) => m.fixed || (!s.hidden.includes(m.id) && ((m.id !== 'pontos' && m.id !== 'loja') || s.game)));
}
