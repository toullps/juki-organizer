import { Cloud, CloudOff, CloudUpload, RefreshCw, TriangleAlert, Sparkles, Smartphone, FilePlus2 } from 'lucide-react';
import { useApp, type SyncStatus } from '@/state/store';
import { Button, Modal } from '@/components/ui';
import { cn } from '@/lib/cn';

export const SYNC_LABEL: Record<SyncStatus, string> = {
  local: 'Salvo neste aparelho',
  carregando: 'Carregando…',
  salvando: 'Salvando…',
  salvo: 'Salvo na nuvem',
  offline: 'Sem internet: salvo neste aparelho',
  conflito: 'Alterado em outro aparelho',
  erro: 'Não foi possível salvar na nuvem',
  'primeiro-acesso': 'Primeiro acesso',
};

function iconFor(s: SyncStatus) {
  if (s === 'salvando' || s === 'carregando') return CloudUpload;
  if (s === 'offline' || s === 'local') return CloudOff;
  if (s === 'conflito' || s === 'erro') return TriangleAlert;
  return Cloud;
}

/** Indicador pequeno do estado da sincronização. */
export function SyncBadge({ compact, className }: { compact?: boolean; className?: string }) {
  const { sync, syncNow } = useApp();
  if (!sync.enabled) return null;
  const Icon = iconFor(sync.status);
  const warn = sync.status === 'conflito' || sync.status === 'erro' || sync.status === 'offline';
  return (
    <button
      type="button"
      onClick={() => (sync.status === 'erro' || sync.status === 'offline') && syncNow()}
      title={SYNC_LABEL[sync.status]}
      aria-label={SYNC_LABEL[sync.status]}
      className={cn('flex items-center gap-2 rounded-xl text-xs', warn ? 'text-warn' : 'text-faint', compact ? 'size-10 justify-center' : 'h-9 px-3', className)}
    >
      <Icon className={cn('size-4 shrink-0', sync.status === 'salvando' && 'animate-pulse')} aria-hidden />
      {!compact && <span className="truncate">{SYNC_LABEL[sync.status]}</span>}
    </button>
  );
}

/** Diálogos de primeiro acesso e de conflito entre aparelhos. */
export function SyncDialogs() {
  const { sync, chooseStart, resolveConflict } = useApp();
  const fr = sync.firstRun;
  return (
    <>
      <Modal open={!!fr} onClose={() => undefined} title="Bem-vinda ao juki!" description="Sua conta ainda está vazia na nuvem. Como você quer começar?" size="sm">
        <div className="flex flex-col gap-2.5">
          <Choice icon={FilePlus2} title="Começar do zero" text="Conta limpa, sem exemplos." onClick={() => chooseStart('vazio')} primary />
          {fr?.hasLocal && !fr.localIsDemo && (
            <Choice icon={Smartphone} title="Levar o que está neste aparelho" text="Envia para a conta tudo que você já cadastrou aqui." onClick={() => chooseStart('este-aparelho')} />
          )}
          <Choice icon={Sparkles} title="Começar com exemplos" text="Dados fictícios para explorar. Dá para apagar depois em Configurações." onClick={() => chooseStart('exemplos')} />
        </div>
      </Modal>
      <Modal
        open={sync.status === 'conflito'}
        onClose={() => undefined}
        title="Seus dados mudaram em outro aparelho"
        description="Este aparelho e a nuvem têm versões diferentes. Escolha qual manter. A outra versão será substituída."
        size="sm"
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button onClick={() => resolveConflict('este-aparelho')}>Manter a deste aparelho</Button>
            <Button variant="primary" icon={RefreshCw} onClick={() => resolveConflict('nuvem')}>Usar a da nuvem</Button>
          </div>
        }
      >
        <p className="text-sm text-muted">Na dúvida, use a da nuvem: ela tem o que você salvou por último no outro aparelho. As mudanças feitas aqui enquanto estava sem sincronizar serão perdidas.</p>
      </Modal>
    </>
  );
}

function Choice({ icon: Icon, title, text, onClick, primary }: { icon: typeof Cloud; title: string; text: string; onClick: () => void; primary?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cn('flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors', primary ? 'border-accent-200 bg-accent-50 hover:bg-accent-100' : 'border-line hover:bg-sunken')}>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface text-accent-ink shadow-softsm"><Icon className="size-4" aria-hidden /></span>
      <span>
        <span className="block font-medium text-ink">{title}</span>
        <span className="block text-sm text-muted">{text}</span>
      </span>
    </button>
  );
}
