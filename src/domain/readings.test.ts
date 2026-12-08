import { describe, expect, it } from 'vitest';
import type { AppData, ReadingItem } from '@/types';
import { emptyData } from '@/data/seed';
import { filterReadings, knownCharacters, readingCategories, renameCategory, splitNames } from './readings';
import { applyLinkFic, cleanTitle, parseAo3Clipboard, parseAo3Text, splitGluedNames } from './readings';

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

describe('Leituras: preencher pelo link', () => {
  const base = { id: 'x', kind: 'fanfic' as const, title: '', characters: ['Hinata'], categories: [], moodboardFileIds: [], status: 'lendo' as const, createdAt: '', updatedAt: '' };
  it('soma personagens, marca só categorias que já existem e não apaga o que foi escrito', () => {
    const out = applyLinkFic({ ...base, author: 'eu mesma' }, {
      title: 'Sol de inverno', authors: ['autora_x'], fandoms: ['Haikyuu!!'],
      characters: ['hinata', 'Kageyama Tobio', 'Oikawa Tooru (Haikyuu!!)'], tags: ['Slow Burn', 'Angst'], summary: 'Resumo.',
    }, ['AU', 'Slow burn', 'Fluff']);
    expect(out).toMatchObject({ title: 'Sol de inverno', author: 'eu mesma', fandom: 'Haikyuu!!', characters: ['Hinata', 'Kageyama Tobio', 'Oikawa Tooru'], categories: ['Slow burn'], summary: 'Resumo.' });
  });
  it('limpa o nome do site do título', () => {
    expect(cleanTitle('Minha fic - Spirit Fanfics e Histórias')).toBe('Minha fic');
    expect(cleanTitle('Outra - Wattpad')).toBe('Outra');
  });
});

describe('Leituras: texto copiado do AO3', () => {
  const desktop = `Rating:
    Teen And Up Audiences
Archive Warning:
    No Archive Warnings Apply
Category:
    M/M
Fandom:
    Haikyuu!!
Relationship:
    Hinata Shouyou/Kageyama Tobio
Characters:
    Hinata Shouyou, Kageyama Tobio, Oikawa Tooru (Haikyuu!!)
Additional Tags:
    Slow Burn, Fluff
Language:
    English
Stats:
    Published:
    2020-01-01
    Words:
    12,345
    Chapters:
    3/10
    Kudos:
    500

Sol de inverno
autora_x
Summary:

Primeira linha.

Segunda.

Notes:
nota da autora
Chapter 1
texto`;
  it('lê a página copiada no computador', () => {
    expect(parseAo3Text(desktop)).toEqual({ title: 'Sol de inverno', authors: ['autora_x'], fandoms: ['Haikyuu!!'], characters: ['Hinata Shouyou', 'Kageyama Tobio', 'Oikawa Tooru (Haikyuu!!)'], tags: ['Slow Burn', 'Fluff'], summary: 'Primeira linha.\n\nSegunda.' });
  });
  it('lê com rótulo e valor na mesma linha (celular)', () => {
    const phone = `Rating: General Audiences\nFandoms: Harry Potter - J. K. Rowling\nCharacters: Hermione Granger, Draco Malfoy\nAdditional Tags: Enemies to Lovers\nStats: Published: 2021-05-05 Words: 5,000 Chapters: 1/1\nUma fic\nfulana\nSummary:\nResumo curto.\nWork Text:\nera uma vez`;
    expect(parseAo3Text(phone)).toMatchObject({ fandoms: ['Harry Potter - J. K. Rowling'], characters: ['Hermione Granger', 'Draco Malfoy'], tags: ['Enemies to Lovers'], summary: 'Resumo curto.', title: 'Uma fic', authors: ['fulana'] });
  });
  it('ignora texto que não é do AO3', () => {
    expect(parseAo3Text('https://archiveofourown.org/works/1')).toBeUndefined();
  });
});

describe('Leituras: nomes grudados do AO3', () => {
  it('separa os nomes que vêm sem vírgula', () => {
    expect(splitGluedNames('Nakakita YumaTaki (&TEAM)Byun Euijoo | EJWang Yixiang | NicholasMurata FumaK (&TEAM)Harua (&TEAM)Hirota Riki | MakiAsakura Jo (&TEAM)')).toEqual([
      'Nakakita Yuma', 'Taki (&TEAM)', 'Byun Euijoo | EJ', 'Wang Yixiang | Nicholas', 'Murata Fuma', 'K (&TEAM)', 'Harua (&TEAM)', 'Hirota Riki | Maki', 'Asakura Jo (&TEAM)',
    ]);
    expect(splitGluedNames('Minerva McGonagall')).toEqual(['Minerva McGonagall']);
  });
  it('prefere o HTML copiado, que separa cada personagem', () => {
    const html = '<dd class="character tags" style="x"><ul class="commas"><li><a class="tag" href="/t">Taki (&amp;TEAM)</a></li><li><a class="tag" href="/t">Lee TaeYong</a></li></ul></dd>';
    expect(parseAo3Clipboard(html, 'Fandom: &TEAM\nCharacters: Taki (&TEAM)Lee TaeYong')?.characters).toEqual(['Taki (&TEAM)', 'Lee TaeYong']);
  });
});
