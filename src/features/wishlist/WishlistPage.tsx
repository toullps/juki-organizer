import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clock, ExternalLink, Heart, ImagePlus, Link2, Loader2, MoreHorizontal, Pencil, Plus, RotateCcw, ShoppingBag, Sparkles, Trash2, X } from 'lucide-react';
import type { WishItem } from '@/types';
import { useApp } from '@/state/store';
import { Button, DemoBadge, Empty, Field, IconButton, Input, Menu, Modal, MoneyInput, Notice, PageHeader, Segmented, Select, Tag, Textarea, confirmAction } from '@/components/ui';
import { DEFAULT_WISH_CATEGORIES, THINK_OPTIONS, decide, needsDecision, startThinking, thinkState, wishCategories, wishItems, wishTotals } from '@/domain/wishlist';
import { centsToInput, fmtMoney, parseMoney } from '@/domain/finance';
import { fmtDate, today } from '@/domain/dates';
import { fetchLinkPreview, PreviewError, storeFromUrl } from '@/services/linkPreview';
import { storeFile, validateFile, FileError } from '@/services/files';
import { fileRepo } from '@/services';
import { usePoster } from '@/features/shows/ShowsPage';
import { uid } from '@/lib/id';
import { cn } from '@/lib/cn';

type StatusFilter = 'quero' | 'comprado' | 'desisti';
type Sort = 'recentes' | 'menor' | 'maior' | 'prioridade';
const PRIORITY_RANK = { alta: 0, media: 1, baixa: 2 } as const;
const PRIORITY_LABEL = { alta: 'Quero muito', media: 'Quero', baixa: 'Talvez' } as const;

export default function WishlistPage() {
  const { data } = useApp();
  const items = wishItems(data);
  const cats = wishCategories(data);
  const [cat, setCat] = useState<string>('todas');
  const [status, setStatus] = useState<StatusFilter>('quero');
  const [sort, setSort] = useState<Sort>('recentes');
  const [form, setForm] = useState<WishItem | 'novo' | null>(null);
  const pending = needsDecision(items);

  const shown = useMemo(() => {
    const list = items.filter((i) => i.status === status && (cat === 'todas' || i.category === cat));
    return [...list].sort((a, b) =>
      sort === 'menor' ? (a.price ?? Infinity) - (b.price ?? Infinity)
      : sort === 'maior' ? (b.price ?? -1) - (a.price ?? -1)
      : sort === 'prioridade' ? PRIORITY_RANK[a.priority ?? 'media'] - PRIORITY_RANK[b.priority ?? 'media'] || b.createdAt.localeCompare(a.createdAt)
      : b.createdAt.localeCompare(a.createdAt));
  }, [items, status, cat, sort]);

  const totals = wishTotals(cat === 'todas' ? items : items.filter((i) => i.category === cat));
  const count = (s: StatusFilter) => items.filter((i) => i.status === s && (cat === 'todas' || i.category === cat)).length;

  return (
    <div className="anim-in">
      <PageHeader title="Wishlist" icon={Heart} subtitle="Coisas que você quer, com tempo para pensar antes de comprar."
        actions={<Button variant="primary" icon={Plus} onClick={() => setForm('novo')}>Adicionar item</Button>} />

      {pending.length > 0 && <DecisionBanner items={pending} />}

      <div className="no-scrollbar -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {['todas', ...cats].map((c) => {
          const n = c === 'todas' ? items.filter((i) => i.status === 'quero').length : items.filter((i) => i.status === 'quero' && i.category === c).length;
          return (
            <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}
              className={cn('h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium transition-colors', cat === c ? 'border-transparent bg-primary text-white' : 'border-line bg-surface text-muted hover:text-ink')}>
              {c === 'todas' ? 'Todas' : c}{n > 0 && <span className={cn('ml-1.5 text-xs', cat === c ? 'text-white/80' : 'text-faint')}>{n}</span>}
            </button>
          );
        })}
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented size="sm" value={status} onChange={setStatus} options={[{ value: 'quero', label: 'Quero', count: count('quero') }, { value: 'comprado', label: 'Comprados', count: count('comprado') }, { value: 'desisti', label: 'Desisti', count: count('desisti') }]} />
        <div className="flex items-center gap-3">
          {status === 'quero' && totals.count > 0 && (
            <span className="text-sm text-muted">Total: <strong className="text-ink tabular-nums">{fmtMoney(totals.total)}</strong>{totals.withoutPrice > 0 && <span className="text-faint"> · {totals.withoutPrice} sem preço</span>}</span>
          )}
          <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-9 w-auto text-sm" aria-label="Ordenar">
            <option value="recentes">Mais recentes</option><option value="prioridade">Prioridade</option><option value="menor">Menor preço</option><option value="maior">Maior preço</option>
          </Select>
        </div>
      </div>

      {shown.length === 0 ? (
        <Empty icon={status === 'quero' ? Heart : status === 'comprado' ? ShoppingBag : X}
          title={status === 'quero' ? 'Nada por aqui ainda' : status === 'comprado' ? 'Nenhum item comprado' : 'Nenhum item descartado'}
          text={status === 'quero' ? 'Cole o link de um produto e o juki tenta trazer foto, nome e preço.' : undefined}
          action={status === 'quero' ? <Button variant="primary" icon={Plus} onClick={() => setForm('novo')}>Adicionar item</Button> : undefined} />
      ) : (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
          {shown.map((i) => <WishCard key={i.id} item={i} onEdit={() => setForm(i)} />)}
        </ul>
      )}

      {form && <WishForm initial={form === 'novo' ? undefined : form} defaultCategory={cat !== 'todas' ? cat : undefined} onClose={() => setForm(null)} />}
    </div>
  );
}

