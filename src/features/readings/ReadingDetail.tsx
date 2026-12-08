import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink, ImagePlus, Loader2, Pencil, Trash2, X } from 'lucide-react';
import type { FileMeta, ReadingItem, ReadingStatus } from '@/types';
import { useApp } from '@/state/store';
import { Button, Card, CardHeader, DemoBadge, Empty, IconButton, Modal, Segmented, confirmAction } from '@/components/ui';
import { READING_STATUS, readings } from '@/domain/readings';
import { fmtDate, today } from '@/domain/dates';
import { FileError, storeFile, validateFile } from '@/services/files';
import { fileRepo } from '@/services';
import { usePoster } from '@/features/shows/ShowsPage';
import { ReadingForm } from './ReadingForm';
import { Chip, Cover, Stars, Thumb } from './shared';

export default function ReadingDetail() {
  const { id } = useParams();
  const { data, update, notify } = useApp();
  const navigate = useNavigate();
  const r = readings(data).find((x) => x.id === id);
  const [edit, setEdit] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [uploading, setUploading] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const patch = (fn: (x: ReadingItem) => void, toast?: string) => update((d) => { const x = d.readings?.find((y) => y.id === id); if (x) { fn(x); x.updatedAt = new Date().toISOString(); } }, toast ? { toast } : undefined);

  async function addImages(files: File[]) {
    if (!r) return;
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    if (!imgs.length) { notify('Escolha imagens (JPG, PNG, WEBP…).', 'erro'); return; }
    setUploading(imgs.length);
    const metas: FileMeta[] = [];
    for (const f of imgs) {
      try { validateFile(f); metas.push(await storeFile(f, f.name || 'moodboard.png', { kind: 'reading', id: r.id })); }
      catch (e) { notify(e instanceof FileError ? e.message : `Não consegui guardar ${f.name}.`, 'erro'); }
      setUploading((n) => n - 1);
    }
    if (metas.length) update((d) => {
      d.files.push(...metas);
      const x = d.readings?.find((y) => y.id === r.id);
      if (x) { x.moodboardFileIds.push(...metas.map((m) => m.id)); x.updatedAt = new Date().toISOString(); }
    }, { toast: metas.length === 1 ? 'Imagem adicionada' : `${metas.length} imagens adicionadas` });
  }

  // colar imagem (Ctrl+V / colar no celular) direto no moodboard
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (edit || (e.target as HTMLElement)?.closest('input, textarea, [contenteditable]')) return;
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (files.length) { e.preventDefault(); addImages(files); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  if (!r) return <Empty title="Leitura não encontrada" action={<Link to="/leituras" className="text-accent-ink underline">Voltar para Leituras</Link>} />;

  const removeImage = (fid: string) => {
    const isCover = r.coverFileId === fid;
    patch((x) => { x.moodboardFileIds = x.moodboardFileIds.filter((f) => f !== fid); });
    // se a imagem também é a capa, o arquivo continua guardado
    if (!isCover) { update((d) => { d.files = d.files.filter((f) => f.id !== fid); }); fileRepo.remove(fid).catch(() => undefined); }
    setViewer(null);
  };

  const setAsCover = (fid: string) => {
    const old = r.coverFileId;
    const orphan = old && old !== fid && !r.moodboardFileIds.includes(old) ? old : undefined;
    patch((x) => { x.coverFileId = fid; }, 'Imagem virou a capa');
    if (orphan) { update((d) => { d.files = d.files.filter((f) => f.id !== orphan); }); fileRepo.remove(orphan).catch(() => undefined); }
  };

  const remove = async () => {
    if (!(await confirmAction({ title: 'Excluir esta leitura?', text: `"${r.title}", a capa e o moodboard serão apagados.`, confirmLabel: 'Excluir', danger: true }))) return;
    const ids = [r.coverFileId, ...r.moodboardFileIds].filter(Boolean) as string[];
    update((d) => { d.readings = (d.readings ?? []).filter((x) => x.id !== r.id); d.files = d.files.filter((f) => !ids.includes(f.id)); }, { toast: 'Leitura excluída' });
    ids.forEach((f) => fileRepo.remove(f).catch(() => undefined));
    navigate('/leituras');
  };

  const setStatus = (s: ReadingStatus) => patch((x) => {
    x.status = s;
    if (s === 'lendo' && !x.startedAt) x.startedAt = today();
    if (s === 'lido') x.finishedAt = x.finishedAt ?? today();
  });

  return (
    <div className="anim-in">
      <Link to="/leituras" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" />Leituras</Link>

      <div className="mb-6 grid gap-5 sm:grid-cols-[11rem_minmax(0,1fr)] md:grid-cols-[13rem_minmax(0,1fr)] md:gap-7">
        <Cover fileId={r.coverFileId} title={r.title} className="mx-auto aspect-[2/3] w-40 rounded-2xl border border-line shadow-softsm sm:w-full" />
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone="accent">{r.kind === 'fanfic' ? 'Fanfic' : 'Livro'}</Chip>
            {r.demo && <DemoBadge />}
          </div>
          <h1 className="text-2xl leading-tight font-semibold tracking-tight text-ink md:text-3xl">{r.title}</h1>
          {(r.author || r.fandom) && <p className="text-muted">{r.author && <>por <span className="text-ink">{r.author}</span></>}{r.author && r.fandom && ' · '}{r.fandom}</p>}

          {r.characters.length > 0 && (
            <div>
              <div className="mb-1 text-xs text-muted">Personagens</div>
              <div className="flex flex-wrap gap-1.5">{r.characters.map((c) => <Chip key={c} tone="accent" onClick={() => navigate(`/leituras?personagem=${encodeURIComponent(c)}`)}>{c}</Chip>)}</div>
            </div>
          )}
          {r.categories.length > 0 && (
            <div>
              <div className="mb-1 text-xs text-muted">Categorias</div>
              <div className="flex flex-wrap gap-1.5">{r.categories.map((c) => <Chip key={c} onClick={() => navigate(`/leituras?categoria=${encodeURIComponent(c)}`)}>{c}</Chip>)}</div>
            </div>
          )}

          <Segmented size="sm" value={r.status} onChange={setStatus} options={(Object.keys(READING_STATUS) as ReadingStatus[]).map((s) => ({ value: s, label: READING_STATUS[s] }))} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            <Stars value={r.rating} onChange={(v) => patch((x) => { x.rating = v; })} />
            {r.startedAt && <span>Começou em {fmtDate(r.startedAt)}</span>}
            {r.finishedAt && r.status === 'lido' && <span>Terminou em {fmtDate(r.finishedAt)}</span>}
          </div>

          <div className="mt-1 flex flex-wrap gap-2">
            {r.url && <Button variant="primary" icon={ExternalLink} onClick={() => window.open(r.url, '_blank', 'noopener')}>Abrir {r.kind === 'fanfic' ? 'a fanfic' : 'o link'}</Button>}
            <Button icon={Pencil} onClick={() => setEdit(true)}>Editar</Button>
            <IconButton icon={Trash2} label="Excluir leitura" onClick={remove} />
          </div>
        </div>
      </div>

      {r.summary && (
        <Card className="mb-5 p-5"><div className="mb-1 text-xs text-muted">Resumo</div><p className="text-sm whitespace-pre-wrap text-ink">{r.summary}</p></Card>
      )}

      {r.notes && (
        <Card className="mb-5 p-5"><div className="mb-1 text-xs text-muted">Anotações</div><p className="text-sm whitespace-pre-wrap text-ink">{r.notes}</p></Card>
      )}

      <Card>
        <CardHeader title="Moodboard" subtitle="Imagens que lembram a história. Dá para colar uma imagem copiada aqui."
          action={<Button size="sm" icon={uploading ? Loader2 : ImagePlus} disabled={!!uploading} className={uploading ? '[&_svg]:animate-spin' : ''} onClick={() => input.current?.click()}>{uploading ? 'Enviando…' : 'Adicionar'}</Button>} />
        <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { addImages([...(e.target.files ?? [])]); e.target.value = ''; }} />
        <div className="px-5 pb-5"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); addImages([...e.dataTransfer.files]); }}>
          {r.moodboardFileIds.length === 0 ? (
            <button type="button" onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-line-strong px-6 py-10 text-center hover:bg-sunken">
              <ImagePlus className="size-7 text-accent-400" aria-hidden />
              <span className="font-medium text-ink">Monte o moodboard</span>
              <span className="text-sm text-muted">Escolha várias imagens de uma vez, arraste para cá ou cole uma imagem copiada.</span>
            </button>
          ) : (
            <div className="columns-2 gap-3 sm:columns-3 lg:columns-4 [&>*]:mb-3 [&>*]:break-inside-avoid">
              {r.moodboardFileIds.map((fid, i) => <Thumb key={fid} fileId={fid} onClick={() => setViewer(i)} className="shadow-softsm" />)}
            </div>
          )}
        </div>
      </Card>

      {edit && <ReadingForm initial={r} onClose={() => setEdit(false)} />}
      {viewer !== null && r.moodboardFileIds[viewer] && (
        <Viewer ids={r.moodboardFileIds} index={viewer} onIndex={setViewer} onClose={() => setViewer(null)} onRemove={removeImage}
          onCover={setAsCover} />
      )}
    </div>
  );
}

