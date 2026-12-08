import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CalendarClock, CheckCircle2, CircleDashed, Clock, CreditCard, Focus, PawPrint, Plus, Sparkles, Ticket, Wallet, AlertCircle, ChevronRight } from 'lucide-react';
import { useApp } from '@/state/store';
import { useUI } from '@/state/ui';
import { useNow } from '@/lib/hooks';
import { instancesForView, overdueInstances, sortInstances } from '@/state/selectors';
import { buildNotifications } from '@/domain/notifications';
import { summarize } from '@/domain/medication';
import { financeSummary, fmtMoney, openInvoices } from '@/domain/finance';
import { addDays, countdownLabel, fmtDate, fmtLongDate, greeting, relativeDayLabel, timeUntil } from '@/domain/dates';
import { expandTasks, onlyNextOfRoutines } from '@/domain/recurrence';
import { BandCard, Button, Card, CardHeader, Input, Notice, ProgressRing, StatCard, Switch, Tag } from '@/components/ui';
import { TaskList } from '@/components/tasks/TaskRow';
import { addTask } from '@/state/actions';
import { cn } from '@/lib/cn';

const MESSAGES = [
  'Um passo de cada vez já é progresso.',
  'Você não precisa dar conta de tudo hoje.',
  'Comece pelo que parece mais leve.',
  'Tudo bem ajustar os planos no caminho.',
  'Respire. O que é mais importante agora?',
  'Pequenas tarefas também contam.',
  'Seu ritmo é o ritmo certo.',
];

const SOURCE_COLOR: Record<string, string> = { tarefa: 'var(--accent-400)', medicamento: '#8FA8D9', shoyo: '#8FA8D9', financeiro: '#7FB394', show: '#B96F91', wishlist: '#E9B8CC' };
const SOURCE_LABEL: Record<string, string> = { tarefa: 'Agenda', medicamento: 'Shoyo · medicamento', shoyo: 'Shoyo', financeiro: 'Financeiro', show: 'Shows & Viagens', wishlist: 'Wishlist' };

