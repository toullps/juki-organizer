import { useRef, useState } from 'react';
import { Download, Eye, FileImage, FileText, File as FileIcon, Pencil, Presentation, Sheet, Trash2, Upload } from 'lucide-react';
import type { FileMeta } from '@/types';
import { useApp } from '@/state/store';
import { ACCEPT, FileError, downloadFile, fileKind, fmtSize, openFile, storeFile, validateFile } from '@/services/files';
import { fileRepo } from '@/services';
import { Button, IconButton, Input, Modal, confirmAction } from '@/components/ui';
import { fmtDate } from '@/domain/dates';

export const KIND_ICON = { pdf: FileText, imagem: FileImage, documento: FileText, apresentacao: Presentation, planilha: Sheet, outro: FileIcon };

/** Botão de envio de arquivos. Chama onAdded com os metadados já gravados localmente. */
export function UploadButton({ owner, onAdded, label = 'Adicionar arquivo', multiple = true, accept = ACCEPT, variant = 'secondary' as const, size = 'sm' as const }: { owner: FileMeta['owner']; onAdded: (files: FileMeta[]) => void; label?: string; multiple?: boolean; accept?: string; variant?: 'secondary' | 'soft' | 'primary'; size?: 'sm' | 'md' }) {
  const ref = useRef<HTMLInputElement>(null);
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  const onFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    const out: FileMeta[] = [];
    for (const f of Array.from(list)) {
      try {
        validateFile(f);
        out.push(await storeFile(f, f.name, owner));
      } catch (e) {
        notify(e instanceof FileError ? e.message : `Não foi possível guardar "${f.name}".`, 'erro');
      }
    }
    setBusy(false);
    if (ref.current) ref.current.value = '';
    if (out.length) onAdded(out);
  };
  return (
    <>
      <input ref={ref} type="file" className="hidden" accept={accept} multiple={multiple} onChange={(e) => onFiles(e.target.files)} />
      <Button variant={variant} size={size} icon={Upload} onClick={() => ref.current?.click()} disabled={busy}>
        {busy ? 'Guardando…' : label}
      </Button>
    </>
  );
}

export function FileRow({ meta, onRename, onDelete }: { meta: FileMeta; onRename?: (name: string) => void; onDelete?: () => void }) {
  const { notify } = useApp();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(meta.name);
  const Icon = KIND_ICON[fileKind(meta)];
  const run = (fn: () => Promise<void>) => fn().catch((e) => notify(e instanceof Error ? e.message : 'Erro ao abrir o arquivo', 'erro'));
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-50 text-accent-600">
        <Icon className="size-5" aria-hidden />
      </span>
      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => run(() => openFile(meta))}>
        <div className="truncate text-sm font-medium text-ink">{meta.name}</div>
        <div className="text-xs text-muted">
          {fmtSize(meta.size)} · {fmtDate(meta.createdAt.slice(0, 10))}
        </div>
      </button>
      <div className="flex shrink-0">
        <IconButton size="sm" icon={Eye} label="Visualizar" onClick={() => run(() => openFile(meta))} />
        <IconButton size="sm" icon={Download} label="Baixar" onClick={() => run(() => downloadFile(meta))} />
        {onRename && <IconButton size="sm" icon={Pencil} label="Renomear" onClick={() => setRenaming(true)} />}
        {onDelete && <IconButton size="sm" icon={Trash2} label="Excluir" onClick={onDelete} />}
      </div>
      {onRename && (
        <Modal
          open={renaming}
          onClose={() => setRenaming(false)}
          title="Renomear arquivo"
          size="sm"
          footer={
            <Button
              variant="primary"
              onClick={() => {
                if (name.trim()) onRename(name.trim());
                setRenaming(false);
              }}
            >
              Salvar
            </Button>
          }
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome do arquivo" />
        </Modal>
      )}
    </div>
  );
}

/** Lista de anexos de um item, com envio, visualização, download, renomear e excluir. */
export function Attachments({ ids, owner, onChange, title = 'Anexos', emptyText = 'Nenhum arquivo ainda.' }: { ids: string[]; owner: FileMeta['owner']; onChange: (ids: string[]) => void; title?: string; emptyText?: string }) {
  const { data, update } = useApp();
  const metas = ids.map((id) => data.files.find((f) => f.id === id)).filter(Boolean) as FileMeta[];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-ink">{title}</span>
        <UploadButton
          owner={owner}
          onAdded={(files) => {
            update((d) => {
              d.files.push(...files);
            });
            onChange([...ids, ...files.map((f) => f.id)]);
          }}
        />
      </div>
      {metas.length === 0 ? (
        <p className="text-sm text-muted">{emptyText}</p>
      ) : (
        metas.map((m) => (
          <FileRow
            key={m.id}
            meta={m}
            onRename={(name) => update((d) => { const f = d.files.find((x) => x.id === m.id); if (f) f.name = name; })}
            onDelete={async () => {
              if (!(await confirmAction({ title: 'Excluir arquivo?', text: `“${m.name}” será removido deste dispositivo.`, confirmLabel: 'Excluir', danger: true }))) return;
              update((d) => { d.files = d.files.filter((x) => x.id !== m.id); });
              onChange(ids.filter((x) => x !== m.id));
              fileRepo.remove(m.id).catch(() => undefined);
            }}
          />
        ))
      )}
      <p className="text-xs text-faint">Arquivos ficam salvos apenas neste dispositivo até existir sincronização.</p>
    </div>
  );
}
