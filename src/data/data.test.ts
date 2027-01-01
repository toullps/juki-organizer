import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Rec, Task } from '../core/model';
import { Local } from './local';
import { sync, type Remote } from './sync';

const task = (id: string, title: string, updatedAt: string): Task => ({ kind: 'task', id, title, status: 'open', createdAt: updatedAt, updatedAt });
/** Mesma regra da função push_records do banco. */
function fakeCloud(page = 2): Remote & { rows: Map<string, { r: Rec; rev: number }>; fail: boolean } {
  let rev = 0;
  const rows = new Map<string, { r: Rec; rev: number }>();
  return {
    rows, fail: false,
    async push(recs) {
      if (this.fail) throw new Error('fetch failed');
      for (const r of recs) { const old = rows.get(r.id); if (!old || r.updatedAt > old.r.updatedAt) rows.set(r.id, { r, rev: ++rev }); }
    },
    async pull(since) {
      const list = [...rows.values()].filter((x) => x.rev > since).sort((a, b) => a.rev - b.rev).slice(0, page);
      return { recs: list.map((x) => x.r), rev: list.at(-1)?.rev ?? since, more: list.length === page };
    },
  };
}
async function device(name: string) {
  const local = await Local.open(name);
  const db = new Map<string, Rec>();
  return {
    local, db,
    async write(...r: Rec[]) { r.forEach((x) => db.set(x.id, x)); await local.save(r); },
    async sync(c: Remote) { (await sync(local, c, (id) => db.get(id))).forEach((r) => db.set(r.id, r)); },
  };
}

describe('persistência e sincronização', () => {
  it('guarda no aparelho e continua lá ao reabrir', async () => {
    const a = await device('reabrir');
    await a.write(task('1', 'oi', '2027-01-01'));
    a.local.close();
    expect(await (await Local.open('reabrir')).load()).toHaveLength(1);
  });
  it('dois aparelhos chegam ao mesmo resultado e a edição mais recente vence', async () => {
    const cloud = fakeCloud(), a = await device('a'), b = await device('b');
    await a.write(task('1', 'v1', '2027-01-01T10'), task('2', 'x', '2027-01-01T10'), task('3', 'y', '2027-01-01T10'));
    await a.sync(cloud); await b.sync(cloud);
    expect(b.db.size).toBe(3);
    await b.write(task('1', 'do iPad', '2027-01-01T12'));
    await a.write(task('1', 'do celular', '2027-01-01T11'));
    await b.sync(cloud); await a.sync(cloud); await b.sync(cloud);
    expect((a.db.get('1') as Task).title).toBe('do iPad');
    expect((b.db.get('1') as Task).title).toBe('do iPad');
  });
  it('a arrumação do celular e a do computador não se apagam', async () => {
    const cloud = fakeCloud(), pc = await device('pc'), cel = await device('cel');
    const set = (base: Rec | undefined, at: string, patch: object) => ({ ...base, id: 'settings', kind: 'settings', createdAt: 'x', updatedAt: `2027-01-01T${at}:00.000Z`, ...patch }) as Rec;
    await pc.write(set(undefined, '09:00', { name: 'Ana' })); await pc.sync(cloud); await cel.sync(cloud);
    await pc.write(set(pc.db.get('settings'), '10:00', { home: [1], homeAt: '10' }));
    await cel.write(set(cel.db.get('settings'), '10:01', { phoneHome: [2], phoneHomeAt: '11' }));
    for (const d of [pc, cel, pc, pc, cel]) await d.sync(cloud);
    for (const d of [pc, cel]) { expect(d.db.get('settings')).toMatchObject({ name: 'Ana', home: [1], phoneHome: [2] }); expect(await d.local.pending()).toHaveLength(0); }
  });
  it('sem internet nada se perde: envia quando voltar', async () => {
    const cloud = fakeCloud(), a = await device('offline');
    await a.write(task('1', 'guardada', '2027-01-01'));
    cloud.fail = true;
    await expect(a.sync(cloud)).rejects.toThrow();
    expect(await a.local.pending()).toHaveLength(1);
    cloud.fail = false;
    await a.sync(cloud);
    expect(await a.local.pending()).toHaveLength(0);
    expect(cloud.rows.size).toBe(1);
  });
});
