import { describe, expect, it } from 'vitest';
import * as A from './actions';
import { catalogItem, kpopItems, toggleLater } from './kpop';
import { finish, newMedia } from './library';
import * as R from './lists';
import type { Db, Media, Rec } from './model';
import type { UsRow } from './us';

const c = A.makeCtx(new Date('2027-01-04T15:00:00')), ME = 'eu';
const db = (...recs: Rec[]): Db => new Map(recs.map((r) => [r.id, r]));
const row = (id: string, data: UsRow['data'], x: Partial<UsRow> = {}): UsRow => ({ id, kind: 'item', mine: true, data, at: c.now, updatedAt: c.now, ...x });
const film = (x: Partial<Media> = {}): Media => ({ ...newMedia(c, 'show', 'Órbita', x), id: 'm' });
const shared = (m: Media, x: Partial<UsRow['data']> = {}) => { const r = R.rowFor(ME, m); return row(r.id, { ...r.data, ...x }); };
const date = kpopItems(new Map()).find((i) => i.type === 'show' && !i.month)!;

describe('listas do us', () => {
  it('só vai nome e ficha: nota, avanço e anotação ficam', () => {
    expect(JSON.stringify(R.rowFor(ME, film({ note: 'segredo', rating: 2, at: 7 })))).not.toMatch(/segredo|rating|"at"|startedOn/);
  });
  it('visto na lista vale na biblioteca, e o contrário, sem ida e volta', () => {
    const m = film(), d = db(m), r = shared(m), base = R.pairing(d, [r], ME, {});
    expect(base).toMatchObject({ next: { m: [false, false] }, rows: [] });
    const seen = R.pairing(d, [{ ...r, data: { ...r.data, done: true } }], ME, base.next);
    expect(seen.change(c)[0]).toMatchObject({ id: 'm', status: 'done', finishes: [c.today] });
    const [watched] = finish(d, c, m) as [Media], up = R.pairing(db(watched), [r], ME, base.next);
    expect(up.rows).toEqual([{ row: r, done: true }]); expect(up.change(c)).toEqual([]);
    const after = R.pairing(db(watched), [{ ...r, data: { ...r.data, done: true } }], ME, up.next);
    expect(after.rows).toEqual([]); expect(after.change(c)).toEqual([]);
    // Desfazer na biblioteca reabre na lista.
    expect(R.pairing(d, [{ ...r, data: { ...r.data, done: true } }], ME, after.next).rows[0].done).toBe(false);
  });
  it('algo já visto pode entrar para ver de novo', () => {
    const [m] = finish(db(film()), c, film()) as [Media], r = shared(m), base = R.pairing(db(m), [r], ME, {});
    expect(base.rows).toEqual([]);
    expect(R.pairing(db(m), [r], ME, base.next).rows).toEqual([]);
    expect(R.pairing(db({ ...m, status: 'again' }), [r], ME, base.next).rows).toEqual([]);
  });
  it('o que já estava escrito na lista não duplica', () => {
    const old = row('antiga', { list: 'Filmes', title: ' orbita' });
    expect(R.sameRow(film(), [old])?.id).toBe('antiga');
    expect(R.mediaRow(ME, film({ usItem: 'antiga' }), [old])?.id).toBe('antiga');
    expect(R.sameRow(film(), [row('x', { list: 'Jogos', title: 'Órbita' })])).toBeUndefined();
  });
  it('guardar do outro lado liga as duas fichas à mesma linha', () => {
    const r = { ...shared(film({ creator: 'Z' })), mine: false }, kept = R.keepRow(c, r);
    expect(kept).toMatchObject({ id: `us:${r.id}`, shelf: 'show', creator: 'Z', status: 'want' });
    expect(R.mediaRow('outra', kept, [r])?.id).toBe(r.id);
    expect(R.keepRow(c, row('solta', { list: 'Jogos', title: 'Y' }))).toMatchObject({ shelf: 'game', title: 'Y' });
  });
  it('a data de kpop e o "ver depois" da biblioteca são uma linha só, igual nas duas contas', () => {
    const [later] = toggleLater(new Map(), c, date) as [Media];
    expect(R.kpopRowId('a', date)).toBe(R.kpopRowId('b', date));
    expect(R.rowFor(ME, later)).toEqual(R.kpopRow(ME, date));
    expect(catalogItem(date.id)?.id).toBe(date.id);
  });
  it('mostra a data do show, e o combinado vem antes', () => {
    const k = R.kpopRow(ME, date), r = row(k.id, k.data), plan: UsRow = { ...row('p', { title: 'x', start: '2027-01-05T20:00:00.000Z', by: ME }), kind: 'plan', parent: k.id };
    expect(R.whenRow(r, [], c.now, '2027-01-01')?.day).toBe(date.day);
    expect(R.whenRow(r, [], c.now, '2040-01-01')).toBeUndefined();
    expect(R.whenRow(r, [plan], c.now, c.today)).toMatchObject({ plan: { id: 'p' }, ok: false });
    expect(R.whenRow(row('f', { list: 'Filmes', title: 'F' }), [], c.now, c.today)).toBeUndefined();
  });
  it('o nome acompanha a biblioteca; apagado sai da lista, menos o que já viram', () => {
    const m = film(), r = shared(m);
    expect(R.rowUpkeep(db(m), [JSON.parse(JSON.stringify(r)) as UsRow], ME)).toEqual({ put: [], drop: [] });
    expect(R.rowUpkeep(db({ ...m, title: 'Nova' }), [r], ME).put[0].data.title).toBe('Nova');
    expect(R.rowUpkeep(db({ ...m, deletedAt: c.now }), [r], ME).drop).toEqual([r]);
    expect(R.rowUpkeep(db({ ...m, deletedAt: c.now }), [{ ...r, data: { ...r.data, done: true } }], ME).drop).toEqual([]);
    expect(R.rowUpkeep(new Map(), [r, row('solta', { list: 'Filmes', title: 'x' })], ME)).toEqual({ put: [], drop: [] });
  });
});
