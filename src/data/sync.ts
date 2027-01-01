import type { Rec } from '../core/model';
import { mergeHomes } from '../core/widgets';
import type { Local } from './local';

export interface Remote {
  /** Grava cada registro apenas se ele for mais novo que o da nuvem. */
  push(recs: Rec[]): Promise<void>;
  pull(since: number): Promise<{ recs: Rec[]; rev: number; more: boolean }>;
}
const BATCH = 200;

/** Envia o que falta e recebe o que mudou em outros aparelhos. Em cada registro vale a edição mais recente. */
export async function sync(local: Local, remote: Remote, current: (id: string) => Rec | undefined): Promise<Rec[]> {
  const pending = await local.pending();
  for (let i = 0; i < pending.length; i += BATCH) {
    const part = pending.slice(i, i + BATCH);
    await remote.push(part);
    await local.sent(part);
  }
  const fresh: Rec[] = [];
  let rev = (await local.meta<number>('rev')) ?? 0;
  for (let more = true; more;) {
    const page = await remote.pull(rev);
    const news: Rec[] = [], joined: Rec[] = [];
    for (const r of page.recs) {
      const mine = current(r.id);
      if (mine && r.updatedAt <= mine.updatedAt) continue;
      // A tela Hoje do celular e a do computador moram nas configurações, mas cada uma segue a sua própria arrumação.
      const both = mine?.kind === 'settings' && r.kind === 'settings' ? mergeHomes(mine, r) : r;
      if (both === r) news.push(r); else joined.push({ ...both, updatedAt: new Date(Date.parse(r.updatedAt) + 1).toISOString() });
    }
    if (news.length) await local.save(news, true);
    // O que foi juntado aqui ainda precisa subir, para o outro aparelho receber.
    if (joined.length) await local.save(joined);
    fresh.push(...news, ...joined);
    if (page.rev > rev) await local.setMeta('rev', page.rev);
    more = page.more && page.rev > rev;
    rev = page.rev;
  }
  return fresh;
}
