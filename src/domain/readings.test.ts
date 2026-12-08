import { describe, expect, it } from 'vitest';
import type { AppData, ReadingItem } from '@/types';
import { emptyData } from '@/data/seed';
import { filterReadings, knownCharacters, readingCategories, renameCategory, splitNames } from './readings';

const r = (p: Partial<ReadingItem>): ReadingItem => ({ id: Math.random().toString(36), kind: 'fanfic', title: 'X', characters: [], categories: [], moodboardFileIds: [], status: 'lendo', createdAt: '', updatedAt: '', ...p });

describe('Leituras', () => {
  it('nomes de personagens separados por vírgula, sem repetir', () => {
    expect(splitNames('Harry, Draco ,  hermione', ['Draco'])).toEqual(['Draco', 'Harry', 'hermione']);
    expect(splitNames('Hermione; HERMIONE\nRony')).toEqual(['Hermione', 'Rony']);
  });

  it('sugestões de personagens pelos mais usados', () => {
    expect(knownCharacters([r({ characters: ['Draco', 'Harry'] }), r({ characters: ['draco'] })])).toEqual(['Draco', 'Harry']);
  });

  it('filtros: tipo, status, categoria, personagem e busca', () => {
    const items = [
      r({ title: 'Amor em Hogwarts', categories: ['Enemies to lovers'], characters: ['Draco', 'Harry'] }),
      r({ title: 'Duna', kind: 'livro', status: 'lido', author: 'Frank Herbert' }),
      r({ title: 'Café AU', categories: ['AU', 'Fluff'], characters: ['Hermione'], status: 'quero-ler' }),
    ];
    expect(filterReadings(items, { kind: 'livro' }).map((x) => x.title)).toEqual(['Duna']);
    expect(filterReadings(items, { category: 'fluff' }).map((x) => x.title)).toEqual(['Café AU']);
    expect(filterReadings(items, { character: 'draco' }).map((x) => x.title)).toEqual(['Amor em Hogwarts']);
    expect(filterReadings(items, { q: 'herbert' }).map((x) => x.title)).toEqual(['Duna']);
    expect(filterReadings(items, { q: 'hermione', status: 'quero-ler' })).toHaveLength(1);
  });

  it('categorias criadas por você: renomear e apagar em todas as leituras', () => {
    const d: AppData = { ...emptyData(), readingCategories: ['AU', 'Fluff'], readings: [r({ categories: ['AU', 'Angst'] }), r({ categories: ['Fluff', 'AU'] })] };
    expect(readingCategories(d)).toEqual(['AU', 'Fluff', 'Angst']);
    renameCategory(d, 'au', 'Universo alternativo');
    expect(d.readings!.map((x) => x.categories)).toEqual([['Universo alternativo', 'Angst'], ['Fluff', 'Universo alternativo']]);
    renameCategory(d, 'Fluff', '');
    expect(d.readings![1].categories).toEqual(['Universo alternativo']);
    expect(d.readingCategories).toEqual(['Universo alternativo']);
  });

  it('renomear para uma categoria que já existe junta as duas', () => {
    const d: AppData = { ...emptyData(), readingCategories: ['AU', 'Alternativo'], readings: [r({ categories: ['AU', 'Alternativo'] })] };
    renameCategory(d, 'AU', 'Alternativo');
    expect(d.readings![0].categories).toEqual(['Alternativo']);
    expect(d.readingCategories).toEqual(['Alternativo']);
  });
});
