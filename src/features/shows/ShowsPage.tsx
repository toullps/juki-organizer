import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BedDouble, CalendarDays, CheckSquare, List, MapPin, Plane, Plus, Ticket, Wallet } from 'lucide-react';
import type { ISODate, ShowEvent } from '@/types';
import { useApp } from '@/state/store';
import { addEvent } from '@/state/actions';
import { Button, Card, Empty, Field, Input, Modal, PageHeader, Segmented, Switch, Tag } from '@/components/ui';
import { CalendarView, buildCalendarItems } from '@/components/calendar/Calendar';
import { LODGING_FREE, LODGING_STATUS_LABEL, TICKET_STATUS_LABEL, eventBudget, eventUpcomingPayments, planningStatus } from '@/domain/events';
import { countdownLabel, diffDays, fmtDate, fmtLongDate, relativeDayLabel, today } from '@/domain/dates';
import { fmtMoney } from '@/domain/finance';
import { fileURL } from '@/services/files';
import { cn } from '@/lib/cn';

type Filter = 'proximos' | 'viagens' | 'comprados' | 'sem_ingresso' | 'concluidos' | 'cancelados';

export function usePoster(id?: string) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let u: string | undefined;
    if (id) fileURL(id).then((x) => { u = x; setUrl(x); });
    else setUrl(undefined);
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [id]);
  return url;
}

export function NewEventModal({ onClose }: { onClose: () => void }) {
  const { update } = useApp();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [trip, setTrip] = useState(false);
  return (
    <Modal open onClose={onClose} title="Novo show ou evento" description="Só o nome e a data. O resto você completa aos poucos."
      footer={<Button variant="primary" disabled={!name.trim() || !date} onClick={() => { let id = ''; update((d) => { id = addEvent(d, name, date, trip).id; }, { toast: 'Evento criado com um checklist inicial' }); onClose(); navigate(`/shows/${id}`); }}>Criar evento</Button>}>
      <div className="flex flex-col gap-4">
        <Field label="Nome do evento"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Show da banda favorita" /></Field>
        <Field label="Data do evento"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Switch checked={trip} onChange={setTrip} label="Vai precisar viajar?" description="Adiciona viagem, hospedagem e checklist de viagem." />
      </div>
    </Modal>
  );
}

