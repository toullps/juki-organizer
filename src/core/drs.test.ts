import { expect, test } from 'vitest';
import * as D from './drs';
import { usEntries } from './search';
import type { Data, UsRow } from './us';

const row = (id: string, data: Data, parent?: string, at = '2027-01-01T10:00:00.000Z'): UsRow => ({ id, kind: 'item', mine: true, data, parent, at, updatedAt: at });
const bit = (id: string, pos: number | undefined, f: Partial<D.Bit> = {}): D.Bit => ({ id, title: id, block: 'scene', pos, at: '', ...f });

test('a capa e o que está dentro voltam iguais do us', () => {
  const head = D.drOf(row('a', D.drData({ name: 'Ilha', tone: 3, photo: 'p' })));
  expect(head).toMatchObject({ id: 'a', name: 'Ilha', tone: 3, photo: 'p' });
  const b = D.bitOf(row('b', D.bitData({ block: 'scene', title: 'Oi', when: 'inverno', note: 'texto' }), 'a'));
  expect(b).toMatchObject({ id: 'b', block: 'scene', title: 'Oi', when: 'inverno', note: 'texto' });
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
test('a busca leva para a dr certa', () => {
  const items = [row('a', D.drData({ name: 'Ilha' })), row('c', D.bitData({ block: 'who', title: 'Nina' }), 'a')];
  expect(usEntries(items).map((e) => e.to)).toEqual(['/us/drs/a', '/us/drs/a/c']);
});
test('a ficha muda, ganha e perde linhas', () => {
  expect(D.setPair(undefined, 'Idade', ' 30 ')).toEqual([['Idade', '30']]);
  expect(D.setPair([['Idade', '30'], ['Medo', 'mar']], 'Idade', '31')).toEqual([['Idade', '31'], ['Medo', 'mar']]);
  expect(D.setPair([['Idade', '30']], 'Idade', '')).toBeUndefined();
});
test('o laço aparece nos dois perfis', () => {
  const people = [bit('a', 1, { block: 'who', ties: [['b', 'irmã mais velha']] }), bit('b', 2, { block: 'who' })];
  expect(D.tiesOf(people, 'a')).toMatchObject([{ mine: 'irmã mais velha' }]);
  expect(D.tiesOf(people, 'b')).toMatchObject([{ theirs: 'irmã mais velha' }]);
});
