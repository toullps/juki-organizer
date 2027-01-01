import { expect, test } from 'vitest';
import * as D from './drs';
import { usEntries } from './search';
import type { Data, UsRow } from './us';

const row = (id: string, data: Data, parent?: string, at = '2027-01-01T10:00:00.000Z'): UsRow => ({ id, kind: 'item', mine: true, data, parent, at, updatedAt: at });
const bit = (id: string, pos: number | undefined, f: Partial<D.Bit> = {}): D.Bit => ({ id, title: id, block: 'scene', pos, at: '', ...f });

test('a capa e o que está dentro voltam iguais do us', () => {
  const head = D.drOf(row('a', D.drData({ name: 'Ilha', tone: 3, pieces: ['moon'], photo: 'p' })));
  expect(head).toMatchObject({ id: 'a', name: 'Ilha', tone: 3, pieces: ['moon'], photo: 'p' });
  const b = D.bitOf(row('b', D.bitData({ block: 'letters', title: 'Oi', from: 'x', note: 'texto' }), 'a'));
  expect(b).toMatchObject({ id: 'b', block: 'letters', title: 'Oi', from: 'x', note: 'texto' });
});
test('a dr com a mexida mais nova vem primeiro, mesmo quando mudou só por dentro', () => {
  const items = [row('a', D.drData({ name: 'A' })), row('b', D.drData({ name: 'B' }), undefined, '2027-01-02T10:00:00.000Z'), row('c', D.bitData({ block: 'scene', title: 'C' }), 'a', '2027-01-03T10:00:00.000Z')];
  expect(D.drsOf(items).map((d) => d.id)).toEqual(['a', 'b']);
  expect(D.bitsIn(items, 'a').map((b) => b.id)).toEqual(['c']);
});
test('mudar uma cena de lugar troca só as duas, e arruma posições repetidas', () => {
  expect(D.swap([bit('a', 1), bit('b', 5), bit('c', 9)], 'b', 1)).toEqual([{ id: 'b', pos: 9 }, { id: 'c', pos: 5 }]);
  expect(D.swap([bit('a', 1), bit('b', 1)], 'b', -1)).toEqual([{ id: 'b', pos: 0 }, { id: 'a', pos: 1 }]);
  expect(D.swap([bit('a', 1)], 'a', -1)).toEqual([]);
});
test('o mesmo grupo escrito de outro jeito junta os personagens', () => {
  expect(D.packsOf([bit('a', 1, { group: 'Do Norte' }), bit('b', 2, { group: 'do norte ' }), bit('c', 3)]).map((g) => [g.name, g.people.length])).toEqual([['Do Norte', 2]]);
});
test('a lua bate com datas conhecidas, com folga de um dia', () => {
  expect(D.moonName(D.moonAt('2024-04-08'))).toBe('Lua nova'); // eclipse do sol
  expect(D.moonName(D.moonAt('2025-03-14'))).toBe('Lua cheia'); // eclipse da lua
  expect(Math.abs(D.nextFull('2025-03-01').in - 13)).toBeLessThanOrEqual(1);
});
test('a busca leva para a dr certa', () => {
  const items = [row('a', D.drData({ name: 'Ilha' })), row('c', D.bitData({ block: 'who', title: 'Nina' }), 'a')];
  expect(usEntries(items).map((e) => e.to)).toEqual(['/us/drs/a', '/us/drs/a?ver=c']);
});
