import { BookOpen, Heart, Briefcase, CalendarDays, CheckSquare, GraduationCap, NotebookPen, PawPrint, Settings, Sun, Ticket, Wallet, type LucideIcon } from 'lucide-react';

export interface NavItem { to: string; label: string; icon: LucideIcon; short?: string }

export const NAV: NavItem[] = [
  { to: '/', label: 'Meu dia', icon: Sun },
  { to: '/tarefas', label: 'Tarefas', icon: CheckSquare },
  { to: '/calendario', label: 'Calendário', icon: CalendarDays },
  { to: '/faculdade', label: 'Faculdade', icon: GraduationCap },
  { to: '/trabalho', label: 'Trabalho', icon: Briefcase },
  { to: '/shoyo', label: 'Shoyo', icon: PawPrint },
  { to: '/financeiro', label: 'Financeiro', icon: Wallet },
  { to: '/shows', label: 'Shows & Viagens', icon: Ticket, short: 'Shows' },
  { to: '/leituras', label: 'Leituras', icon: BookOpen },
  { to: '/wishlist', label: 'Wishlist', icon: Heart },
  { to: '/notas', label: 'Notas e organização', icon: NotebookPen, short: 'Notas' },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
];

export const MOBILE_MAIN = ['/', '/tarefas', '/shoyo', '/financeiro'];