function Viewer({ ids, index, onIndex, onClose, onRemove, onCover }: { ids: string[]; index: number; onIndex: (i: number) => void; onClose: () => void; onRemove: (id: string) => void; onCover: (id: string) => void }) {
  const fid = ids[index];
  const url = usePoster(fid);
  const go = (d: number) => onIndex((index + d + ids.length) % ids.length);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  return (
    <Modal open onClose={onClose} size="xl" title={`Imagem ${index + 1} de ${ids.length}`}
      footer={<div className="flex w-full flex-wrap justify-between gap-2">
        <Button variant="ghost" icon={Trash2} onClick={async () => { if (await confirmAction({ title: 'Tirar esta imagem do moodboard?', confirmLabel: 'Tirar', danger: true })) onRemove(fid); }}>Tirar</Button>
        <div className="flex gap-2"><Button onClick={() => onCover(fid)}>Usar como capa</Button><Button variant="primary" icon={X} onClick={onClose}>Fechar</Button></div>
      </div>}>
      <div className="relative grid min-h-60 place-items-center">
        {url ? <img src={url} alt="" className="max-h-[65vh] w-auto rounded-2xl object-contain" /> : <Loader2 className="size-6 animate-spin text-faint" />}
        {ids.length > 1 && <>
          <IconButton icon={ChevronLeft} label="Anterior" onClick={() => go(-1)} className="absolute top-1/2 left-1 -translate-y-1/2 bg-surface/90 shadow-softsm" />
          <IconButton icon={ChevronRight} label="Próxima" onClick={() => go(1)} className="absolute top-1/2 right-1 -translate-y-1/2 bg-surface/90 shadow-softsm" />
        </>}
      </div>
    </Modal>
  );
}