function WishImage({ item, className }: { item: WishItem; className?: string }) {
  const local = usePoster(item.imageFileId);
  const [broken, setBroken] = useState(false);
  const src = local ?? (!broken ? item.imageUrl : undefined);
  return (
    <div className={cn('relative grid place-items-center overflow-hidden bg-sunken', className)}>
      {src ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="size-full object-cover" />
        : <ShoppingBag className="size-8 text-faint" aria-hidden />}
    </div>
  );
}

function WishCard({ item, onEdit }: { item: WishItem; onEdit: () => void }) {
  const { update } = useApp();
  const st = thinkState(item);
  const set = (fn: (w: WishItem) => void, toast?: string) => update((d) => { const w = d.wishlist?.find((x) => x.id === item.id); if (w) fn(w); }, toast ? { undo: toast } : undefined);
  const remove = async () => {
    if (!(await confirmAction({ title: 'Excluir item?', text: `"${item.title}" sai da wishlist.`, confirmLabel: 'Excluir', danger: true }))) return;
    if (item.imageFileId) fileRepo.remove(item.imageFileId).catch(() => undefined);
    update((d) => { d.wishlist = (d.wishlist ?? []).filter((x) => x.id !== item.id); d.files = d.files.filter((f) => f.id !== item.imageFileId); }, { toast: 'Item excluído' });
  };
  return (
    <li className="group flex min-w-0 flex-col overflow-hidden rounded-card border border-line bg-surface shadow-softsm">
      <button type="button" onClick={onEdit} className="relative block text-left" aria-label={`Editar ${item.title}`}>
        <WishImage item={item} className="aspect-square w-full" />
        {st.kind === 'pensando' && <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-surface/90 px-2 py-0.5 text-[0.7rem] font-medium text-accent-ink backdrop-blur"><Clock className="size-3" />{st.daysLeft === 1 ? 'falta 1 dia' : `faltam ${st.daysLeft} dias`}</span>}
        {st.kind === 'decidir' && <span className="absolute top-2 left-2 rounded-full bg-warn px-2 py-0.5 text-[0.7rem] font-medium text-white">Decidir</span>}
        {item.priority === 'alta' && <span className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-surface/90 text-accent-ink backdrop-blur" title="Quero muito"><Heart className="size-3.5 fill-current" /></span>}
      </button>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <div className="flex items-start justify-between gap-1">
          <button type="button" onClick={onEdit} className="line-clamp-2 min-w-0 text-left text-sm leading-snug font-medium text-ink hover:text-accent-ink">{item.title}</button>
          <Menu trigger={(p) => <IconButton icon={MoreHorizontal} label="Mais opções" size="sm" className="-mt-1 -mr-1 shrink-0" {...p} />} items={[
            ...(item.url ? [{ label: 'Abrir na loja', icon: ExternalLink, onClick: () => window.open(item.url, '_blank', 'noopener') }] : []),
            { label: 'Editar', icon: Pencil, onClick: onEdit },
            ...(item.status === 'quero' ? [
              { label: 'Comprei', icon: ShoppingBag, onClick: () => set((w) => { w.status = 'comprado'; w.purchasedAt = today(); }, 'Marcado como comprado') },
              { label: 'Desisti', icon: X, onClick: () => set((w) => { w.status = 'desisti'; w.droppedAt = today(); }, 'Movido para Desisti') },
            ] : [{ label: 'Voltar para a lista', icon: RotateCcw, onClick: () => set((w) => { w.status = 'quero'; w.purchasedAt = undefined; w.droppedAt = undefined; }, 'De volta à wishlist') }]),
            { label: 'Excluir', icon: Trash2, danger: true, onClick: remove },
          ]} />
        </div>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-2 gap-y-1 pt-1">
          <span className="text-[0.95rem] font-semibold text-ink tabular-nums">{item.price ? fmtMoney(item.price) : <span className="text-sm font-normal text-faint">sem preço</span>}</span>
          {item.store && <span className="truncate text-xs text-muted">{item.store}</span>}
        </div>
        <div className="flex flex-wrap gap-1"><Tag>{item.category}</Tag>{item.demo && <DemoBadge />}{item.status === 'comprado' && item.purchasedAt && <Tag tone="ok">comprado {fmtDate(item.purchasedAt)}</Tag>}</div>
      </div>
    </li>
  );
}

function DecisionBanner({ items }: { items: WishItem[] }) {
  const { update } = useApp();
  const answer = (id: string, a: 'sim' | 'nao' | 'mais-tempo') =>
    update((d) => { const w = d.wishlist?.find((x) => x.id === id); if (w) decide(w, a); }, { undo: a === 'sim' ? 'Continua na wishlist' : a === 'nao' ? 'Movido para Desisti' : 'Mais 10 dias para pensar' });
  return (
    <section className="mb-5 overflow-hidden rounded-card border border-line bg-surface shadow-softsm">
      <div className="flex items-center gap-2 bg-accent-50 px-5 py-3 text-sm font-medium text-accent-ink"><Sparkles className="size-4" />O tempo para pensar acabou. Ainda quer?</div>
      <ul>
        {items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3 first:border-0">
            <WishImage item={i} className="size-12 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 basis-40">
              <div className="truncate text-sm font-medium text-ink">{i.title}</div>
              <div className="text-xs text-muted">{i.price ? fmtMoney(i.price) + ' · ' : ''}na lista desde {fmtDate(i.createdAt.slice(0, 10))}</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="primary" icon={Check} onClick={() => answer(i.id, 'sim')}>Sim, quero</Button>
              <Button size="sm" icon={X} onClick={() => answer(i.id, 'nao')}>Não quero mais</Button>
              <Button size="sm" variant="ghost" onClick={() => answer(i.id, 'mais-tempo')}>Mais 10 dias</Button>
            </div>
          </li>
        ))}
      </ul>
      <p className="border-t border-line px-5 py-2.5 text-xs text-muted">Se responder "sim", o juki não pergunta de novo sobre esse item.</p>
    </section>
  );
}

