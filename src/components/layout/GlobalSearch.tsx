import { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckSquare, FileText, GraduationCap, Microscope, PawPrint, Receipt, Search, Ticket, User, Wallet, CreditCard, Stethoscope , Heart, BookOpen } from 'lucide-react';
import { Modal, Input } from '@/components/ui';
import { useUI } from '@/state/ui';
import { useApp } from '@/state/store';
import type { AppData } from '@/types';
import { fmtDate } from '@/domain/dates';
import { fmtMoney } from '@/domain/finance';

export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

interface Hit { id: string; group: string; title: string; sub?: string; icon: typeof Search; go: () => void }

export function searchAll(data: AppData, q: string, nav: (to: string) => void, openTask: (id: string) => void): Hit[] {
  const n = norm(q.trim());
  if (n.length < 2) return [];
  const has = (...parts: (string | undefined)[]) => parts.some((p) => p && norm(p).includes(n));
  const hits: Hit[] = [];
  for (const t of data.tasks) if (has(t.title, t.description, ...t.subtasks.map((s) => s.title))) hits.push({ id: t.id, group: 'Tarefas', title: t.title, sub: [t.date && fmtDate(t.date), t.status === 'concluida' && 'concluída', t.archived && 'arquivada'].filter(Boolean).join(' · '), icon: CheckSquare, go: () => openTask(t.id) });
  for (const x of data.notes) if (has(x.title, x.content, x.url)) hits.push({ id: x.id, group: 'Notas', title: x.title, sub: x.content.slice(0, 80), icon: FileText, go: () => nav(`/notas?n=${x.id}`) });
  for (const s of data.subjects) if (has(s.name, s.professor, s.description, s.info)) hits.push({ id: s.id, group: 'Matérias', title: s.name, sub: s.professor, icon: GraduationCap, go: () => nav(`/faculdade/${s.id}`) });
  for (const e of data.exams) if (has(e.name, e.lab, e.notes)) hits.push({ id: e.id, group: 'Shoyo', title: `Exame: ${e.name}`, sub: fmtDate(e.date), icon: Microscope, go: () => nav('/shoyo/exames') });
  for (const m of data.medications) if (has(m.name, m.instructions, m.notes)) hits.push({ id: m.id, group: 'Shoyo', title: `Medicamento: ${m.name}`, icon: PawPrint, go: () => nav(`/shoyo/medicamentos/${m.id}`) });
  for (const v of data.visits) if (has(v.reason, v.clinic, v.vet, v.notes)) hits.push({ id: v.id, group: 'Shoyo', title: `Consulta: ${v.reason}`, sub: fmtDate(v.date), icon: Stethoscope, go: () => nav('/shoyo/consultas') });
  for (const b of data.bills) if (has(b.description, b.category, b.notes)) hits.push({ id: b.id, group: 'Financeiro', title: b.description, sub: `${fmtMoney(b.amount)} · vence ${fmtDate(b.dueDate)}`, icon: Receipt, go: () => nav('/financeiro/contas') });
  for (const r of data.receivables) if (has(r.description, r.notes)) hits.push({ id: r.id, group: 'Financeiro', title: r.description, sub: `${fmtMoney(r.amount)} a receber`, icon: Wallet, go: () => nav('/financeiro/receber') });
  for (const p of data.purchases) if (has(p.description, p.category)) hits.push({ id: p.id, group: 'Financeiro', title: p.description, sub: `${fmtMoney(p.amount)} · ${fmtDate(p.date)}`, icon: CreditCard, go: () => nav(`/financeiro/cartoes/${p.cardId}`) });
  for (const c of data.contacts) if (has(c.name, c.note)) hits.push({ id: c.id, group: 'Pessoas', title: c.name, icon: User, go: () => nav(`/financeiro/pessoas/${c.id}`) });
  for (const e of data.events) if (has(e.name, e.artist, e.city, e.venue, e.notes, e.memories)) hits.push({ id: e.id, group: 'Shows & Viagens', title: e.name, sub: `${fmtDate(e.date)}${e.city ? ' · ' + e.city : ''}`, icon: Ticket, go: () => nav(`/shows/${e.id}`) });
  for (const r of data.readings ?? []) if (has(r.title, r.author, r.fandom, r.notes, ...r.characters, ...r.categories)) hits.push({ id: r.id, group: 'Leituras', title: r.title, sub: [r.kind === 'fanfic' ? 'Fanfic' : 'Livro', r.fandom, r.characters.slice(0, 3).join(', ')].filter(Boolean).join(' · '), icon: BookOpen, go: () => nav(`/leituras/${r.id}`) });
  for (const w of data.wishlist ?? []) if (has(w.title, w.store, w.category, w.notes)) hits.push({ id: w.id, group: 'Wishlist', title: w.title, sub: [w.price ? fmtMoney(w.price) : '', w.category, w.status === 'comprado' ? 'comprado' : w.status === 'desisti' ? 'desisti' : ''].filter(Boolean).join(' · '), icon: Heart, go: () => nav('/wishlist') });
  return hits.slice(0, 60);
}

export function GlobalSearch() {
  const { searchOpen, setSearchOpen, openTask } = useUI();
  const { data } = useApp();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  useEffect(() => {
    if (searchOpen) setQ('');
  }, [searchOpen]);
  const hits = useMemo(() => searchAll(data, q, navigate, openTask), [data, q, navigate, openTask]);
  const groups = hits.reduce<Record<string, Hit[]>>((acc, h) => ((acc[h.group] ??= []).push(h), acc), {});
  return (
    <Modal open={searchOpen} onClose={() => setSearchOpen(false)} title="Buscar" size="lg">
      <div className="sticky top-0 z-10 bg-surface pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input data-autofocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tarefas, notas, matérias, exames, contas…" className="h-12 pl-10 text-base" aria-label="Termo de busca" />
        </div>
      </div>
      {q.trim().length < 2 ? (
        <p className="py-6 text-center text-sm text-muted">Digite pelo menos 2 letras. A busca inclui itens concluídos e arquivados.</p>
      ) : hits.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">Nada encontrado para “{q}”.</p>
      ) : (
        <div className="flex flex-col gap-4 pb-2">
          {Object.entries(groups).map(([g, list]) => (
            <div key={g}>
              <div className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">{g}</div>
              {list.map((h) => (
                <button
                  key={h.group + h.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    h.go();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-sunken"
                >
                  <h.icon className="size-4 shrink-0 text-accent-600" aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink">{h.title}</span>
                    {h.sub && <span className="block truncate text-xs text-muted">{h.sub}</span>}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
