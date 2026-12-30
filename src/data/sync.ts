import type { Rec } from '../core/model';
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
    const news = page.recs.filter((r) => { const mine = current(r.id); return !mine || r.updatedAt > mine.updatedAt; });
    if (news.length) await local.save(news, true);
    fresh.push(...news);
    if (page.rev > rev) await local.setMeta('rev', page.rev);
    more = page.more && page.rev > rev;
    rev = page.rev;
  }
  return fresh;
}
