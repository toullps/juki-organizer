import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { useApp } from '@/state/store';
import { AuthGate } from '@/features/auth/AuthGate';
import { SyncDialogs } from '@/features/auth/SyncUI';
import { UIProvider } from '@/state/ui';
import { AppShell } from '@/components/layout/AppShell';
import { QuickAdd } from '@/components/tasks/QuickAdd';
import { TaskDetailHost } from '@/components/tasks/TaskDetail';
import { RescheduleSheet } from '@/components/tasks/RescheduleSheet';
import { GlobalSearch } from '@/components/layout/GlobalSearch';
import { NotificationEngine } from '@/components/layout/NotificationEngine';
import { ConfirmHost } from '@/components/ui';
import Dashboard from '@/features/dashboard/Dashboard';

const Tasks = lazy(() => import('@/features/tasks/TasksPage'));
const CalendarPage = lazy(() => import('@/features/calendar/CalendarPage'));
const School = lazy(() => import('@/features/school/SchoolPage'));
const Subject = lazy(() => import('@/features/school/SubjectPage'));
const Work = lazy(() => import('@/features/work/WorkPage'));
const Notes = lazy(() => import('@/features/notes/NotesPage'));
const Pet = lazy(() => import('@/features/pet/PetPage'));
const MedDetail = lazy(() => import('@/features/pet/MedicationDetail'));
const Finance = lazy(() => import('@/features/finance/FinancePage'));
const ContactPage = lazy(() => import('@/features/finance/ContactPage'));
const CardPage = lazy(() => import('@/features/finance/CardPage'));
const Shows = lazy(() => import('@/features/shows/ShowsPage'));
const ShowDetail = lazy(() => import('@/features/shows/ShowDetail'));
const Readings = lazy(() => import('@/features/readings/ReadingsPage'));
const ReadingDetail = lazy(() => import('@/features/readings/ReadingDetail'));
const Wishlist = lazy(() => import('@/features/wishlist/WishlistPage'));
const Notifications = lazy(() => import('@/features/notifications/NotificationsPage'));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'));

function ThemeSync() {
  const { settings } = useApp();
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark = settings.theme === 'escuro' || (settings.theme === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches);
      root.dataset.theme = dark ? 'escuro' : 'claro';
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#131015' : '#faf8f9');
    };
    apply();
    root.dataset.accent = settings.accent;
    root.dataset.motion = settings.reduceMotion ? 'off' : 'on';
    root.style.setProperty('--font-scale', String(settings.fontScale));
    const m = matchMedia('(prefers-color-scheme: dark)');
    m.addEventListener('change', apply);
    return () => m.removeEventListener('change', apply);
  }, [settings.theme, settings.accent, settings.reduceMotion, settings.fontScale]);
  return null;
}

function Loading() {
  return <div className="grid min-h-[40vh] place-items-center text-sm text-muted">Carregando…</div>;
}

function SWNavigation() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'navigate' && typeof e.data.url === 'string') navigate(e.data.url);
    };
    navigator.serviceWorker.addEventListener('message', onMsg);
    return () => navigator.serviceWorker.removeEventListener('message', onMsg);
  }, [navigate]);
  return null;
}

function Routed() {
  const { ready } = useApp();
  return (
    <AppShell
      overlays={
        <>
          <SWNavigation />
          <QuickAdd />
          <TaskDetailHost />
          <RescheduleSheet />
          <GlobalSearch />
          <NotificationEngine />
          <ConfirmHost />
          <SyncDialogs />
        </>
      }
    >
      {!ready ? (
        <Loading />
      ) : (
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/tarefas" element={<Tasks />} />
            <Route path="/calendario" element={<CalendarPage />} />
            <Route path="/faculdade" element={<School />} />
            <Route path="/faculdade/:id" element={<Subject />} />
            <Route path="/trabalho" element={<Work />} />
            <Route path="/notas" element={<Notes />} />
            <Route path="/shoyo" element={<Pet />} />
            <Route path="/shoyo/medicamentos/:id" element={<MedDetail />} />
            <Route path="/shoyo/:tab" element={<Pet />} />
            <Route path="/financeiro" element={<Finance />} />
            <Route path="/financeiro/pessoas/:id" element={<ContactPage />} />
            <Route path="/financeiro/cartoes/:id" element={<CardPage />} />
            <Route path="/financeiro/:tab" element={<Finance />} />
            <Route path="/shows" element={<Shows />} />
            <Route path="/shows/:id" element={<ShowDetail />} />
            <Route path="/leituras" element={<Readings />} />
            <Route path="/leituras/:id" element={<ReadingDetail />} />
            <Route path="/wishlist" element={<Wishlist />} />
            <Route path="/notificacoes" element={<Notifications />} />
            <Route path="/configuracoes" element={<SettingsPage />} />
            <Route path="*" element={<Dashboard />} />
          </Routes>
        </Suspense>
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <AuthGate>
      <UIProvider>
        <ThemeSync />
        <BrowserRouter>
          <Routed />
        </BrowserRouter>
      </UIProvider>
    </AuthGate>
  );
}
