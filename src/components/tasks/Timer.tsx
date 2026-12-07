import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Timer as TimerIcon } from 'lucide-react';
import { Button, ProgressRing } from '@/components/ui';
import { pad } from '@/domain/dates';

/** Temporizador opcional, silencioso (sem sons automáticos). */
export function FocusTimer({ minutes = 25, label }: { minutes?: number; label?: string }) {
  const [total, setTotal] = useState(minutes * 60);
  const [left, setLeft] = useState(minutes * 60);
  const [running, setRunning] = useState(false);
  const endAt = useRef<number>(0);

  useEffect(() => {
    if (!running) return;
    endAt.current = Date.now() + left * 1000;
    const id = window.setInterval(() => {
      const s = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) setRunning(false);
    }, 500);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const set = (m: number) => {
    setRunning(false);
    setTotal(m * 60);
    setLeft(m * 60);
  };

  return (
    <div className="flex items-center gap-4">
      <ProgressRing value={1 - left / total} size={64} stroke={6} label="Tempo decorrido">
        <TimerIcon className="size-4 text-accent-600" aria-hidden />
      </ProgressRing>
      <div className="min-w-0 flex-1">
        {label && <div className="truncate text-xs text-muted">{label}</div>}
        <div className="font-mono text-2xl font-semibold tabular-nums text-ink" aria-live="polite">
          {pad(Math.floor(left / 60))}:{pad(left % 60)}
        </div>
        {left === 0 && <div className="text-sm text-ok">Tempo concluído. Faça uma pausa, se quiser.</div>}
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Button size="sm" variant={running ? 'secondary' : 'primary'} icon={running ? Pause : Play} onClick={() => setRunning((r) => !r)} disabled={left === 0}>
            {running ? 'Pausar' : 'Iniciar'}
          </Button>
          <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => set(total / 60)} aria-label="Reiniciar" />
          {[10, 25, 45].map((m) => (
            <Button key={m} size="sm" variant="ghost" onClick={() => set(m)}>
              {m} min
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
