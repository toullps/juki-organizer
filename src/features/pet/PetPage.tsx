import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, Bell, Bug, Calendar, Check, ClipboardList, FileText, HeartPulse, LayoutDashboard, Microscope, PawPrint, Pencil, Pill, Plus, Shield, Stethoscope, Syringe, Trash2, User } from 'lucide-react';
import type { Exam, PetProfile, Preventive, PreventiveType, VetVisit } from '@/types';
import { useApp } from '@/state/store';
import { Button, Card, CardHeader, Empty, Field, IconButton, Input, Modal, Notice, PageHeader, ProgressBar, Select, Switch, Tabs, Tag, Textarea, confirmAction, BandCard } from '@/components/ui';
import { Attachments, FileRow, UploadButton } from '@/components/files/Attachments';
import { MedicationForm } from './MedicationForm';
import { DoseDialog } from './MedicationDetail';
import { summarize, describeSchedule, type DoseSlotView } from '@/domain/medication';
import { diffDays, fmtDate, fmtDateTime, relativeDayLabel, timeUntil, today } from '@/domain/dates';
import { fileURL } from '@/services/files';
import { useNow } from '@/lib/hooks';
import { uid } from '@/lib/id';
import type { Medication } from '@/types';

type Tab = 'geral' | 'medicamentos' | 'consultas' | 'preventivos' | 'exames' | 'perfil';
const PREV_LABEL: Record<PreventiveType, string> = { vacina: 'Vacinas', vermifugo: 'Vermífugos', antipulgas: 'Antipulgas', outro: 'Outros cuidados' };
const PREV_ICON: Record<PreventiveType, typeof Syringe> = { vacina: Syringe, vermifugo: Bug, antipulgas: Shield, outro: HeartPulse };

function usePhoto(id?: string) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let u: string | undefined;
    if (id) fileURL(id).then((x) => { u = x; setUrl(x); });
    else setUrl(undefined);
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [id]);
  return url;
}

function age(birth?: string) {
  if (!birth) return undefined;
  const days = diffDays(today(), birth);
  const y = Math.floor(days / 365.25);
  const m = Math.floor((days % 365.25) / 30.44);
  return y > 0 ? `${y} ${y === 1 ? 'ano' : 'anos'}${m ? ` e ${m} ${m === 1 ? 'mês' : 'meses'}` : ''}` : `${m} ${m === 1 ? 'mês' : 'meses'}`;
}

// ---------- Formulários ----------
function VisitForm({ initial, onClose }: { initial?: VetVisit; onClose: () => void }) {
  const { update } = useApp();
  const [v, setV] = useState<VetVisit>(initial ?? { id: uid(), date: today(), reason: '', returnReminder: true });
  const set = (p: Partial<VetVisit>) => setV((x) => ({ ...x, ...p }));
  return (
    <Modal open onClose={onClose} title={initial ? 'Editar consulta' : 'Nova consulta'} footer={<Button variant="primary" disabled={!v.reason.trim() || !v.date} onClick={() => { update((d) => { const i = d.visits.findIndex((x) => x.id === v.id); if (i >= 0) d.visits[i] = v; else d.visits.push(v); }, { toast: 'Consulta salva' }); onClose(); }}>Salvar</Button>}>
      <div className="flex flex-col gap-4">
        <Field label="Motivo"><Input value={v.reason} onChange={(e) => set({ reason: e.target.value })} placeholder="Ex.: Retorno, vacina, check-up" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data"><Input type="date" value={v.date} onChange={(e) => set({ date: e.target.value })} /></Field>
          <Field label="Horário" optional><Input type="time" value={v.time ?? ''} onChange={(e) => set({ time: e.target.value || undefined })} /></Field>
          <Field label="Clínica" optional><Input value={v.clinic ?? ''} onChange={(e) => set({ clinic: e.target.value || undefined })} /></Field>
          <Field label="Veterinário(a)" optional><Input value={v.vet ?? ''} onChange={(e) => set({ vet: e.target.value || undefined })} /></Field>
        </div>
        <Field label="Observações" optional><Textarea value={v.notes ?? ''} onChange={(e) => set({ notes: e.target.value || undefined })} /></Field>
        <Field label="Próximo retorno" optional><Input type="date" value={v.returnDate ?? ''} onChange={(e) => set({ returnDate: e.target.value || undefined })} /></Field>
        {v.returnDate && <Switch checked={!!v.returnReminder} onChange={(x) => set({ returnReminder: x })} label="Criar lembrete de retorno" description="Aviso um dia antes do retorno." />}
      </div>
    </Modal>
  );
}