export default function Dashboard() {
  const { data, settings, setSettings, update } = useApp();
  const { openQuickAdd } = useUI();
  const navigate = useNavigate();
  const now = useNow();
  const ref = now.slice(0, 10);
  const [quick, setQuick] = useState('');
  const essential = settings.essentialMode;

  const todayList = useMemo(() => instancesForView(data, 'hoje', ref), [data, ref]);
  const doneToday = todayList.filter((i) => i.done).length;
  const remaining = todayList.filter((i) => !i.done);
  const overdue = useMemo(() => overdueInstances(data.tasks, ref), [data.tasks, ref]);
  // Rotinas: só a próxima, e só depois que a de hoje (ou atrasada) for concluída
  const later = useMemo(() => {
    const pendingNow = new Set([...remaining, ...overdue].filter((i) => i.task.recurrence).map((i) => i.task.id));
    return sortInstances(onlyNextOfRoutines(expandTasks(data.tasks, addDays(ref, 1), addDays(ref, 7)).filter((i) => !i.done && !i.cancelled && !i.task.archived), pendingNow)).slice(0, 4);
  }, [data.tasks, ref, remaining, overdue]);

  const notifications = useMemo(() => buildNotifications(data, now, settings.notifications.defaultOffsets), [data, now, settings.notifications.defaultOffsets]);
  const upcoming = useMemo(() => {
    const seen = new Set<string>();
    return notifications
      .filter((n) => !n.done && n.eventAt >= addDays(ref, 0) + 'T00:00' && n.eventAt.slice(0, 10) <= addDays(ref, 7))
      .filter((n) => n.source !== 'financeiro')
      .sort((a, b) => a.eventAt.localeCompare(b.eventAt))
      .filter((n) => {
        const k = n.title + n.eventAt;
        if (seen.has(k)) return false;
        seen.add(k);
        return n.eventAt >= now || n.source === 'medicamento';
      })
      .slice(0, essential ? 4 : 6);
  }, [notifications, now, ref, essential]);

  const meds = data.medications.filter((m) => !m.archived).map((m) => ({ m, s: summarize(m, now) }));
  const nextMed = meds.filter((x) => x.s.next).sort((a, b) => a.s.next!.scheduledAt.localeCompare(b.s.next!.scheduledAt))[0];
  const review = meds.filter((x) => x.s.needsReview.length);

  const nextAppt = useMemo(() => {
    const list = expandTasks(data.tasks, ref, addDays(ref, 30)).filter((i) => i.task.kind === 'compromisso' && !i.done && !i.cancelled && `${i.date}T${i.task.time ?? '23:59'}` >= now);
    return sortInstances(list)[0];
  }, [data.tasks, ref, now]);

  const fin = financeSummary(data, ref);
  const nextBill = fin.upcomingBills[0];
  const nextInvoice = openInvoices(data, ref).filter((i) => i.due >= ref)[0];
  const nextPay = [nextBill && { label: nextBill.description, date: nextBill.dueDate, amount: nextBill.amount - (nextBill.paidAmount ?? 0) }, nextInvoice && { label: `Fatura ${nextInvoice.card.name}`, date: nextInvoice.due, amount: nextInvoice.remaining }]
    .filter(Boolean)
    .sort((a, b) => a!.date.localeCompare(b!.date))[0];

  const nextShow = data.events.filter((e) => e.status === 'ativo' && e.date >= ref).sort((a, b) => a.date.localeCompare(b.date))[0];

  const essentialTasks = remaining.filter((i) => i.task.priority === 'alta' || i.task.kind === 'compromisso' || i.task.time);
  const shownToday = essential ? essentialTasks : todayList;
  const progress = todayList.length ? doneToday / todayList.length : 0;

  const addQuick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quick.trim()) return;
    update((d) => addTask(d, { title: quick, date: ref }), { undo: 'Tarefa adicionada para hoje' });
    setQuick('');
  };

  return (
    <div className="anim-in">
      {/* Cabeçalho */}
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted first-letter:uppercase">{fmtLongDate(ref)}</p>
          <h1 className="mt-0.5 text-[1.9rem] leading-tight font-semibold tracking-tight text-ink md:text-[2.1rem]">{greeting()}!</h1>
          <p className="mt-1 text-[0.95rem] text-muted">{MESSAGES[new Date().getDate() % MESSAGES.length]}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/notificacoes" className="hidden h-11 items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-sunken md:inline-flex">
            <Bell className="size-4" aria-hidden /> Notificações
          </Link>
          <div className="rounded-2xl border border-line bg-surface px-4 py-1 shadow-softsm">
            <Switch checked={essential} onChange={(v) => setSettings({ essentialMode: v })} label="Só o essencial" />
          </div>
        </div>
      </header>

      {review.length > 0 && (
        <Notice tone="warn" icon={AlertCircle} className="mb-5">
          {review.map(({ m, s }) => (
            <div key={m.id}>
              <strong>{m.name}</strong>: {s.needsReview.length === 1 ? 'uma dose precisa' : `${s.needsReview.length} doses precisam`} de revisão.{' '}
              <Link className="font-medium underline" to={`/shoyo/medicamentos/${m.id}`}>Ver instruções e registrar</Link>
            </div>
          ))}
        </Notice>
      )}

      {/* Visão geral */}
      {!essential && (
        <section aria-label="Visão geral" className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <StatCard label="Concluídas hoje" value={doneToday} hint={todayList.length ? `de ${todayList.length} para hoje` : 'Nada planejado ainda'} icon={CheckCircle2} tone="ok" onClick={() => navigate('/tarefas?v=hoje')} />
          <StatCard label="Restantes hoje" value={remaining.length} hint={overdue.length ? `+ ${overdue.length} de dias anteriores` : 'Tudo em dia'} icon={CircleDashed} onClick={() => navigate('/tarefas?v=hoje')} />
          <StatCard label="Próximo compromisso" value={nextAppt ? nextAppt.task.title : '—'} hint={nextAppt ? `${relativeDayLabel(nextAppt.date!)}${nextAppt.task.time ? ' às ' + nextAppt.task.time : ''}` : 'Sem compromissos'} icon={CalendarClock} tone="info" onClick={() => navigate('/calendario')} />
          <StatCard label="Próximo medicamento" value={nextMed ? nextMed.s.next!.scheduledAt.slice(11) : '—'} hint={nextMed ? `${nextMed.m.name} · ${relativeDayLabel(nextMed.s.next!.scheduledAt.slice(0, 10))}` : 'Nenhum tratamento ativo'} icon={PawPrint} tone="accent" onClick={() => navigate(nextMed ? `/shoyo/medicamentos/${nextMed.m.id}` : '/shoyo')} />
          <StatCard label="Próximo pagamento" value={nextPay ? fmtMoney(nextPay.amount) : '—'} hint={nextPay ? `${nextPay.label} · ${relativeDayLabel(nextPay.date)}` : 'Nada a pagar'} icon={Wallet} tone="warn" onClick={() => navigate('/financeiro')} />
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          {/* O que preciso fazer hoje */}
          <Card>
            <CardHeader
              title={essential ? 'O mais importante hoje' : 'O que preciso fazer hoje'}
              subtitle={todayList.length ? `${doneToday} de ${todayList.length} concluídas` : undefined}
              action={
                todayList.length > 0 && (
                  <ProgressRing value={progress} size={42} label="Progresso de hoje">
                    {Math.round(progress * 100)}%
                  </ProgressRing>
                )
              }
            />
            <div className="px-2 pb-2">
              <TaskList items={shownToday} showDate={false} emptyText={essential ? 'Nenhum compromisso ou tarefa prioritária hoje.' : 'Nada para hoje. Quer adicionar algo?'} />
            </div>
            <form onSubmit={addQuick} className="flex gap-2 border-t border-line px-4 py-3">
              <Input value={quick} onChange={(e) => setQuick(e.target.value)} placeholder="Adicionar tarefa para hoje" aria-label="Nova tarefa para hoje" />
              <Button type="submit" variant="soft" icon={Plus} disabled={!quick.trim()}>
                <span className="hidden sm:inline">Adicionar</span>
              </Button>
            </form>
          </Card>

          {/* Para depois */}
          {!essential && (
            <Card>
              <CardHeader title="Para depois" subtitle="Algumas tarefas futuras e pendências, sem pressa." action={<Link to="/tarefas?v=proximos" className="text-sm font-medium text-accent-ink">Ver tudo</Link>} />
              <div className="px-2 pb-2">
                {overdue.length > 0 && (
                  <>
                    <p className="px-3 pt-1 pb-1 text-xs text-muted">Ainda pendentes de dias anteriores. Quer escolher uma nova data?</p>
                    <TaskList items={overdue.slice(0, 3)} compact />
                  </>
                )}
                <TaskList items={later} compact emptyText="Nada planejado para os próximos dias." />
              </div>
            </Card>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          {/* Próximos lembretes */}
          <Card>
            <CardHeader title="Próximos lembretes" icon={Clock} action={<Link to="/notificacoes" className="text-sm font-medium text-accent-ink">Central</Link>} />
            <div className="flex flex-col gap-3 px-4 pb-4">
              {upcoming.length === 0 && <p className="py-2 text-sm text-muted">Nenhum lembrete nos próximos dias.</p>}
              {upcoming.map((n) => (
                <BandCard
                  key={n.key}
                  band={SOURCE_LABEL[n.source]}
                  bandRight={timeUntil(n.eventAt, now)}
                  color={SOURCE_COLOR[n.source]}
                  onClick={() => navigate(n.source === 'medicamento' ? `${n.link}?dose=${n.med?.index}` : n.link)}
                >
                  <div className="font-medium text-ink">{n.title}</div>
                  <div className="mt-0.5 text-sm text-muted">{relativeDayLabel(n.eventAt.slice(0, 10))} às {n.eventAt.slice(11)}</div>
                  {n.source === 'medicamento' && (
                    <div className="mt-2">
                      <Tag tone="accent" icon={PawPrint}>Marcar como administrado</Tag>
                    </div>
                  )}
                </BandCard>
              ))}
            </div>
          </Card>

          {!essential && nextShow && (
            <Link to={`/shows/${nextShow.id}`} className="block overflow-hidden rounded-card border border-line bg-surface shadow-softsm transition-shadow hover:shadow-soft">
              <div className="flex items-center gap-4 p-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl text-white" style={{ background: nextShow.color ?? 'var(--accent-400)' }}>
                  <Ticket className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-muted">Próximo show</div>
                  <div className="truncate font-semibold text-ink">{nextShow.name}</div>
                  <div className="text-sm text-muted">{fmtDate(nextShow.date)}{nextShow.city ? ` · ${nextShow.city}` : ''}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold text-accent-ink">{countdownLabel(nextShow.date, ref)}</div>
                  <ChevronRight className="ml-auto size-4 text-muted" aria-hidden />
                </div>
              </div>
            </Link>
          )}

          {!essential && (
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <Sparkles className="size-5 text-accent-600" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-ink">Caixa de entrada</div>
                  <div className="text-xs text-muted">{data.notes.filter((n) => n.inbox).length} ideias e anotações para organizar depois</div>
                </div>
                <Button size="sm" variant="soft" onClick={() => openQuickAdd({ kind: 'nota' })}>Anotar</Button>
              </div>
            </Card>
          )}

          {essential && (
            <Card className="p-4">
              <div className="flex items-start gap-3">
                <Focus className="size-5 text-accent-600" aria-hidden />
                <p className="text-sm text-muted">Modo “Só o essencial” ativo: mostrando apenas compromissos, itens com horário e prioridades altas de hoje.</p>
              </div>
            </Card>
          )}
          {!essential && fin.overdueBills.length > 0 && (
            <Link to="/financeiro/contas" className={cn('flex items-center gap-3 rounded-2xl bg-warn-bg px-4 py-3 text-sm text-warn')}>
              <CreditCard className="size-4" aria-hidden />
              <span className="flex-1">{fin.overdueBills.length} {fin.overdueBills.length === 1 ? 'conta passou' : 'contas passaram'} do vencimento. Quer conferir?</span>
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>
      </div>
      {data.hasDemoData && (
        <p className="mt-8 text-center text-xs text-faint">
          Você está vendo dados de exemplo fictícios. Para começar do zero, acesse <Link to="/configuracoes" className="underline">Configurações</Link>.
        </p>
      )}
    </div>
  );
}
