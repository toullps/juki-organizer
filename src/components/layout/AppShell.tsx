import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { needsDecision } from '@/domain/wishlist';
import { SyncBadge } from '@/features/auth/SyncUI';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronsLeft, ChevronsRight, LayoutGrid, Plus, Search, X } from 'lucide-react';
import { NAV, MOBILE_MAIN } from './nav';
import { useApp } from '@/state/store';
import { useUI } from '@/state/ui';
import { cn } from '@/lib/cn';
import { viewCounts } from '@/state/selectors';
import { buildNotifications, groupNotifications } from '@/domain/notifications';
import { useNow } from '@/lib/hooks';
import { IconButton, Modal } from '@/components/ui';

export function Brand({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-2xl bg-accent-400 text-white shadow-softsm">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
          <path d="M8 12.5l2.6 2.6L16.5 9" />
          <circle cx="12" cy="12" r="9" />
        </svg>
      </span>
      {!collapsed && (
        <span className="leading-tight">
          <span className="block text-[0.95rem] font-semibold tracking-tight text-ink">juki</span>
          <span className="block text-[0.7rem] text-muted">organizador da vida</span>
        </span>
      )}
    </div>
  );
}

export function useBadges() {
  const { data, settings } = useApp();
  const now = useNow(60_000);
  return useMemo(() => {
    const counts = viewCounts(data, now.slice(0, 10));
    const notif = groupNotifications(buildNotifications(data, now, settings.notifications.defaultOffsets), now);
    return {
      '/tarefas': counts.hoje + counts.atrasadas,
      '/notas': data.notes.filter((n) => n.inbox).length,
      '/wishlist': needsDecision(data.wishlist ?? [], now.slice(0, 10)).length,
      notifications: notif.atrasadas.length + notif.hoje.length,
    } as Record<string, number>;
  }, [data, now, settings.notifications.defaultOffsets]);
}

