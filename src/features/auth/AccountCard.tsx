import { useState } from 'react';
import { LogOut, RefreshCw, UserRound } from 'lucide-react';
import { useApp } from '@/state/store';
import { Button, Card, CardHeader, KeyValue, confirmAction } from '@/components/ui';
import { supabase } from '@/services/supabase';
import { dataRepo } from '@/services';
import { LocalFileRepository } from '@/services/localRepository';
import { readMeta, writeMeta } from '@/services/cloud';
import { clearPendingUploads } from '@/services/cloudFiles';
import { SYNC_LABEL } from './SyncUI';

export function AccountCard() {
  const { sync, syncNow } = useApp();
  const [busy, setBusy] = useState(false);
  const last = sync.lastSyncedAt ? new Date(sync.lastSyncedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';

  async function signOut() {
    setBusy(true);
    await syncNow().catch(() => undefined);
    const unsynced = readMeta()?.dirty || (localStorage.getItem('juki:pendingUploads') ?? '[]').length > 2;
    const ok = await confirmAction({
      title: 'Sair da conta?',
      text: unsynced
        ? 'Há mudanças que ainda não foram para a nuvem (sem internet?). Se sair agora, elas serão perdidas. Os dados deste aparelho serão apagados; os da conta continuam salvos.'
        : 'Os dados guardados neste aparelho serão apagados. Tudo continua salvo na sua conta e volta quando você entrar de novo.',
      confirmLabel: 'Sair',
      danger: !!unsynced,
    });
    if (!ok) { setBusy(false); return; }
    await dataRepo.clear().catch(() => undefined);
    await new LocalFileRepository().clear().catch(() => undefined);
    writeMeta(null);
    clearPendingUploads();
    await supabase?.auth.signOut().catch(() => undefined);
  }

  return (
    <Card>
      <CardHeader title="Conta" icon={UserRound} subtitle="Sincroniza entre celular, iPad e computador" />
      <div className="flex flex-col gap-4 px-5 pb-5">
        <dl className="grid gap-x-4 sm:grid-cols-3">
          <KeyValue label="E-mail">{sync.email ?? '—'}</KeyValue>
          <KeyValue label="Situação">{SYNC_LABEL[sync.status]}</KeyValue>
          <KeyValue label="Última sincronização">{last}</KeyValue>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button icon={RefreshCw} onClick={() => syncNow()}>Sincronizar agora</Button>
          <Button variant="ghost" icon={LogOut} disabled={busy} onClick={signOut}>Sair da conta</Button>
        </div>
      </div>
    </Card>
  );
}
