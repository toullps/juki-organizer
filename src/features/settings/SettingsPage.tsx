import { useEffect, useRef, useState } from 'react';
import { Download, HardDrive, Moon, Palette, RotateCcw, Settings as SettingsIcon, Smartphone, Sun, SunMoon, Trash2, Upload, CalendarDays, Bell, Type } from 'lucide-react';
import type { Settings } from '@/types';
import { useApp } from '@/state/store';
import { Button, Card, CardHeader, Field, Input, Notice, PageHeader, Segmented, Select, Switch, confirmAction } from '@/components/ui';
import { NotificationSetup } from '@/features/notifications/NotificationsPage';
import { buildBackup, downloadJSON, parseBackup, restoreFiles } from '@/services/backup';
import { fileRepo, dataRepo } from '@/services';
import { emptyData, seedData } from '@/data/seed';
import { offsetLabel } from '@/domain/notifications';
import { fmtSize } from '@/services/files';
import { isIOS, isStandalone } from '@/services/notifier';
import { today } from '@/domain/dates';
import { AccountCard } from '@/features/auth/AccountCard';
import { cn } from '@/lib/cn';

const ACCENTS: { value: Settings['accent']; label: string; color: string }[] = [
  { value: 'rosa', label: 'Rosa', color: '#D98EAE' },
  { value: 'lavanda', label: 'Lavanda', color: '#A68ED9' },
  { value: 'salvia', label: 'Sálvia', color: '#86B897' },
  { value: 'azul', label: 'Azul', color: '#8AA7D6' },
  { value: 'pessego', label: 'Pêssego', color: '#E39A78' },
];

interface BIPEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