function EventCard({ ev }: { ev: ShowEvent }) {
  const poster = usePoster(ev.posterFileId);
  const ref = today();
  const ps = planningStatus(ev);
  const days = diffDays(ev.date, ref);
  return (
    <Link to={`/shows/${ev.id}`} className="group flex flex-col overflow-hidden rounded-card border border-line bg-surface shadow-softsm transition-shadow hover:shadow-soft">
      <div className="relative h-32 overflow-hidden" style={{ background: `linear-gradient(135deg, ${ev.color ?? '#D98EAE'}, color-mix(in oklab, ${ev.color ?? '#D98EAE'} 55%, #28232b))` }}>
        {poster && <img src={poster} alt="" className="absolute inset-0 size-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent" />
        <div className="absolute bottom-3 left-4 text-white">
          <div className="text-xs opacity-90">{fmtLongDate(ev.date)}</div>
          <div className="text-lg leading-tight font-semibold">{ev.name}</div>
        </div>
        {ev.status === 'ativo' && days >= 0 && <span className="absolute top-3 right-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-[#8f4a6b]">{countdownLabel(ev.date, ref)}</span>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        {ev.artist && <div className="text-sm text-ink">{ev.artist}</div>}
        {(ev.city || ev.venue) && <div className="flex items-center gap-1.5 text-sm text-muted"><MapPin className="size-3.5" />{[ev.venue, ev.city].filter(Boolean).join(' · ')}</div>}
        <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
          <Tag tone={ev.ticket.status === 'comprado' ? 'ok' : ev.ticket.status === 'cancelado' || ev.ticket.status === 'reembolsado' ? 'neutral' : 'warn'} icon={Ticket}>{TICKET_STATUS_LABEL[ev.ticket.status]}</Tag>
          <Tag tone={ps.tone === 'ok' ? 'ok' : ps.tone === 'atencao' ? 'accent' : 'neutral'}>{ps.label}</Tag>
          {ev.hasTrip && <Tag tone="info" icon={Plane}>Viagem</Tag>}
          {ev.demo && <Tag tone="info">exemplo</Tag>}
        </div>
      </div>
    </Link>
  );
}

export default function ShowsPage() {
  const { data, settings } = useApp();
  const navigate = useNavigate();
  const ref = today();
  const [filter, setFilter] = useState<Filter>('proximos');
  const [mode, setMode] = useState<'lista' | 'calendario'>('lista');
  const [create, setCreate] = useState(false);

  const events = useMemo(() => {
    const all = [...data.events].sort((a, b) => a.date.localeCompare(b.date));
    switch (filter) {
      case 'proximos': return all.filter((e) => e.status === 'ativo');
      case 'viagens': return all.filter((e) => e.status === 'ativo' && e.hasTrip);
      case 'comprados': return all.filter((e) => e.status === 'ativo' && e.ticket.status === 'comprado');
      case 'sem_ingresso': return all.filter((e) => e.status === 'ativo' && ['nao_comprado', 'planejado', 'aguardando_pagamento'].includes(e.ticket.status));
      case 'concluidos': return all.filter((e) => e.status === 'concluido').reverse();
      case 'cancelados': return all.filter((e) => e.status === 'cancelado');
    }
  }, [data.events, filter]);

  const next = data.events.filter((e) => e.status === 'ativo' && e.date >= ref).sort((a, b) => a.date.localeCompare(b.date))[0];
  const nextPrep = next?.checklist.filter((c) => !c.done).sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'))[0];
  const nextPay = next ? eventUpcomingPayments(next, data, ref).filter((p) => p.date >= ref)[0] : undefined;
  const getItems = useCallback((from: ISODate, to: ISODate) => buildCalendarItems(data, from, to, { sources: ['shows'] }), [data]);
  const poster = usePoster(next?.posterFileId);

  return (
    <div className="anim-in">
      <PageHeader title="Shows & Viagens" icon={Ticket} subtitle="Do anúncio do show até a volta para casa." actions={<Button variant="primary" icon={Plus} onClick={() => setCreate(true)}>Novo evento</Button>} />

      {next && (
        <Card className="mb-6 overflow-hidden">
          <div className="grid md:grid-cols-[280px_minmax(0,1fr)]">
            <div className="relative min-h-40" style={{ background: `linear-gradient(135deg, ${next.color ?? '#D98EAE'}, color-mix(in oklab, ${next.color ?? '#D98EAE'} 50%, #28232b))` }}>
              {poster && <img src={poster} alt="" className="absolute inset-0 size-full object-cover" />}
              <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/50 to-transparent p-5 text-white">
                <div className="text-xs tracking-wide uppercase opacity-90">Próximo evento</div>
                <div className="text-4xl font-semibold">{diffDays(next.date, ref) <= 1 ? countdownLabel(next.date, ref) : diffDays(next.date, ref)}</div>
                {diffDays(next.date, ref) > 1 && <div className="text-sm opacity-90">dias para o show</div>}
              </div>
            </div>
            <div className="flex flex-col gap-4 p-5">
              <div>
                <Link to={`/shows/${next.id}`} className="text-xl font-semibold text-ink hover:underline">{next.name}</Link>
                <div className="text-sm text-muted">{fmtLongDate(next.date)}{next.city ? ` · ${next.city}` : ''}</div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex items-start gap-2.5"><CheckSquare className="mt-0.5 size-4 text-accent-600" /><div><div className="text-xs text-muted">Próxima tarefa de preparação</div><div className="text-sm text-ink">{nextPrep ? `${nextPrep.text}${nextPrep.date ? ` · ${relativeDayLabel(nextPrep.date)}` : ''}` : 'Checklist completo'}</div></div></div>
                <div className="flex items-start gap-2.5"><Wallet className="mt-0.5 size-4 text-accent-600" /><div><div className="text-xs text-muted">Próximo pagamento</div><div className="text-sm text-ink">{nextPay ? `${fmtMoney(nextPay.amount)} · ${fmtDate(nextPay.date)}` : 'Nada a pagar'}</div></div></div>
                <div className="flex items-start gap-2.5"><Ticket className="mt-0.5 size-4 text-accent-600" /><div><div className="text-xs text-muted">Ingresso</div><div className="text-sm text-ink">{TICKET_STATUS_LABEL[next.ticket.status]}</div></div></div>
                <div className="flex items-start gap-2.5"><BedDouble className="mt-0.5 size-4 text-accent-600" /><div><div className="text-xs text-muted">Hospedagem</div><div className="text-sm text-ink">{next.hasTrip ? LODGING_STATUS_LABEL[next.lodging.status] : 'Sem viagem'}{next.hasTrip && LODGING_FREE.has(next.lodging.status) ? ' · sem custo' : ''}</div></div></div>
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={filter} onChange={setFilter} options={[{ value: 'proximos', label: 'Próximos shows' }, { value: 'viagens', label: 'Viagens planejadas' }, { value: 'comprados', label: 'Ingressos comprados' }, { value: 'sem_ingresso', label: 'Sem ingresso' }, { value: 'concluidos', label: 'Concluídos' }, { value: 'cancelados', label: 'Cancelados' }]} />
        <Segmented size="sm" value={mode} onChange={setMode} options={[{ value: 'lista', label: 'Lista', icon: List }, { value: 'calendario', label: 'Calendário', icon: CalendarDays }]} />
      </div>

      {mode === 'calendario' ? (
        <CalendarView getItems={getItems} onItem={(i) => i.link && navigate(i.link)} initialMode="mes" weekStartsOn={settings.weekStartsOn} />
      ) : events.length === 0 ? (
        <Card><Empty icon={Ticket} title="Nenhum evento aqui" text={filter === 'proximos' ? 'Cadastre um show com o nome e a data. O resto você completa depois.' : undefined} action={filter === 'proximos' ? <Button variant="soft" icon={Plus} onClick={() => setCreate(true)}>Novo evento</Button> : undefined} /></Card>
      ) : filter === 'concluidos' ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">Histórico de experiências: compare o orçamento previsto com o valor final.</p>
          {events.map((ev) => {
            const b = eventBudget(ev, data, ref);
            return (
              <Link key={ev.id} to={`/shows/${ev.id}`} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-surface p-4 shadow-softsm hover:shadow-soft">
                <span className="size-10 shrink-0 rounded-xl" style={{ background: ev.color ?? '#D98EAE' }} />
                <div className="min-w-0 flex-1"><div className="font-medium text-ink">{ev.name}</div><div className="text-xs text-muted">{fmtDate(ev.date)}{ev.city ? ` · ${ev.city}` : ''}{ev.venue ? ` · ${ev.venue}` : ''}</div></div>
                <div className="text-right text-sm"><div className="text-muted">Previsto {fmtMoney(b.planned)}</div><div className="font-semibold text-ink">Gasto final {fmtMoney(b.spent)}</div></div>
                <Tag tone={b.difference >= 0 ? 'ok' : 'warn'}>{b.difference >= 0 ? `${fmtMoney(b.difference)} abaixo` : `${fmtMoney(-b.difference)} acima`}</Tag>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className={cn('grid gap-4 sm:grid-cols-2 xl:grid-cols-3')}>{events.map((ev) => <EventCard key={ev.id} ev={ev} />)}</div>
      )}
      {create && <NewEventModal onClose={() => setCreate(false)} />}
    </div>
  );
}
