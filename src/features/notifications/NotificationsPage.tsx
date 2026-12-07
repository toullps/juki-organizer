import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlarmClock, Bell, BellOff, BellRing, Check, ExternalLink, Info, PawPrint, Smartphone, Undo2 } from 'lucide-react';
import { useApp } from '@/state/store';
import { useNow } from '@/lib/hooks';
import { buildNotifications, groupNotifications, type NotificationItem } from '@/domain/notifications';
import { capability, permission, requestPermission, showSystemNotification } from '@/services/notifier';
import { fmtDateTime, relativeDayLabel, timeUntil } from '@/domain/dates';
import { Button, Card, Empty, Menu, Notice, PageHeader, Segmented, Tag } from '@/components/ui';
import { completeNotification, snooze } from '@/components/layout/NotificationEngine';
import { cn } from '@/lib/cn';

type Group = 'hoje' | 'proximas' | 'atrasadas' | 'concluidas';
const LEVEL: Record<string, { label: string; tone: 'neutral' | 'accent' | 'danger' }> = { informativo: { label: 'Informativo', tone: 'neutral' }, importante: { label: 'Importante', tone: 'accent' }, urgente: { label: 'Urgente', tone: 'danger' } };

export function NotificationSetup() {
  const { settings, setSettings, notify } = useApp();
  const [perm, setPerm] = useState(permission());
  const cap = capability();
  const enable = async () => {
    const p = await requestPermission();
    setPerm(p);
    if (p === 'granted') {
      setSettings((s) => ({ ...s, notifications: { ...s.notifications, systemEnabled: true } }));
      const ok = await showSystemNotification('Notificações ativadas', 'Você verá avisos aqui enquanto o app estiver aberto ou instalado.', { tag: 'teste', url: '/notificacoes' });
      notify(ok ? 'Teste exibido pelo navegador.' : 'Permissão concedida, mas o navegador não exibiu o teste.', ok ? 'ok' : 'info');
    } else notify('Permissão não concedida. Os avisos continuam aparecendo dentro do app.', 'info');
  };
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-50 text-accent-600">{perm === 'granted' && settings.notifications.systemEnabled ? <BellRing className="size-5" /> : <BellOff className="size-5" />}</span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-ink">Notificações do sistema</h2>
          {cap === 'ios_instalar' ? (
            <p className="mt-1 text-sm text-muted">No iPhone e iPad, as notificações só funcionam com o app instalado: toque em Compartilhar → “Adicionar à Tela de Início” e abra por lá (iOS 16.4 ou mais recente). Até lá, os avisos aparecem apenas dentro do app.</p>
          ) : cap === 'nao_suportado' ? (
            <p className="mt-1 text-sm text-muted">Este navegador não oferece notificações do sistema. Os avisos aparecem dentro do app.</p>
          ) : perm === 'denied' ? (
            <p className="mt-1 text-sm text-muted">As notificações foram bloqueadas nas configurações do navegador. Para ativar, libere a permissão do site e volte aqui. Os avisos continuam dentro do app.</p>
          ) : perm === 'granted' ? (
            <p className="mt-1 text-sm text-muted">{settings.notifications.systemEnabled ? 'Ativas. Nesta primeira versão, os avisos são verificados enquanto o app está aberto (ou em segundo plano recente). Avisos com o app totalmente fechado dependerão do envio por servidor (Web Push), que ainda não existe.' : 'Permissão concedida, mas os avisos do sistema estão desligados.'}</p>
          ) : (
            <p className="mt-1 text-sm text-muted">Permita notificações para receber avisos fora da tela do app. Sem permissão, os avisos aparecem apenas aqui dentro.</p>
          )}
        </div>
        <div className="flex gap-2">
          {cap === 'suportado' && perm !== 'granted' && perm !== 'denied' && <Button variant="primary" icon={Bell} onClick={enable}>Permitir notificações</Button>}
          {perm === 'granted' && <Button variant={settings.notifications.systemEnabled ? 'secondary' : 'primary'} onClick={() => setSettings((s) => ({ ...s, notifications: { ...s.notifications, systemEnabled: !s.notifications.systemEnabled } }))}>{settings.notifications.systemEnabled ? 'Desligar' : 'Ligar'}</Button>}
        </div>
      </div>
    </Card>
  );
}

