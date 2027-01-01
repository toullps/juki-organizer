import { describe, expect, it } from 'vitest';
import { cutOk, doodleOf, frame, outline, plateOf, tidy, CIRCLE } from './plate';

const N = 80;
const draw = (f: (x: number, y: number) => boolean) => Float32Array.from({ length: N * N }, (_, i) => (f(i % N, Math.floor(i / N)) ? 1 : 0));
describe('pratinhos', () => {
  it('acha o desenho pela palavra que vem primeiro', () => expect(['Arroz, tipo 1, cozido', 'bolo de banana', 'Pão, trigo, francês', 'café com leite', 'Maçã', 'coisa nova'].map(doodleOf)).toEqual(['arroz', 'bolo', 'pao', 'cafe', 'maca', 'prato']));
  it('usa a escolha da pessoa e ignora nome desconhecido', () => {
    expect(plateOf('lunch', false)).toEqual({ plate: 'redondo', scene: 'azul' });
    expect(plateOf('dinner', true)).toEqual({ plate: 'redondo', scene: 'lilas' });
    expect(plateOf('lunch', false, { plate: 'nuvem', scene: 'morangos' })).toEqual({ plate: 'nuvem', scene: 'azul' });
  });
});
describe('recorte', () => {
  it('fica só a comida: sem cisco e sem buraco', () => {
    const m = draw((x, y) => (Math.hypot(x - 40, y - 40) < 20 && Math.hypot(x - 40, y - 40) > 4) || (x < 3 && y < 3));
    expect(tidy(m, N)).toBeCloseTo((Math.PI * 400) / (N * N), 1);
    expect([m[0], m[40 * N + 40]]).toEqual([0, 1]);
    const loops = outline(m, N), f = frame(loops, 800, 400);
    expect(loops).toHaveLength(1);
    expect(f.side).toBeGreaterThan(390); expect(f.side).toBeLessThan(430);
    expect(cutOk(f.cut)).toBe(true); expect(f.cut.length).toBeLessThan(900);
  });
  it('comida que encosta na borda também fecha, e duas partes viram dois contornos', () => {
    expect(outline(draw((x) => x < 30), N)).toHaveLength(1);
    expect(outline(draw((x, y) => Math.hypot(x - 20, y - 40) < 12 || Math.hypot(x - 60, y - 40) < 12), N)).toHaveLength(2);
  });
  it('só aceita contorno de verdade', () => expect([CIRCLE, 'M0 0"/><script>', '', undefined].map(cutOk)).toEqual([true, false, false, false]));
});
