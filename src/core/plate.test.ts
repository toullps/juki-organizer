import { describe, expect, it } from 'vitest';
import { cutOk, doodleOf, plateOf, CIRCLE } from './plate';

describe('pratinhos', () => {
  it('acha o desenho pela palavra que vem primeiro', () => expect(['Arroz, tipo 1, cozido', 'bolo de banana', 'Pão, trigo, francês', 'café com leite', 'Maçã', 'coisa nova'].map(doodleOf)).toEqual(['arroz', 'bolo', 'pao', 'cafe', 'maca', 'prato']));
  it('usa a escolha da pessoa e ignora nome desconhecido', () => {
    expect(plateOf('lunch', false)).toEqual({ plate: 'redondo', scene: 'azul' });
    expect(plateOf('dinner', true)).toEqual({ plate: 'redondo', scene: 'lilas' });
    expect(plateOf('lunch', false, { plate: 'nuvem', scene: 'morangos' })).toEqual({ plate: 'nuvem', scene: 'azul' });
  });
});
describe('fotos antigas', () => {
  it('só aceita contorno de verdade', () => expect([CIRCLE, 'M0 0"/><script>', '', undefined].map(cutOk)).toEqual([true, false, false, false]));
});
