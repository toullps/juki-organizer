import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardPaste, ImagePlus, Link2, Loader2, Sparkles, Trash2 } from 'lucide-react';
import type { ReadingItem, ReadingKind, ReadingStatus } from '@/types';
import { useApp } from '@/state/store';
import { Button, Field, Input, Modal, Notice, Segmented, Textarea } from '@/components/ui';
import { READING_STATUS, applyLinkFic, knownCharacters, looksLikeAo3Text, parseAo3Clipboard, readingCategories, readings } from '@/domain/readings';
import { today } from '@/domain/dates';
import { fetchLinkPreview, PreviewError } from '@/services/linkPreview';
import { FileError, storeFile, validateFile } from '@/services/files';
import { fileRepo } from '@/services';
import { usePoster } from '@/features/shows/ShowsPage';
import { uid } from '@/lib/id';
import { CategoryPicker, NamesInput, Stars } from './shared';

export function ReadingForm({ initial, defaultKind = 'fanfic', onClose }: { initial?: ReadingItem; defaultKind?: ReadingKind; onClose: () => void }) {
  const { data, update, sync } = useApp();
  const navigate = useNavigate();
  const now = new Date().toISOString();
  const [r, setR] = useState<ReadingItem>(() => initial ?? { id: uid(), kind: defaultKind, title: '', characters: [], categories: [], moodboardFileIds: [], status: 'lendo', createdAt: now, updatedAt: now });
  const [cover, setCover] = useState<Blob | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [coverPreview, setCoverPreview] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const existingCover = usePoster(removeCover ? undefined : initial?.coverFileId);
  const fileInput = useRef<HTMLInputElement>(null);
  const set = (p: Partial<ReadingItem>) => setR((x) => ({ ...x, ...p }));
  const fanfic = r.kind === 'fanfic';
  const [pasteOpen, setPasteOpen] = useState(false);
  const isAo3Url = /archiveofourown\.org|ao3\.org/i.test(r.url ?? '');

  function fromAo3Text(text: string, html = '') {
    const fic = parseAo3Clipboard(html, text);
    if (!fic) { setMsg({ tone: 'warn', text: 'Não reconheci esse texto. Copie a página da fic no AO3 inteira (selecionar tudo e copiar).' }); return false; }
    setR((x) => applyLinkFic(x, fic, readingCategories(data)));
    const n = fic.characters?.length ?? 0;
    setMsg({ tone: 'ok', text: `Pronto! Trouxe ${fic.title ? 'título, ' : ''}fandom${n ? `, ${n} ${n === 1 ? 'personagem' : 'personagens'}` : ''}${fic.summary ? ' e resumo' : ''}. Confira e ajuste.` });
    setPasteOpen(false);
    return true;
  }

  useEffect(() => {
    if (!cover) { setCoverPreview(undefined); return; }
    const u = URL.createObjectURL(cover);
    setCoverPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [cover]);

  async function lookup(link = r.url) {
    const url = link?.trim();
    if (!url || !/^https?:\/\//i.test(url)) return;
    setLoading(true); setMsg(null);
    try {
      const p = await fetchLinkPreview(url);
      const fic = p.fic ?? { title: p.title, summary: p.description };
      setR((x) => applyLinkFic(x, fic, readingCategories(data)));
      if (p.imageBlob && !initial?.coverFileId && !cover) setCover(p.imageBlob);
      const n = p.fic?.characters.length ?? 0;
      setMsg(p.fic ? { tone: 'ok', text: `Trouxe título, autoria, fandom${n ? `, ${n} ${n === 1 ? 'personagem' : 'personagens'}` : ''} e resumo do AO3. Confira e ajuste.` }
        : p.title ? { tone: 'ok', text: 'Trouxe o que a página mostrou. Confira e ajuste.' } : { tone: 'warn', text: 'A página não mostrou o título. Preencha à mão.' });
    } catch (e) {
      if (/archiveofourown\.org|ao3\.org/i.test(url)) { setPasteOpen(true); setMsg({ tone: 'warn', text: 'O AO3 não deixa o app abrir a página sozinho. Mas dá para copiar a página e colar aqui embaixo.' }); }
      else setMsg({ tone: 'warn', text: e instanceof PreviewError ? e.message : 'Não consegui ler esse link. Preencha à mão.' });
    } finally {
      setLoading(false);
    }
  }

  function pick(f?: File) {
    if (!f) return;
    try { validateFile(f); if (!f.type.startsWith('image/')) throw new FileError('Escolha uma imagem.'); setCover(f); setRemoveCover(false); }
    catch (e) { setMsg({ tone: 'warn', text: e instanceof FileError ? e.message : 'Imagem inválida.' }); }
  }

  async function save() {
    const final: ReadingItem = { ...r, title: r.title.trim(), url: r.url?.trim() || undefined, author: r.author?.trim() || undefined, fandom: r.fandom?.trim() || undefined, summary: r.summary?.trim() || undefined, updatedAt: new Date().toISOString() };
    if (final.status === 'lendo' && !final.startedAt) final.startedAt = today();
    if (final.status === 'lido' && !final.finishedAt) final.finishedAt = today();
    const old = initial?.coverFileId;
    let meta: Awaited<ReturnType<typeof storeFile>> | undefined;
    if (cover) {
      try { meta = await storeFile(cover, `capa-${final.title.slice(0, 40) || 'leitura'}`, { kind: 'reading', id: final.id }); final.coverFileId = meta.id; }
      catch { setMsg({ tone: 'warn', text: 'Não consegui guardar a capa. Tente de novo.' }); return; }
    } else if (removeCover) final.coverFileId = undefined;
    const dropOld = !!old && !!(meta || removeCover) && !final.moodboardFileIds.includes(old);
    update((d) => {
      d.readings ??= [];
      if (meta) d.files.push(meta);
      if (dropOld) d.files = d.files.filter((f) => f.id !== old);
      d.readingCategories ??= [];
      for (const c of final.categories) if (!d.readingCategories.includes(c)) d.readingCategories.push(c);
      const i = d.readings.findIndex((x) => x.id === final.id);
      if (i >= 0) d.readings[i] = final; else d.readings.unshift(final);
    }, { toast: initial ? 'Leitura atualizada' : 'Leitura guardada' });
    if (dropOld) fileRepo.remove(old!).catch(() => undefined);
    onClose();
    if (!initial) navigate(`/leituras/${final.id}`);
  }

  const img = coverPreview ?? existingCover;
  return (
    <Modal open onClose={onClose} size="lg" title={initial ? 'Editar leitura' : 'Nova leitura'} description={initial ? undefined : 'Depois de salvar, você monta o moodboard na página da leitura.'}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" disabled={!r.title.trim() || loading} onClick={save}>Salvar</Button></>}>
      <div className="flex flex-col gap-4">
        <Segmented value={r.kind} onChange={(v) => set({ kind: v })} options={[{ value: 'fanfic', label: 'Fanfic' }, { value: 'livro', label: 'Livro' }]} />

        <Field label="Link" optional hint={sync.enabled && fanfic ? "Cole o link e eu preencho o resto." : undefined}>
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Link2 className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
              <Input type="url" inputMode="url" value={r.url ?? ''} placeholder={fanfic ? 'AO3, Wattpad, Spirit…' : 'https://…'} className="pl-9" onChange={(e) => set({ url: e.target.value })}
                onPaste={(e) => { const t = e.clipboardData.getData('text').trim(); if (looksLikeAo3Text(t)) { e.preventDefault(); fromAo3Text(t, e.clipboardData.getData('text/html')); return; } if (sync.enabled && /^https?:\/\/\S+$/i.test(t) && !r.title.trim()) { e.preventDefault(); set({ url: t }); void lookup(t); } }} />
            </div>
            {sync.enabled && <Button icon={loading ? Loader2 : Sparkles} disabled={loading || !r.url} onClick={() => lookup()} className={loading ? '[&_svg]:animate-spin' : ''}>Buscar</Button>}
          </div>
        </Field>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        {fanfic && (pasteOpen ? (
          <div className="flex flex-col gap-2 rounded-2xl border border-line bg-sunken p-3">
            <p className="text-sm text-ink">No AO3, abra a fic, <b>selecione tudo</b> e <b>copie</b>. Depois cole aqui:</p>
            <Textarea aria-label="Texto copiado do AO3" placeholder="Cole aqui a página da fic" className="min-h-20 bg-surface"
              onPaste={(e) => { const t = e.clipboardData.getData('text'); if (t) { e.preventDefault(); fromAo3Text(t, e.clipboardData.getData('text/html')); } }}
              onChange={(e) => { if (e.target.value.length > 40 && looksLikeAo3Text(e.target.value)) fromAo3Text(e.target.value); }} />
            <div className="flex justify-end"><Button size="sm" variant="ghost" onClick={() => setPasteOpen(false)}>Fechar</Button></div>
          </div>
        ) : (
          <div className="-mt-2"><Button size="sm" variant="ghost" icon={ClipboardPaste} className="px-2 text-xs" onClick={() => setPasteOpen(true)}>{isAo3Url ? 'Colar a página do AO3' : 'Colar texto do AO3'}</Button></div>
        ))}

        <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:gap-4">
          <div className="flex flex-col gap-1.5">
            <button type="button" onClick={() => fileInput.current?.click()} className="aspect-[2/3] w-full overflow-hidden rounded-2xl border border-line bg-sunken" aria-label="Escolher capa">
              {img ? <img src={img} alt="" className="size-full object-cover" /> : <span className="grid size-full place-items-center text-faint"><ImagePlus className="size-7" /></span>}
            </button>
            <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
            <div className="flex justify-center gap-1">
              <Button size="sm" variant="ghost" className="px-2 text-xs" onClick={() => fileInput.current?.click()}>{img ? 'Trocar capa' : 'Capa'}</Button>
              {img && <Button size="sm" variant="ghost" className="px-2 text-xs" icon={Trash2} aria-label="Tirar capa" onClick={() => { setCover(null); setRemoveCover(true); }} />}
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <Field label="Título"><Input value={r.title} onChange={(e) => set({ title: e.target.value })} /></Field>
            <Field label="Autora / autor" optional><Input value={r.author ?? ''} onChange={(e) => set({ author: e.target.value })} /></Field>
            <Field label={fanfic ? 'Fandom' : 'Série ou coleção'} optional><Input value={r.fandom ?? ''} onChange={(e) => set({ fandom: e.target.value })} placeholder={fanfic ? 'Ex.: Haikyuu!!, Harry Potter' : ''} /></Field>
          </div>
        </div>

        <Field group label="Personagens" hint="Só os nomes. Aperte Enter ou vírgula entre um e outro.">
          <NamesInput value={r.characters} onChange={(v) => set({ characters: v })} suggestions={knownCharacters(readings(data))} placeholder="Ex.: Hinata, Kageyama" />
        </Field>

        <Field group label="Categorias" hint="Toque para marcar. Você cria as suas.">
          <CategoryPicker all={readingCategories(data)} value={r.categories} onChange={(v) => set({ categories: v })} />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Situação">
            <select value={r.status} onChange={(e) => set({ status: e.target.value as ReadingStatus })} className="h-11 rounded-xl border border-line-strong bg-surface px-3 text-[0.95rem] text-ink">
              {(Object.keys(READING_STATUS) as ReadingStatus[]).map((s) => <option key={s} value={s}>{READING_STATUS[s]}</option>)}
            </select>
          </Field>
          <Field group label="Nota" optional><Stars value={r.rating} onChange={(v) => set({ rating: v })} /></Field>
        </div>

        <Field label="Resumo" optional><Textarea value={r.summary ?? ''} onChange={(e) => set({ summary: e.target.value })} placeholder="Sinopse da história" className="min-h-20" /></Field>

        <Field label="Anotações" optional><Textarea value={r.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} placeholder="Capítulo onde parou, frases favoritas, avisos…" className="min-h-20" /></Field>
      </div>
    </Modal>
  );
}
