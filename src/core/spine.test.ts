import { expect, it } from 'vitest';
import { clothOf, colorsOf, contrast, spineLines, type RGB } from './spine';

const num = (s: string) => s.match(/\d+/g)!.map(Number) as RGB;
it('lombada: cores da capa, sempre legíveis', () => {
  const px = Array.from({ length: 100 }, (_, i) => (i % 10 < 7 ? [20, 60, 120, 255] : [240, 200, 90, 255])).flat();
  const colors = colorsOf(px, 10);
  expect(colors).toEqual([[20, 60, 120], [240, 200, 90]]);
  expect(clothOf(colors)).toMatchObject({ base: 'rgb(20 60 120)', ink: 'rgb(240 200 90)' });
  expect(clothOf(colors, 1)!.base).toBe('rgb(240 200 90)');
  for (const c of [[128, 128, 128], [255, 0, 0], [250, 250, 250], [0, 0, 0], [110, 140, 90]] as RGB[]) { const k = clothOf([c])!; expect(contrast(num(k.base), num(k.ink))).toBeGreaterThan(4.1); }
  expect(clothOf([])).toBeUndefined();
});
it('lombada: o nome cabe inteiro, em linhas parecidas', () => {
  expect(spineLines('Duna', 15)).toEqual(['Duna']);
  const t = spineLines('Um nome bem comprido para uma série', 15);
  expect(t.join(' ')).toBe('Um nome bem comprido para uma série');
  expect(t.length).toBeLessThanOrEqual(3);
  expect(spineLines('a'.repeat(40), 15).join('')).toBe('a'.repeat(40));
  expect(spineLines('palavra '.repeat(40), 15)).toHaveLength(5);
  expect(spineLines('', 15)).toEqual(['']);
});
