import type { Ctx } from './actions';
import { net, restoreNet } from './ledger';
import type { Db, Rec } from './model';

/** Volta os registros ao estado de `before`. O extrato nunca é apagado: ganha uma linha de correção. */
export function undoChange(before: Db, now: Db, ctx: Ctx, change: Rec[]): Rec[] {
  const out: Rec[] = [];
  const sources = new Set<string>();
  for (const r of change) {
    if (r.kind === 'ledger') sources.add(r.source);
    else {
      const old = before.get(r.id) ?? { ...r, deletedAt: ctx.now };
      // Desfazer também é arrumar a tela agora, e precisa valer sobre o que outro aparelho ainda guarda.
      out.push(old.kind === 'settings' && r.kind === 'settings' ? { ...old, homeAt: old.homeAt === r.homeAt ? old.homeAt : ctx.now, phoneHomeAt: old.phoneHomeAt === r.phoneHomeAt ? old.phoneHomeAt : ctx.now } : old);
    }
  }
  for (const s of sources) out.push(...restoreNet(now, ctx, s, net(before, s)));
  return out;
}
