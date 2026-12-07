import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlarmClock, Bell, Check, PawPrint, X } from 'lucide-react';
import { useApp } from '@/state/store';
import { useNow } from '@/lib/hooks';
import { buildNotifications, dueForDisplay, inQuietHours, type NotificationItem } from '@/domain/notifications';
import { showSystemNotification } from '@/services/notifier';
import { addMinutesDT, diffMinutes } from '@/domain/dates';
import { toggleInstance } from '@/state/actions';
import { Button } from '@/components/ui';
import { cn } from '@/lib/cn';

export function snooze(update: ReturnType<typeof useApp>['update'], key: string, now: string, minutes: number) {
  update((d) => {
    d.notificationState[key] = { ...d.notificationState[key], snoozeUntil: addMinutesDT(now, minutes), shownAt: undefined, shownCount: 0 };
  }, { toast: `Adiado por ${minutes} minutos` });
}

export function completeNotification(update: ReturnType<typeof useApp>['update'], n: NotificationItem) {
  update((d) => {
    if (n.task) toggleInstance(d, n.task.taskId, n.task.occurrence);
    d.notificationState[n.key] = { ...d.notificationState[n.key], status: 'concluida', doneAt: new Date().toISOString() };
  }, { undo: 'Marcado como concluído' });
}

/** Verifica avisos periodicamente: mostra no app e, se permitido, como notificação do sistema. */
export function NotificationEngine() {
  const { data, settings, update } = useApp();
  const now = useNow(30_000);
  const navigate = useNavigate();
  const items = useMemo(() => buildNotifications(data, now, settings.notifications.defaultOffsets), [data, now, settings.notifications.defaultOffsets]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const busy = useRef(false);

  // notificações do sistema
  useEffect(() => {
    if (!settings.notifications.systemEnabled || busy.current) return;
    const due = dueForDisplay(items, data.notificationState, now);
    if (!due.length) return;
    const quiet = settings.notifications.quietEnabled && inQuietHours(now.slice(11, 16), settings.notifications.quietStart, settings.notifications.quietEnd);
    const toShow = due.filter((n) => !quiet || (n.source === 'medicamento' && settings.notifications.medsIgnoreQuiet) || n.level === 'urgente').slice(0, 3);
    if (!toShow.length) return;
    busy.current = true;
    (async () => {
      const shown: string[] = [];
      for (const n of toShow) {
        const ok = await showSystemNotification(n.title, n.body, { tag: n.key, url: n.link, urgent: n.level === 'urgente' || n.source === 'medicamento' });
        if (ok) shown.push(n.key);
      }
      if (shown.length)
        update((d) => {
          for (const k of shown) d.notificationState[k] = { ...d.notificationState[k], shownAt: now, shownCount: (d.notificationState[k]?.shownCount ?? 0) + 1 };
        });
      busy.current = false;
    })();
  }, [items, now, settings.notifications, data.notificationState, update]);

  // aviso dentro do app: o item mais recente que chegou na hora (últimas 2 horas)
  const current = items.find((n) => !n.done && n.at <= now && diffMinutes(now, n.at) <= 120 && !dismissed.has(n.key + n.at));
  if (!current) return null;
  const isMed = current.source === 'medicamento';
  const dismiss = () => setDismissed((s) => new Set(s).add(current.key + current.at));
  return (
    <div className="no-print fixed inset-x-3 top-[calc(4rem+env(safe-area-inset-top))] z-40 md:inset-x-auto md:top-5 md:right-6 md:w-[380px]" role="status" aria-live="polite">
      <div className={cn('anim-in rounded-2xl border bg-surface p-4 shadow-float', current.level === 'urgente' ? 'border-accent-400' : 'border-line')}>
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-50 text-accent-600">{isMed ? <PawPrint className="size-4" /> : <Bell className="size-4" />}</span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-muted">{current.level === 'urgente' ? 'Urgente' : current.level === 'importante' ? 'Importante' : 'Lembrete'}</div>
            <div className="font-semibold text-ink">{current.title}</div>
            <div className="text-sm text-muted">{current.body}</div>
          </div>
          <button type="button" onClick={dismiss} className="-m-1 rounded-lg p-1.5 text-muted hover:bg-sunken" aria-label="Fechar aviso">
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="ghost" icon={AlarmClock} onClick={() => { snooze(update, current.key, now, 10); dismiss(); }}>
            Adiar 10 min
          </Button>
          {isMed ? (
            <Button size="sm" variant="primary" icon={PawPrint} onClick={() => { dismiss(); navigate(`${current.link}?dose=${current.med?.index}`); }}>
              Registrar dose
            </Button>
          ) : (
            <Button size="sm" variant="primary" icon={Check} onClick={() => { completeNotification(update, current); dismiss(); }}>
              Concluir
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
