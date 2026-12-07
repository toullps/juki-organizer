import { useState } from 'react';
import { CalendarArrowUp, CalendarDays, CalendarOff, Sun, XCircle } from 'lucide-react';
import { Button, Input, Modal } from '@/components/ui';
import { useUI } from '@/state/ui';
import { useApp } from '@/state/store';
import { cancelInstance, rescheduleInstance } from '@/state/actions';
import { addDays, fmtDate, today } from '@/domain/dates';

export function RescheduleSheet() {
  const { reschedule: inst, closeReschedule } = useUI();
  const { update } = useApp();
  const [custom, setCustom] = useState('');
  if (!inst) return null;
  const t = inst.task;
  const isRoutine = !!(t.recurrence && inst.occurrence);

  const apply = (date: string | undefined, label: string) => {
    update((d) => rescheduleInstance(d, t.id, inst.occurrence, date), { undo: label });
    setCustom('');
    closeReschedule();
  };

  const Option = ({ icon: Icon, title, hint, onClick, danger }: { icon: typeof Sun; title: string; hint?: string; onClick: () => void; danger?: boolean }) => (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl border border-line px-4 py-3 text-left transition-colors hover:bg-sunken">
      <span className={danger ? 'text-danger' : 'text-accent-600'}>
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className={danger ? 'block font-medium text-danger' : 'block font-medium text-ink'}>{title}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </button>
  );

  return (
    <Modal open onClose={closeReschedule} title="Reorganizar" description={`“${t.title}” ainda está pendente. Quer escolher uma nova data?`} size="sm">
      <div className="flex flex-col gap-2 pb-2">
        <Option icon={Sun} title="Fazer hoje" hint={fmtDate(today())} onClick={() => apply(today(), 'Movida para hoje')} />
        <Option icon={CalendarArrowUp} title="Deixar para amanhã" hint={fmtDate(addDays(today(), 1))} onClick={() => apply(addDays(today(), 1), 'Movida para amanhã')} />
        <div className="rounded-2xl border border-line px-4 py-3">
          <div className="mb-2 flex items-center gap-3">
            <CalendarDays className="size-5 text-accent-600" aria-hidden />
            <span className="font-medium text-ink">Escolher outra data</span>
          </div>
          <div className="flex gap-2">
            <Input type="date" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Nova data" />
            <Button variant="primary" disabled={!custom} onClick={() => apply(custom, `Reagendada para ${fmtDate(custom)}`)}>
              Mover
            </Button>
          </div>
        </div>
        {!isRoutine && <Option icon={CalendarOff} title="Manter sem data" hint="Fica guardada na lista “Sem data”" onClick={() => apply(undefined, 'Tarefa mantida sem data')} />}
        <Option
          icon={XCircle}
          danger
          title={isRoutine ? 'Pular esta ocorrência' : 'Cancelar tarefa'}
          hint={isRoutine ? 'A rotina continua normalmente nas próximas datas' : 'Ela continua no histórico e pode ser reaberta'}
          onClick={() => {
            update((d) => cancelInstance(d, t.id, inst.occurrence), { undo: isRoutine ? 'Ocorrência pulada' : 'Tarefa cancelada' });
            closeReschedule();
          }}
        />
      </div>
    </Modal>
  );
}