function WishForm({ initial, defaultCategory, onClose }: { initial?: WishItem; defaultCategory?: string; onClose: () => void }) {
  const { data, update, sync } = useApp();
  const cats = wishCategories(data);
  const [w, setW] = useState<WishItem>(() => initial ?? { id: uid(), title: '', category: defaultCategory ?? cats[0] ?? DEFAULT_WISH_CATEGORIES[0], status: 'quero', priority: 'media', createdAt: new Date().toISOString() });
  const [price, setPrice] = useState(centsToInput(initial?.price));
  const [think, setThink] = useState<number>(initial ? (initial.thinkDays && !initial.confirmedAt ? initial.thinkDays : 0) : 10);
  const [newCat, setNewCat] = useState('');
  const [addingCat, setAddingCat] = useState(false);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string>();
  const existing = usePoster(initial?.imageFileId);
  const lastFetched = useRef('');
  const fileInput = useRef<HTMLInputElement>(null);
  const set = (p: Partial<WishItem>) => setW((x) => ({ ...x, ...p }));

  useEffect(() => {
    if (!imageBlob) { setPreview(undefined); return; }
    const u = URL.createObjectURL(imageBlob);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [imageBlob]);

  async function fetchData(url = w.url) {
    if (!url || !/^https?:\/\//i.test(url.trim()) || lastFetched.current === url.trim()) return;
    lastFetched.current = url.trim();
    setLoading(true); setMsg(null);
    try {
      const p = await fetchLinkPreview(url.trim());
      setW((x) => ({ ...x, title: x.title || p.title || '', store: x.store || p.site || storeFromUrl(url), imageUrl: p.image ?? x.imageUrl }));
      if (p.price && !price) setPrice(centsToInput(p.price));
      if (p.imageBlob) setImageBlob(p.imageBlob);
      const got = [p.title && 'nome', (p.imageBlob || p.image) && 'foto', p.price && 'preço'].filter(Boolean);
      setMsg(got.length ? { tone: 'ok', text: `Encontrei ${got.join(', ').replace(/, ([^,]*)$/, ' e $1')}. Confira e ajuste se precisar.` } : { tone: 'warn', text: 'A página não mostrou os dados do produto. Preencha à mão.' });
    } catch (e) {
      set({ store: w.store || storeFromUrl(url) });
      setMsg({ tone: 'warn', text: e instanceof PreviewError ? e.message : 'Não consegui buscar os dados desse link. Preencha à mão.' });
    } finally {
      setLoading(false);
    }
  }

  async function pickImage(f?: File) {
    if (!f) return;
    try { validateFile(f); setImageBlob(f); set({ imageUrl: undefined }); }
    catch (e) { setMsg({ tone: 'warn', text: e instanceof FileError ? e.message : 'Imagem inválida.' }); }
  }

  async function save() {
    const final: WishItem = { ...w, title: w.title.trim(), url: w.url?.trim() || undefined, price: price ? parseMoney(price) || undefined : undefined };
    let meta: Awaited<ReturnType<typeof storeFile>> | undefined;
    if (imageBlob) {
      try {
        meta = await storeFile(imageBlob, `wishlist-${final.title.slice(0, 40) || 'item'}.${(imageBlob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')}`, { kind: 'wish', id: final.id });
        final.imageFileId = meta.id;
      } catch { /* fica com a foto da loja (imageUrl) */ }
    }
    const thinkChanged = think !== (initial?.thinkDays && !initial.confirmedAt ? initial.thinkDays : 0);
    if (!initial || thinkChanged) startThinking(final, think);
    const oldImage = initial?.imageFileId;
    update((d) => {
      d.wishlist ??= [];
      if (meta) { d.files.push(meta); if (oldImage) d.files = d.files.filter((f) => f.id !== oldImage); }
      if (!d.wishCategories?.length) d.wishCategories = [...cats];
      if (!d.wishCategories.includes(final.category)) d.wishCategories.push(final.category);
      const i = d.wishlist.findIndex((x) => x.id === final.id);
      if (i >= 0) d.wishlist[i] = final; else d.wishlist.unshift(final);
    }, { toast: initial ? 'Item atualizado' : think ? `Na wishlist. Daqui a ${think} dias o juki pergunta se você ainda quer.` : 'Adicionado à wishlist' });
    if (meta && oldImage) fileRepo.remove(oldImage).catch(() => undefined);
    onClose();
  }

  const img = preview ?? existing ?? w.imageUrl;
  return (
    <Modal open onClose={onClose} size="lg" title={initial ? 'Editar item' : 'Novo item na wishlist'}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" disabled={!w.title.trim() || loading} onClick={save}>Salvar</Button></>}>
      <div className="flex flex-col gap-4">
        <Field label="Link do produto" optional hint={sync.enabled ? 'Cole o link: o juki tenta trazer foto, nome e preço.' : 'Com a conta conectada, o juki tenta trazer foto, nome e preço.'}>
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Link2 className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
              <Input type="url" inputMode="url" value={w.url ?? ''} placeholder="https://…" className="pl-9"
                onChange={(e) => set({ url: e.target.value })}
                onPaste={(e) => { const t = e.clipboardData.getData('text'); if (/^https?:\/\//i.test(t.trim())) setTimeout(() => fetchData(t.trim()), 0); }}
                onBlur={() => fetchData()} />
            </div>
            <Button icon={loading ? Loader2 : Sparkles} disabled={loading || !w.url} onClick={() => { lastFetched.current = ''; fetchData(); }} className={loading ? '[&_svg]:animate-spin' : ''}>Buscar</Button>
          </div>
        </Field>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

        <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4">
          <div className="flex flex-col gap-2">
            <button type="button" onClick={() => fileInput.current?.click()} className="relative aspect-square w-full overflow-hidden rounded-2xl border border-line bg-sunken">
              {img ? <img src={img} alt="" referrerPolicy="no-referrer" className="size-full object-cover" /> : <span className="grid size-full place-items-center text-faint"><ImagePlus className="size-7" /></span>}
            </button>
            <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={(e) => pickImage(e.target.files?.[0])} />
            <Button size="sm" variant="ghost" icon={ImagePlus} onClick={() => fileInput.current?.click()} className="px-1 text-xs sm:text-sm">{img ? 'Trocar' : 'Foto'}</Button>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <Field label="Nome"><Input value={w.title} onChange={(e) => set({ title: e.target.value })} placeholder="Ex.: Funko Pop, tênis, luminária" /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Preço" optional><MoneyInput value={price} onChange={setPrice} /></Field>
              <Field label="Loja" optional><Input value={w.store ?? ''} onChange={(e) => set({ store: e.target.value })} /></Field>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Categoria">
            {addingCat ? (
              <div className="flex gap-2">
                <Input autoFocus value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Nova categoria" onKeyDown={(e) => { if (e.key === 'Enter' && newCat.trim()) { e.preventDefault(); set({ category: newCat.trim() }); setAddingCat(false); } }} />
                <Button disabled={!newCat.trim()} onClick={() => { set({ category: newCat.trim() }); setAddingCat(false); }}>OK</Button>
              </div>
            ) : (
              <Select value={w.category} onChange={(e) => (e.target.value === '__nova' ? (setAddingCat(true), setNewCat('')) : set({ category: e.target.value }))}>
                {[...new Set([...cats, w.category])].map((c) => <option key={c} value={c}>{c}</option>)}
                <option value="__nova">+ Nova categoria…</option>
              </Select>
            )}
          </Field>
          <Field group label="Prioridade">
            <Segmented value={w.priority ?? 'media'} onChange={(v) => set({ priority: v })} options={(['alta', 'media', 'baixa'] as const).map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))} />
          </Field>
        </div>

        <Field group label="Tempo para pensar" hint={think ? `Em ${fmtDate(new Date(Date.now() + think * 86400000).toISOString().slice(0, 10))} o juki pergunta se você ainda quer. Se disser sim, não pergunta de novo.` : 'Sem prazo: o item fica na lista sem perguntar nada.'}>
          <Segmented value={String(think)} onChange={(v) => setThink(Number(v))} options={THINK_OPTIONS.map((d) => ({ value: String(d), label: d ? `${d} dias` : 'Sem prazo' }))} />
        </Field>
        {initial?.confirmedAt && <p className="-mt-2 text-xs text-muted">Você confirmou que quer este item em {fmtDate(initial.confirmedAt.slice(0, 10))}.</p>}

        <Field label="Observações" optional><Textarea value={w.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} placeholder="Tamanho, cor, onde vi mais barato…" className="min-h-20" /></Field>
      </div>
    </Modal>
  );
}