function Row({ n, now }: { n: NotificationItem; now: string }) {
  const { data, update } = useApp();
  const navigate = useNavigate();
  const state = data.notificationState[n.key];
  const isMed = n.source === 'medicamento';
  return (
    <li className={cn('flex flex-wrap items-start gap-3 rounded-2xl border bg-surface p-4', n.level === 'urgente' && !n.done ? 'border-accent-200' : 'border-line')}>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-50 text-accent-600">{isMed ? <PawPrint className="size-4" /> : <Bell className="size-4" />}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn('font-medium text-ink', n.done && 'text-muted line-through')}>{n.title}</span>
          {n.level !== 'informativo' && <Tag tone={LEVEL[n.level].tone}>{LEVEL[n.level].label}</Tag>}
          {n.snoozed && <Tag icon={AlarmClock}>adiado</Tag>}
        </div>
        <div className="text-sm text-muted">{n.body}</div>
        <div className="mt-1 text-xs text-faint">
          {relativeDayLabel(n.eventAt.slice(0, 10))} às {n.eventAt.slice(11)} · {timeUntil(n.eventAt, now)} ·{' '}
          {state?.shownAt ? `exibida pelo navegador em ${fmtDateTime(state.shownAt.slice(0, 16))}` : n.at > now ? `aviso programado para ${fmtDateTime(n.at)}` : 'mostrado dentro do app'}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {n.done ? (
          n.task || isMed ? null : <Button size="sm" variant="ghost" icon={Undo2} onClick={() => update((d) => { delete d.notificationState[n.key]; })}>Reabrir</Button>
        ) : isMed ? (
          <Button size="sm" variant="primary" icon={PawPrint} onClick={() => navigate(`${n.link}?dose=${n.med?.index}`)}>Registrar dose</Button>
        ) : (
          <Button size="sm" variant="soft" icon={Check} onClick={() => completeNotification(update, n)}>Concluir</Button>
        )}
        {!n.done && (
          <Menu
            trigger={(p) => <Button size="sm" variant="ghost" icon={AlarmClock} {...p}>Adiar</Button>}
            items={[
              { label: '10 minutos', onClick: () => snooze(update, n.key, now, 10) },
              { label: '1 hora', onClick: () => snooze(update, n.key, now, 60) },
              { label: 'Amanhã', onClick: () => snooze(update, n.key, now, 24 * 60) },
            ]}
          />
        )}
        <Link to={n.link} className="inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-sm text-muted hover:bg-sunken hover:text-ink"><ExternalLink className="size-4" />Abrir</Link>
      </div>
    </li>
  );
}

export default function NotificationsPage() {
  const { data, settings } = useApp();
  const now = useNow();
  const [group, setGroup] = useState<Group>('hoje');
  const groups = useMemo(() => groupNotifications(buildNotifications(data, now, settings.notifications.defaultOffsets), now), [data, now, settings.notifications.defaultOffsets]);
  // agrupar por evento (vários avisos do mesmo compromisso viram um só na lista)
  const list = useMemo(() => {
    const seen = new Set<string>();
    return groups[group].filter((n) => { const k = n.title + n.eventAt; if (seen.has(k)) return false; seen.add(k); return true; });
  }, [groups, group]);
  return (
    <div className="anim-in">
      <PageHeader title="Notificações" icon={Bell} subtitle="Central de avisos: o que é hoje, o que vem aí e o que ficou pendente." />
      <div className="flex flex-col gap-5">
        <NotificationSetup />
        <Segmented value={group} onChange={setGroup} options={[{ value: 'hoje', label: 'Hoje', count: groups.hoje.length }, { value: 'proximas', label: 'Próximas', count: groups.proximas.length }, { value: 'atrasadas', label: 'Atrasadas', count: groups.atrasadas.length }, { value: 'concluidas', label: 'Concluídas' }]} />
        {group === 'atrasadas' && list.length > 0 && <Notice tone="neutral" icon={Info}>Esses itens ainda estão pendentes. Quer concluir, adiar ou escolher uma nova data?</Notice>}
        {list.length === 0 ? (
          <Card><Empty icon={Bell} title={group === 'concluidas' ? 'Nada concluído nos últimos dias' : 'Nenhum aviso aqui'} text={group === 'hoje' ? 'Quando houver compromissos, lembretes ou doses hoje, eles aparecem aqui.' : undefined} /></Card>
        ) : (
          <ul className="flex flex-col gap-2.5">{list.map((n) => <Row key={n.key} n={n} now={now} />)}</ul>
        )}
        <p className="flex items-center gap-1.5 text-xs text-faint"><Smartphone className="size-3.5" />Doses de medicamento nunca são marcadas automaticamente: abrir um aviso não registra a administração.</p>
      </div>
    </div>
  );
}