export default function SettingsPage() {
  const { data, settings, setSettings, replaceData, notify, sync } = useApp();
  const fileInput = useRef<HTMLInputElement>(null);
  const [withFiles, setWithFiles] = useState(true);
  const [usage, setUsage] = useState<string>();
  const [installEvt, setInstallEvt] = useState<BIPEvent | null>(null);
  const n = settings.notifications;
  const setN = (p: Partial<Settings['notifications']>) => setSettings((s) => ({ ...s, notifications: { ...s.notifications, ...p } }));

  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => setUsage(`${fmtSize(e.usage ?? 0)} usados neste navegador`)).catch(() => undefined);
    const h = (e: Event) => { e.preventDefault(); setInstallEvt(e as BIPEvent); };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);

  const exportBackup = async () => {
    const b = await buildBackup(data, settings, withFiles);
    downloadJSON(b, `backup-organizador-${today()}.json`);
    notify('Backup exportado', 'ok');
  };

  const importBackup = async (file?: File) => {
    if (!file) return;
    try {
      const b = parseBackup(await file.text());
      const ok = await confirmAction({ title: 'Restaurar este backup?', text: `Os dados atuais deste navegador serão substituídos pelos do backup de ${new Date(b.exportedAt).toLocaleDateString('pt-BR')}. Exporte um backup atual antes, se quiser guardar.`, confirmLabel: 'Restaurar', danger: true });
      if (!ok) return;
      const nFiles = await restoreFiles(b.files);
      replaceData(b.data);
      setSettings(b.settings);
      notify(`Backup restaurado${nFiles ? ` com ${nFiles} arquivo(s)` : ''}.`, 'ok');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Não foi possível ler o backup.', 'erro');
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const chip = (on: boolean) => cn('h-9 rounded-xl border px-3 text-sm font-medium', on ? 'border-transparent bg-accent-50 text-accent-ink' : 'border-line text-muted hover:text-ink');

  return (
    <div className="anim-in">
      <PageHeader title="Configurações" icon={SettingsIcon} subtitle="Personalize a aparência, os avisos e seus dados." />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader title="Aparência e conforto" icon={Palette} />
          <div className="flex flex-col gap-5 px-5 pb-5">
            <Field group label="Tema">
              <Segmented value={settings.theme} onChange={(v) => setSettings({ theme: v })} options={[{ value: 'claro', label: 'Claro', icon: Sun }, { value: 'escuro', label: 'Escuro', icon: Moon }, { value: 'sistema', label: 'Automático', icon: SunMoon }]} />
            </Field>
            <Field group label="Cor de destaque">
              <div className="flex flex-wrap gap-2">
                {ACCENTS.map((a) => (
                  <button key={a.value} type="button" aria-pressed={settings.accent === a.value} onClick={() => setSettings({ accent: a.value })} className={chip(settings.accent === a.value)}>
                    <span className="mr-1.5 inline-block size-3 rounded-full align-middle" style={{ background: a.color }} />{a.label}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Tamanho do texto" hint="Aumenta ou diminui todo o aplicativo.">
              <div className="flex items-center gap-3">
                <Type className="size-4 text-muted" />
                <input type="range" min={0.9} max={1.3} step={0.05} value={settings.fontScale} onChange={(e) => setSettings({ fontScale: Number(e.target.value) })} className="flex-1 accent-[var(--primary)]" aria-label="Tamanho do texto" />
                <span className="w-12 text-right text-sm text-muted tabular-nums">{Math.round(settings.fontScale * 100)}%</span>
              </div>
            </Field>
            <Switch checked={settings.reduceMotion} onChange={(v) => setSettings({ reduceMotion: v })} label="Desativar animações" description="Remove transições e movimentos da interface." />
            <Switch checked={settings.essentialMode} onChange={(v) => setSettings({ essentialMode: v })} label="Modo “Só o essencial”" description="O Meu dia mostra só compromissos e prioridades." />
            <p className="text-xs text-muted">O app não toca sons automaticamente e não usa elementos piscando.</p>
          </div>
        </Card>

        <div className="flex flex-col gap-5">
          <NotificationSetup />
          <Card>
            <CardHeader title="Preferências de lembretes" icon={Bell} />
            <div className="flex flex-col gap-4 px-5 pb-5">
              <Field group label="Antecedência padrão para compromissos">
                <div className="flex flex-wrap gap-1.5">
                  {[0, 5, 15, 30, 60, 1440].map((o) => (
                    <button key={o} type="button" aria-pressed={n.defaultOffsets.includes(o)} onClick={() => setN({ defaultOffsets: n.defaultOffsets.includes(o) ? n.defaultOffsets.filter((x) => x !== o) : [...n.defaultOffsets, o].sort((a, b) => a - b) })} className={chip(n.defaultOffsets.includes(o))}>{offsetLabel(o)}</button>
                  ))}
                </div>
              </Field>
              <Field label="Repetir aviso não confirmado (padrão)">
                <Select value={n.repeatMinutes} onChange={(e) => setN({ repeatMinutes: Number(e.target.value) })}>
                  <option value={0}>Não repetir</option><option value={5}>Depois de 5 minutos</option><option value={10}>Depois de 10 minutos</option><option value={15}>Depois de 15 minutos</option><option value={30}>Depois de 30 minutos</option>
                </Select>
              </Field>
              <Switch checked={n.quietEnabled} onChange={(v) => setN({ quietEnabled: v })} label="Horário de silêncio" description="Sem notificações do sistema nesse período (avisos urgentes continuam)." />
              {n.quietEnabled && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Início"><Input type="time" value={n.quietStart} onChange={(e) => setN({ quietStart: e.target.value })} /></Field>
                  <Field label="Fim"><Input type="time" value={n.quietEnd} onChange={(e) => setN({ quietEnd: e.target.value })} /></Field>
                </div>
              )}
              {n.quietEnabled && <Switch checked={n.medsIgnoreQuiet} onChange={(v) => setN({ medsIgnoreQuiet: v })} label="Medicamentos avisam mesmo no silêncio" />}
            </div>
          </Card>
        </div>

        <Card>
          <CardHeader title="Calendário" icon={CalendarDays} />
          <div className="flex flex-col gap-4 px-5 pb-5">
            <Field group label="Primeiro dia da semana"><Segmented value={String(settings.weekStartsOn) as '0' | '1'} onChange={(v) => setSettings({ weekStartsOn: Number(v) as 0 | 1 })} options={[{ value: '0', label: 'Domingo' }, { value: '1', label: 'Segunda-feira' }]} /></Field>
            <Field group label="Visualização padrão"><Segmented value={settings.calendarView} onChange={(v) => setSettings({ calendarView: v })} options={[{ value: 'dia', label: 'Dia' }, { value: 'semana', label: 'Semana' }, { value: 'mes', label: 'Mês' }]} /></Field>
          </div>
        </Card>

        {sync.enabled && <AccountCard />}

        <Card>
          <CardHeader title="Seus dados" icon={HardDrive} subtitle={usage} />
          <div className="flex flex-col gap-4 px-5 pb-5">
            {sync.enabled ? (
              <Notice tone="info">Seus dados ficam na sua conta e também neste aparelho, para abrir sem internet. O backup em JSON é uma cópia extra, guardada por você.</Notice>
            ) : (
              <Notice tone="info">Tudo fica salvo apenas neste navegador (IndexedDB). Use o backup para levar seus dados para outro aparelho.</Notice>
            )}
            <Switch checked={withFiles} onChange={setWithFiles} label="Incluir arquivos no backup" description="Deixa o arquivo maior, mas leva PDFs e imagens junto." />
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" icon={Download} onClick={exportBackup}>Exportar backup (JSON)</Button>
              <input ref={fileInput} type="file" accept="application/json,.json" className="hidden" onChange={(e) => importBackup(e.target.files?.[0])} />
              <Button icon={Upload} onClick={() => fileInput.current?.click()}>Importar backup</Button>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              <Button variant="ghost" icon={RotateCcw} onClick={async () => { if (await confirmAction({ title: 'Restaurar os dados de exemplo?', text: 'Seus dados atuais serão substituídos pelos exemplos fictícios.', confirmLabel: 'Restaurar exemplos', danger: true })) { replaceData(seedData()); notify('Dados de exemplo restaurados', 'ok'); } }}>Restaurar exemplos</Button>
              <Button variant="danger" icon={Trash2} onClick={async () => {
                if (!(await confirmAction({ title: 'Começar do zero?', text: sync.enabled ? 'Todos os dados e arquivos da sua conta serão apagados, em todos os aparelhos, inclusive os exemplos. Faça um backup antes, se quiser guardar algo.' : 'Todos os dados e arquivos deste navegador serão apagados, inclusive os exemplos. Faça um backup antes, se quiser guardar algo.', confirmLabel: 'Apagar tudo', danger: true }))) return;
                await fileRepo.clear().catch(() => undefined);
                await dataRepo.clear().catch(() => undefined);
                replaceData(emptyData());
                notify('Tudo limpo. Bom começo!', 'ok');
              }}>Apagar tudo e começar do zero</Button>
            </div>
            {data.hasDemoData && <p className="text-xs text-muted">Os dados atuais incluem exemplos fictícios (marcados com “exemplo”).</p>}
          </div>
        </Card>

        <Card>
          <CardHeader title="Instalar o aplicativo" icon={Smartphone} />
          <div className="flex flex-col gap-3 px-5 pb-5 text-sm text-muted">
            {isStandalone() ? <p>O app já está instalado neste dispositivo.</p> : installEvt ? (
              <Button variant="primary" className="self-start" onClick={async () => { await installEvt.prompt(); setInstallEvt(null); }}>Instalar agora</Button>
            ) : isIOS() ? (
              <p>No iPhone ou iPad: abra no Safari, toque em Compartilhar e escolha “Adicionar à Tela de Início”.</p>
            ) : (
              <p>Use a opção “Instalar app” ou “Adicionar à tela inicial” do seu navegador. Depois de instalado, o app abre em tela cheia e funciona sem internet.</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