function Sidebar() {
  const { settings, setSettings } = useApp();
  const { openQuickAdd, setSearchOpen } = useUI();
  const badges = useBadges();
  const collapsed = settings.sidebarCollapsed;
  return (
    <aside className={cn('no-print sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface md:flex', collapsed ? 'w-[76px]' : 'w-[76px] lg:w-64')}>
      <div className={cn('flex items-center justify-between px-4 pt-5 pb-4', collapsed && 'justify-center px-0')}>
        <div className={cn(!collapsed && 'hidden lg:block')}>
          <Brand />
        </div>
        <div className={cn(collapsed ? 'block' : 'lg:hidden')}>
          <Brand collapsed />
        </div>
      </div>
      <div className={cn('flex flex-col gap-2 px-3', collapsed && 'items-center')}>
        <button
          type="button"
          onClick={() => openQuickAdd()}
          className={cn('flex h-11 items-center gap-2 rounded-xl bg-primary font-medium text-primary-ink shadow-softsm transition-colors hover:bg-primary-hover', collapsed ? 'w-11 justify-center' : 'w-11 justify-center lg:w-full lg:justify-start lg:px-3.5')}
          aria-label="Adicionar rápido"
        >
          <Plus className="size-5" aria-hidden />
          <span className={cn('text-sm', collapsed ? 'hidden' : 'hidden lg:inline')}>Adicionar</span>
        </button>
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className={cn('flex h-10 items-center gap-2 rounded-xl text-sm text-muted transition-colors hover:bg-sunken hover:text-ink', collapsed ? 'w-11 justify-center' : 'w-11 justify-center lg:w-full lg:justify-start lg:px-3.5')}
          aria-label="Buscar"
        >
          <Search className="size-[1.1rem]" aria-hidden />
          <span className={cn(collapsed ? 'hidden' : 'hidden lg:inline')}>Buscar</span>
          <kbd className={cn('ml-auto rounded-md border border-line px-1.5 text-[0.65rem] text-faint', collapsed ? 'hidden' : 'hidden lg:inline')}>Ctrl K</kbd>
        </button>
        <NavLink
          to="/notificacoes"
          className={({ isActive }) =>
            cn('relative flex h-10 items-center gap-2 rounded-xl text-sm transition-colors', isActive ? 'bg-accent-50 text-accent-ink' : 'text-muted hover:bg-sunken hover:text-ink', collapsed ? 'w-11 justify-center' : 'w-11 justify-center lg:w-full lg:justify-start lg:px-3.5')
          }
          aria-label="Notificações"
        >
          <Bell className="size-[1.1rem]" aria-hidden />
          <span className={cn(collapsed ? 'hidden' : 'hidden lg:inline')}>Notificações</span>
          {badges.notifications > 0 && (
            <span className={cn('rounded-full bg-accent-400 px-1.5 text-[0.68rem] font-semibold text-white', collapsed ? 'absolute top-1 right-1' : 'absolute top-1 right-1 lg:static lg:ml-auto')}>{badges.notifications}</span>
          )}
        </NavLink>
      </div>
      <nav className="scroll-thin mt-3 flex-1 overflow-y-auto px-3 pb-3" aria-label="Principal">
        <div className={cn('mb-1 px-3 text-[0.68rem] font-semibold tracking-wider text-faint uppercase', collapsed ? 'hidden' : 'hidden lg:block')}>Áreas</div>
        <ul className={cn('flex flex-col gap-0.5', collapsed && 'items-center')}>
          {NAV.filter((n) => n.to !== '/configuracoes').map((n) => (
            <li key={n.to} className={cn(!collapsed && 'lg:w-full')}>
              <NavLink
                to={n.to}
                end={n.to === '/'}
                title={n.label}
                className={({ isActive }) =>
                  cn(
                    'relative flex h-10 items-center gap-3 rounded-xl text-sm font-medium transition-colors',
                    collapsed ? 'w-11 justify-center' : 'w-11 justify-center lg:w-full lg:justify-start lg:px-3',
                    isActive ? 'bg-accent-50 text-accent-ink' : 'text-muted hover:bg-sunken hover:text-ink',
                  )
                }
              >
                <n.icon className="size-[1.1rem] shrink-0" aria-hidden />
                <span className={cn('truncate', collapsed ? 'hidden' : 'hidden lg:inline')}>{n.label}</span>
                {badges[n.to] > 0 && (
                  <span className={cn('text-[0.72rem] text-faint tabular-nums', collapsed ? 'hidden' : 'ml-auto hidden lg:inline')}>{badges[n.to]}</span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className={cn('flex flex-col gap-0.5 border-t border-line p-3', collapsed && 'items-center')}>
        <SyncBadge compact={collapsed} className={collapsed ? '' : 'hidden lg:flex'} />
        {!collapsed && <SyncBadge compact className="lg:hidden" />}
        <NavLink
          to="/configuracoes"
          title="Configurações"
          className={({ isActive }) =>
            cn('flex h-10 items-center gap-3 rounded-xl text-sm font-medium transition-colors', collapsed ? 'w-11 justify-center' : 'w-11 justify-center lg:w-full lg:justify-start lg:px-3', isActive ? 'bg-accent-50 text-accent-ink' : 'text-muted hover:bg-sunken hover:text-ink')
          }
        >
          {(() => {
            const I = NAV[NAV.length - 1].icon;
            return <I className="size-[1.1rem]" aria-hidden />;
          })()}
          <span className={cn(collapsed ? 'hidden' : 'hidden lg:inline')}>Configurações</span>
        </NavLink>
        <button
          type="button"
          onClick={() => setSettings({ sidebarCollapsed: !collapsed })}
          className={cn('hidden h-10 items-center gap-3 rounded-xl text-sm text-muted transition-colors hover:bg-sunken hover:text-ink lg:flex', collapsed ? 'w-11 justify-center' : 'w-full px-3')}
          aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
        >
          {collapsed ? <ChevronsRight className="size-[1.1rem]" /> : <ChevronsLeft className="size-[1.1rem]" />}
          {!collapsed && <span>Recolher menu</span>}
        </button>
      </div>
    </aside>
  );
}

function MobileTopBar() {
  const { setSearchOpen } = useUI();
  const navigate = useNavigate();
  const badges = useBadges();
  return (
    <div className="no-print pt-safe sticky top-0 z-30 border-b border-line/70 bg-bg/90 backdrop-blur md:hidden">
      <div className="flex h-14 items-center justify-between px-4">
        <Brand />
        <div className="flex items-center gap-1">
          <SyncBadge compact />
          <IconButton icon={Search} label="Buscar" onClick={() => setSearchOpen(true)} />
          <div className="relative">
            <IconButton icon={Bell} label="Notificações" onClick={() => navigate('/notificacoes')} />
            {badges.notifications > 0 && <span className="pointer-events-none absolute top-1.5 right-1.5 rounded-full bg-accent-400 px-1.5 text-[0.62rem] font-semibold text-white">{badges.notifications}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

function BottomNav() {
  const [more, setMore] = useState(false);
  const { pathname } = useLocation();
  const badges = useBadges();
  useEffect(() => setMore(false), [pathname]);
  const main = NAV.filter((n) => MOBILE_MAIN.includes(n.to));
  const others = NAV.filter((n) => !MOBILE_MAIN.includes(n.to));
  const inOthers = others.some((n) => pathname.startsWith(n.to));
  return (
    <>
      <nav className="no-print pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur md:hidden" aria-label="Principal">
        <ul className="grid grid-cols-5">
          {main.map((n) => (
            <li key={n.to}>
              <NavLink to={n.to} end={n.to === '/'} className={({ isActive }) => cn('relative flex h-16 flex-col items-center justify-center gap-1 text-[0.7rem] font-medium', isActive ? 'text-accent-ink' : 'text-muted')}>
                {({ isActive }) => (
                  <>
                    <span className={cn('grid h-7 w-12 place-items-center rounded-full transition-colors', isActive && 'bg-accent-50')}>
                      <n.icon className="size-5" aria-hidden />
                    </span>
                    {n.short ?? n.label}
                    {badges[n.to] > 0 && <span className="absolute top-2 right-[22%] size-2 rounded-full bg-accent-400" aria-label={`${badges[n.to]} pendentes`} />}
                  </>
                )}
              </NavLink>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => setMore(true)} className={cn('flex h-16 w-full flex-col items-center justify-center gap-1 text-[0.7rem] font-medium', inOthers ? 'text-accent-ink' : 'text-muted')} aria-haspopup="dialog">
              <span className={cn('grid h-7 w-12 place-items-center rounded-full', inOthers && 'bg-accent-50')}>
                <LayoutGrid className="size-5" aria-hidden />
              </span>
              Mais
            </button>
          </li>
        </ul>
      </nav>
      <Modal open={more} onClose={() => setMore(false)} title="Todas as áreas" size="sm">
        <div className="grid grid-cols-3 gap-2 pb-3">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cn('flex flex-col items-center gap-2 rounded-2xl border px-2 py-4 text-center text-xs font-medium', isActive ? 'border-transparent bg-accent-50 text-accent-ink' : 'border-line text-ink')}>
              <n.icon className="size-5 text-accent-600" aria-hidden />
              {n.short ?? n.label}
            </NavLink>
          ))}
        </div>
      </Modal>
    </>
  );
}

function Fab() {
  const { openQuickAdd } = useUI();
  return (
    <button
      type="button"
      onClick={() => openQuickAdd()}
      aria-label="Adicionar rápido"
      className="no-print fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 grid size-14 place-items-center rounded-2xl bg-primary text-primary-ink shadow-float md:hidden"
    >
      <Plus className="size-6" aria-hidden />
    </button>
  );
}

function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="anim-in pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl bg-[#28232b] py-2.5 pr-2 pl-4 text-sm text-white shadow-float">
          <span className="min-w-0 flex-1">{t.text}</span>
          {t.undo && (
            <button type="button" onClick={() => { t.undo?.(); dismissToast(t.id); }} className="rounded-lg px-2.5 py-1.5 font-semibold text-[#f2c6d8] hover:bg-white/10">
              Desfazer
            </button>
          )}
          <button type="button" onClick={() => dismissToast(t.id)} className="rounded-lg p-1.5 text-white/70 hover:bg-white/10" aria-label="Fechar aviso">
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function AppShell({ children, overlays }: { children: ReactNode; overlays: ReactNode }) {
  const { setSearchOpen } = useUI();
  const { openQuickAdd } = useUI();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) && !(e.target as HTMLElement)?.isContentEditable && !document.querySelector('[role=dialog]')) {
        e.preventDefault();
        openQuickAdd();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [setSearchOpen, openQuickAdd]);
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return (
    <div className="flex min-h-dvh">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-xl focus:bg-surface focus:px-4 focus:py-2">
        Pular para o conteúdo
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar />
        <main id="conteudo" className="mx-auto w-full max-w-[1400px] flex-1 px-4 pt-5 pb-32 md:px-7 md:pt-7 md:pb-12 xl:px-10">
          {children}
        </main>
      </div>
      <BottomNav />
      <Fab />
      <Toasts />
      {overlays}
    </div>
  );
}