function PreventiveForm({ initial, type, onClose }: { initial?: Preventive; type?: PreventiveType; onClose: () => void }) {
  const { update } = useApp();
  const [p, setP] = useState<Preventive>(initial ?? { id: uid(), type: type ?? 'vacina', name: '', appliedDate: today() });
  const set = (x: Partial<Preventive>) => setP((y) => ({ ...y, ...x }));
  return (
    <Modal open onClose={onClose} title={initial ? 'Editar registro' : 'Registrar aplicação'} footer={<Button variant="primary" disabled={!p.name.trim()} onClick={() => { update((d) => { const i = d.preventives.findIndex((x) => x.id === p.id); if (i >= 0) d.preventives[i] = p; else d.preventives.push(p); }, { toast: 'Registro salvo' }); onClose(); }}>Salvar</Button>}>
      <div className="flex flex-col gap-4">
        <Field label="Tipo"><Select value={p.type} onChange={(e) => set({ type: e.target.value as PreventiveType })}>{Object.entries(PREV_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Nome"><Input value={p.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ex.: V10, Antirrábica" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data de aplicação"><Input type="date" value={p.appliedDate} onChange={(e) => set({ appliedDate: e.target.value })} /></Field>
          <Field label="Próxima data prevista" optional><Input type="date" value={p.nextDate ?? ''} onChange={(e) => set({ nextDate: e.target.value || undefined })} /></Field>
        </div>
        <p className="text-xs text-muted">A periodicidade é definida por você, de acordo com a orientação veterinária.</p>
        <Field label="Observações" optional><Textarea value={p.notes ?? ''} onChange={(e) => set({ notes: e.target.value || undefined })} /></Field>
      </div>
    </Modal>
  );
}

function ExamForm({ initial, onClose }: { initial?: Exam; onClose: () => void }) {
  const { update } = useApp();
  const [x, setX] = useState<Exam>(initial ?? { id: uid(), name: '', date: today(), fileIds: [] });
  const set = (p: Partial<Exam>) => setX((y) => ({ ...y, ...p }));
  return (
    <Modal open onClose={onClose} title={initial ? 'Editar exame' : 'Novo exame'} footer={<Button variant="primary" disabled={!x.name.trim()} onClick={() => { update((d) => { const i = d.exams.findIndex((e) => e.id === x.id); if (i >= 0) d.exams[i] = x; else d.exams.push(x); }, { toast: 'Exame salvo' }); onClose(); }}>Salvar</Button>}>
      <div className="flex flex-col gap-4">
        <Field label="Nome do exame"><Input value={x.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ex.: Hemograma, Ultrassonografia" list="exames-sugestoes" /></Field>
        <datalist id="exames-sugestoes">{['Hemograma', 'Bioquímica', 'Ultrassonografia', 'Radiografia', 'Urinálise', 'Teste específico'].map((s) => <option key={s} value={s} />)}</datalist>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data de realização"><Input type="date" value={x.date} onChange={(e) => set({ date: e.target.value })} /></Field>
          <Field label="Clínica ou laboratório" optional><Input value={x.lab ?? ''} onChange={(e) => set({ lab: e.target.value || undefined })} /></Field>
        </div>
        <Field label="Observações" optional><Textarea value={x.notes ?? ''} onChange={(e) => set({ notes: e.target.value || undefined })} /></Field>
        <Attachments title="Arquivo do resultado" ids={x.fileIds} owner={{ kind: 'exam', id: x.id }} onChange={(ids) => set({ fileIds: ids })} />
      </div>
    </Modal>
  );
}

function ProfileForm({ onClose }: { onClose: () => void }) {
  const { data, update } = useApp();
  const [p, setP] = useState<PetProfile>(data.pet);
  const set = (x: Partial<PetProfile>) => setP((y) => ({ ...y, ...x }));
  return (
    <Modal open onClose={onClose} title="Perfil do pet" footer={<Button variant="primary" disabled={!p.name.trim()} onClick={() => { update((d) => { d.pet = { ...d.pet, ...p }; }, { toast: 'Perfil atualizado' }); onClose(); }}>Salvar</Button>}>
      <div className="flex flex-col gap-4">
        <Field label="Nome"><Input value={p.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Espécie" optional><Input value={p.species ?? ''} onChange={(e) => set({ species: e.target.value || undefined })} /></Field>
          <Field label="Raça" optional><Input value={p.breed ?? ''} onChange={(e) => set({ breed: e.target.value || undefined })} /></Field>
        </div>
        <Field label="Data de nascimento" optional><Input type="date" value={p.birthDate ?? ''} onChange={(e) => set({ birthDate: e.target.value || undefined })} /></Field>
        <Field label="Veterinário responsável" optional><Input value={p.vet ?? ''} onChange={(e) => set({ vet: e.target.value || undefined })} /></Field>
        <Field label="Informações importantes" optional hint="Alergias, condições, cuidados especiais."><Textarea value={p.importantInfo ?? ''} onChange={(e) => set({ importantInfo: e.target.value || undefined })} /></Field>
        <Field label="Observações gerais" optional><Textarea value={p.notes ?? ''} onChange={(e) => set({ notes: e.target.value || undefined })} /></Field>
      </div>
    </Modal>
  );
}

function MedCard({ med, onDose }: { med: Medication; onDose: (s: DoseSlotView) => void }) {
  const now = useNow();
  const s = summarize(med, now);
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <Link to={`/shoyo/medicamentos/${med.id}`} className="min-w-0">
          <h3 className="font-semibold text-ink hover:underline">{med.name}</h3>
          <p className="text-sm text-muted">{describeSchedule(med)}</p>
        </Link>
        {s.needsReview.length > 0 ? <Tag tone="warn" icon={AlertCircle}>Revisar</Tag> : s.finished ? <Tag tone="ok">Concluído</Tag> : med.continuous ? <Tag>Contínuo</Tag> : null}
      </div>
      {s.total !== undefined && (
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-xs text-muted"><span>{s.given} administradas</span><span>{s.remaining} restantes</span></div>
          <ProgressBar value={s.progress ?? 0} label={`Progresso de ${med.name}`} />
        </div>
      )}
      {s.next && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sunken px-3 py-2.5">
          <div className="text-sm">
            <div className="text-xs text-muted">Próxima</div>
            <div className="font-medium text-ink">{relativeDayLabel(s.next.scheduledAt.slice(0, 10))} às {s.next.scheduledAt.slice(11)} <span className="font-normal text-muted">· {timeUntil(s.next.scheduledAt, now)}</span></div>
          </div>
          <Button size="sm" variant={s.next.status === 'agora' ? 'primary' : 'soft'} icon={Check} onClick={() => onDose(s.next!)}>Marcar como administrado</Button>
        </div>
      )}
    </Card>
  );
}

export default function PetPage() {
  const { tab: tabParam } = useParams();
  const navigate = useNavigate();
  const tab = (tabParam as Tab) || 'geral';
  const { data, update } = useApp();
  const now = useNow();
  const pet = data.pet;
  const photo = usePhoto(pet.photoFileId);
  const [medForm, setMedForm] = useState(false);
  const [visit, setVisit] = useState<VetVisit | 'novo' | null>(null);
  const [prev, setPrev] = useState<{ p?: Preventive; type?: PreventiveType } | null>(null);
  const [exam, setExam] = useState<Exam | 'novo' | null>(null);
  const [profile, setProfile] = useState(false);
  const [dose, setDose] = useState<{ med: Medication; slot: DoseSlotView } | null>(null);
  const ref = today();

  const activeMeds = data.medications.filter((m) => !m.archived && !summarize(m, now).finished);
  const pastMeds = data.medications.filter((m) => m.archived || summarize(m, now).finished);
  const upcomingDoses = useMemo(() => activeMeds.flatMap((m) => { const s = summarize(m, now); return [...s.needsReview, ...(s.next ? [s.next] : [])].map((slot) => ({ med: m, slot })); }).sort((a, b) => a.slot.scheduledAt.localeCompare(b.slot.scheduledAt)), [activeMeds, now]);
  const visits = [...data.visits].sort((a, b) => b.date.localeCompare(a.date));
  const nextVisit = data.visits.filter((v) => v.date >= ref).sort((a, b) => a.date.localeCompare(b.date))[0];
  const nextReturn = data.visits.filter((v) => v.returnDate && v.returnDate >= ref).sort((a, b) => a.returnDate!.localeCompare(b.returnDate!))[0];
  const latestPrev = (type: PreventiveType) => {
    const map = new Map<string, Preventive>();
    for (const p of data.preventives.filter((x) => x.type === type).sort((a, b) => a.appliedDate.localeCompare(b.appliedDate))) map.set(p.name, p);
    return [...map.values()];
  };
  const nextPrev = data.preventives.filter((p) => p.nextDate && p.nextDate >= ref && latestPrev(p.type).some((x) => x.id === p.id)).sort((a, b) => a.nextDate!.localeCompare(b.nextDate!));
  const exams = [...data.exams].sort((a, b) => b.date.localeCompare(a.date));
  const examYears = [...new Set(exams.map((e) => e.date.slice(0, 4)))];

  const setTab = (t: Tab) => navigate(t === 'geral' ? '/shoyo' : `/shoyo/${t}`);

  return (
    <div className="anim-in">
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <div className="relative">
          <div className="grid size-20 place-items-center overflow-hidden rounded-3xl bg-accent-50 text-accent-600 shadow-softsm md:size-24">
            {photo ? <img src={photo} alt={`Foto de ${pet.name}`} className="size-full object-cover" /> : <PawPrint className="size-9" aria-hidden />}
          </div>
          <div className="absolute -right-2 -bottom-2">
            <UploadButton owner={{ kind: 'pet', id: 'pet' }} accept="image/*" multiple={false} label="" variant="secondary" onAdded={([f]) => update((d) => { d.files.push(f); d.pet.photoFileId = f.id; }, { toast: 'Foto atualizada' })} />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <PageHeader title={pet.name} subtitle={[pet.species, pet.breed, age(pet.birthDate)].filter(Boolean).join(' · ') || 'Prontuário e cuidados'} actions={<Button variant="primary" icon={Plus} onClick={() => setMedForm(true)}>Medicamento</Button>} />
        </div>
      </div>

      <Tabs value={tab} onChange={setTab} options={[{ value: 'geral', label: 'Visão geral', icon: LayoutDashboard }, { value: 'medicamentos', label: 'Medicamentos', icon: Pill }, { value: 'consultas', label: 'Consultas', icon: Stethoscope }, { value: 'preventivos', label: 'Vacinas e preventivos', icon: Syringe }, { value: 'exames', label: 'Exames', icon: Microscope }, { value: 'perfil', label: 'Perfil', icon: User }]} />

      <div className="mt-5">
        {tab === 'geral' && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader title="Próximas administrações" icon={Pill} action={<Button size="sm" variant="ghost" onClick={() => setTab('medicamentos')}>Ver tratamentos</Button>} />
              <div className="flex flex-col gap-3 px-4 pb-4">
                {upcomingDoses.length === 0 && <p className="text-sm text-muted">Nenhum tratamento ativo.</p>}
                {upcomingDoses.map(({ med, slot }) => (
                  <BandCard key={med.id + slot.index} band={med.name} bandRight={slot.status === 'revisao' ? 'precisa de revisão' : timeUntil(slot.scheduledAt, now)} color={slot.status === 'revisao' ? 'var(--warn)' : '#8FA8D9'}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-medium text-ink">{relativeDayLabel(slot.scheduledAt.slice(0, 10))} às {slot.scheduledAt.slice(11)}</div>
                        <div className="text-xs text-muted">Dose {slot.index + 1}{summarize(med, now).total ? ` de ${summarize(med, now).total}` : ''}{med.dose ? ` · ${med.dose} ${med.unit ?? ''}` : ''}</div>
                      </div>
                      <Button size="sm" variant={slot.status === 'futura' ? 'soft' : 'primary'} icon={Check} onClick={() => setDose({ med, slot })}>{slot.status === 'revisao' ? 'Revisar' : 'Marcar como administrado'}</Button>
                    </div>
                  </BandCard>
                ))}
              </div>
            </Card>
            <div className="flex flex-col gap-5">
              {pet.importantInfo && <Notice tone="accent" icon={AlertCircle}><div className="font-medium">Informações importantes</div>{pet.importantInfo}</Notice>}
              <Card>
                <CardHeader title="Próximos compromissos" icon={Calendar} />
                <ul className="flex flex-col gap-2 px-5 pb-5 text-sm">
                  {nextVisit && <li><span className="text-muted">Consulta:</span> <span className="text-ink">{nextVisit.reason}</span> · {relativeDayLabel(nextVisit.date)}{nextVisit.time ? ` às ${nextVisit.time}` : ''}</li>}
                  {nextReturn && <li><span className="text-muted">Retorno:</span> <span className="text-ink">{nextReturn.reason}</span> · {fmtDate(nextReturn.returnDate)}</li>}
                  {nextPrev.slice(0, 3).map((p) => <li key={p.id}><span className="text-muted">{PREV_LABEL[p.type].replace(/s$/, '')}:</span> <span className="text-ink">{p.name}</span> · {fmtDate(p.nextDate)}</li>)}
                  {!nextVisit && !nextReturn && nextPrev.length === 0 && <li className="text-muted">Nada agendado.</li>}
                </ul>
              </Card>
              <Card>
                <CardHeader title="Exames recentes" icon={Microscope} action={<Button size="sm" variant="ghost" onClick={() => setTab('exames')}>Linha do tempo</Button>} />
                <ul className="px-5 pb-5 text-sm">
                  {exams.slice(0, 3).map((e) => <li key={e.id} className="flex justify-between gap-2 border-b border-line py-2 last:border-0"><span className="text-ink">{e.name}</span><span className="text-muted">{fmtDate(e.date)}</span></li>)}
                  {exams.length === 0 && <li className="text-muted">Nenhum exame.</li>}
                </ul>
              </Card>
            </div>
          </div>
        )}

        {tab === 'medicamentos' && (
          <div className="flex flex-col gap-5">
            <div className="flex justify-end"><Button variant="primary" icon={Plus} onClick={() => setMedForm(true)}>Novo medicamento</Button></div>
            {activeMeds.length === 0 ? <Card><Empty icon={Pill} title="Nenhum tratamento ativo" text="Cadastre um medicamento com o horário da primeira dose e a frequência. O app calcula as próximas." /></Card> : (
              <div className="grid gap-4 md:grid-cols-2">{activeMeds.map((m) => <MedCard key={m.id} med={m} onDose={(slot) => setDose({ med: m, slot })} />)}</div>
            )}
            {pastMeds.length > 0 && (
              <Card>
                <CardHeader title="Tratamentos concluídos ou arquivados" />
                <ul className="px-5 pb-4">
                  {pastMeds.map((m) => { const s = summarize(m, now); return (
                    <li key={m.id}><Link to={`/shoyo/medicamentos/${m.id}`} className="flex justify-between gap-2 border-b border-line py-2.5 text-sm last:border-0 hover:text-accent-ink"><span>{m.name}</span><span className="text-muted">{s.given} administradas · início {fmtDate(m.startDate)}</span></Link></li>
                  ); })}
                </ul>
              </Card>
            )}
            <p className="text-xs text-muted">O aplicativo organiza o calendário definido pelo veterinário. Ele não calcula doses nem faz recomendações médicas.</p>
          </div>
        )}

        {tab === 'consultas' && (
          <div className="flex flex-col gap-4">
            <div className="flex justify-end"><Button variant="primary" icon={Plus} onClick={() => setVisit('novo')}>Nova consulta</Button></div>
            {visits.length === 0 && <Card><Empty icon={Stethoscope} title="Nenhuma consulta registrada" /></Card>}
            <ol className="flex flex-col gap-3">
              {visits.map((v) => (
                <Card as="article" key={v.id} className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-ink">{v.reason}</h3>
                        {v.date >= ref ? <Tag tone="accent">Agendada · {relativeDayLabel(v.date)}</Tag> : <Tag>{fmtDate(v.date)}</Tag>}
                        {v.demo && <Tag tone="info">exemplo</Tag>}
                      </div>
                      <p className="mt-1 text-sm text-muted">{[v.time && `às ${v.time}`, v.clinic, v.vet].filter(Boolean).join(' · ')}</p>
                      {v.notes && <p className="mt-2 text-sm text-ink">{v.notes}</p>}
                      {v.returnDate && <p className="mt-2 flex items-center gap-1.5 text-sm text-accent-ink"><Bell className="size-4" />Retorno em {fmtDate(v.returnDate)}{v.returnReminder ? ' · lembrete ativo' : ''}</p>}
                    </div>
                    <div className="flex shrink-0">
                      <IconButton size="sm" icon={Pencil} label="Editar consulta" onClick={() => setVisit(v)} />
                      <IconButton size="sm" icon={Trash2} label="Excluir consulta" onClick={async () => { if (await confirmAction({ title: 'Excluir consulta?', confirmLabel: 'Excluir', danger: true })) update((d) => { d.visits = d.visits.filter((x) => x.id !== v.id); }, { undo: 'Consulta excluída' }); }} />
                    </div>
                  </div>
                </Card>
              ))}
            </ol>
          </div>
        )}

        {tab === 'preventivos' && (
          <div className="grid gap-5 md:grid-cols-2">
            {(Object.keys(PREV_LABEL) as PreventiveType[]).map((type) => {
              const Icon = PREV_ICON[type];
              const all = data.preventives.filter((p) => p.type === type).sort((a, b) => b.appliedDate.localeCompare(a.appliedDate));
              return (
                <Card key={type}>
                  <CardHeader title={PREV_LABEL[type]} icon={Icon} action={<Button size="sm" variant="soft" icon={Plus} onClick={() => setPrev({ type })}>Registrar</Button>} />
                  <ul className="px-5 pb-4">
                    {all.length === 0 && <li className="text-sm text-muted">Nenhum registro.</li>}
                    {all.map((p) => {
                      const latest = latestPrev(type).some((x) => x.id === p.id);
                      return (
                        <li key={p.id} className="flex items-center gap-2 border-b border-line py-2.5 last:border-0">
                          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setPrev({ p })}>
                            <div className="text-sm font-medium text-ink">{p.name}</div>
                            <div className="text-xs text-muted">Aplicada em {fmtDate(p.appliedDate)}{p.nextDate && latest ? ` · próxima: ${fmtDate(p.nextDate)}` : ''}</div>
                          </button>
                          {latest && p.nextDate && (p.nextDate < ref ? <Tag tone="warn">Data prevista passou</Tag> : diffDays(p.nextDate, ref) <= 15 ? <Tag tone="accent">Em {diffDays(p.nextDate, ref)} dias</Tag> : null)}
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              );
            })}
          </div>
        )}

        {tab === 'exames' && (
          <div className="flex flex-col gap-4">
            <div className="flex justify-end"><Button variant="primary" icon={Plus} onClick={() => setExam('novo')}>Novo exame</Button></div>
            {exams.length === 0 && <Card><Empty icon={Microscope} title="Nenhum exame" /></Card>}
            {examYears.map((y) => (
              <section key={y}>
                <h3 className="mb-2 text-sm font-semibold text-muted">{y}</h3>
                <ol className="relative flex flex-col gap-3 border-l-2 border-accent-100 pl-5">
                  {exams.filter((e) => e.date.startsWith(y)).map((e) => (
                    <li key={e.id} className="relative">
                      <span className="absolute top-5 -left-[1.69rem] size-3 rounded-full border-2 border-surface bg-accent-400" aria-hidden />
                      <Card className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><h4 className="font-semibold text-ink">{e.name}</h4>{e.demo && <Tag tone="info">exemplo</Tag>}</div>
                            <p className="text-sm text-muted">{fmtDate(e.date)}{e.lab ? ` · ${e.lab}` : ''}</p>
                            {e.notes && <p className="mt-1.5 text-sm text-ink">{e.notes}</p>}
                          </div>
                          <div className="flex shrink-0">
                            <IconButton size="sm" icon={Pencil} label="Editar exame" onClick={() => setExam(e)} />
                            <IconButton size="sm" icon={Trash2} label="Excluir exame" onClick={async () => { if (await confirmAction({ title: 'Excluir exame?', confirmLabel: 'Excluir', danger: true })) update((d) => { d.exams = d.exams.filter((x) => x.id !== e.id); }, { undo: 'Exame excluído' }); }} />
                          </div>
                        </div>
                        {e.fileIds.length > 0 ? (
                          <div className="mt-3 flex flex-col gap-2">{e.fileIds.map((id) => { const m = data.files.find((f) => f.id === id); return m ? <FileRow key={id} meta={m} /> : null; })}</div>
                        ) : (
                          <div className="mt-3"><UploadButton owner={{ kind: 'exam', id: e.id }} label="Anexar resultado" onAdded={(fs) => update((d) => { d.files.push(...fs); const x = d.exams.find((y) => y.id === e.id); if (x) x.fileIds.push(...fs.map((f) => f.id)); }, { toast: 'Arquivo anexado' })} /></div>
                        )}
                      </Card>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}

        {tab === 'perfil' && (
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold text-ink">Perfil de {pet.name}</h2><Button size="sm" icon={Pencil} onClick={() => setProfile(true)}>Editar</Button></div>
            <dl className="grid gap-x-6 md:grid-cols-2">
              {[['Nome', pet.name], ['Espécie', pet.species], ['Raça', pet.breed], ['Nascimento', pet.birthDate && `${fmtDate(pet.birthDate)} (${age(pet.birthDate)})`], ['Veterinário responsável', pet.vet], ['Informações importantes', pet.importantInfo], ['Observações', pet.notes]].map(([k, v]) => v ? (
                <div key={k} className="border-b border-line py-3"><dt className="text-xs text-muted">{k}</dt><dd className="text-[0.95rem] text-ink">{v}</dd></div>
              ) : null)}
            </dl>
            <div className="mt-4 flex items-center gap-2 text-xs text-muted"><ClipboardList className="size-4" />Registros: {data.visits.length} consultas, {data.exams.length} exames, {data.preventives.length} preventivos, {data.medications.length} tratamentos.</div>
            <div className="mt-1 flex items-center gap-2 text-xs text-muted"><FileText className="size-4" />Última atualização de doses: {(() => { const last = data.medications.flatMap((m) => m.doses).sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0]; return last?.givenAt ? fmtDateTime(last.givenAt) : '—'; })()}</div>
          </Card>
        )}
      </div>

      {medForm && <MedicationForm onClose={() => setMedForm(false)} onSave={(m) => { update((d) => { d.medications.push(m); }, { toast: 'Medicamento cadastrado. As próximas doses foram calculadas.' }); navigate(`/shoyo/medicamentos/${m.id}`); }} />}
      {visit && <VisitForm initial={visit === 'novo' ? undefined : visit} onClose={() => setVisit(null)} />}
      {prev && <PreventiveForm initial={prev.p} type={prev.type} onClose={() => setPrev(null)} />}
      {exam && <ExamForm initial={exam === 'novo' ? undefined : exam} onClose={() => setExam(null)} />}
      {profile && <ProfileForm onClose={() => setProfile(false)} />}
      {dose && <DoseDialog med={dose.med} slot={dose.slot} onClose={() => setDose(null)} />}
    </div>
  );
}
