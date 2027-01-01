import { expect, it } from 'vitest';
import { blend, fromOpenLibrary, fromSteam, fromTvmaze, fromWiki, sure } from './covers';

it('capas: lê cada fonte e ignora o que veio sem imagem', () => {
  expect(fromOpenLibrary({ docs: [{ title: 'Lua', cover_i: 7, author_name: ['Ana'] }, { title: 'Sem capa' }] })).toMatchObject([{ title: 'Lua', by: 'Ana', image: 'https://covers.openlibrary.org/b/id/7-L.jpg' }]);
  expect(fromWiki({ query: { pages: { 1: { title: 'Atriz', index: 1, thumbnail: { source: 'https://a.example/a.jpg' } }, 2: { title: 'Lua (filme)', index: 2, thumbnail: { source: 'https://a.example/l.jpg' } }, 3: { title: 'Lua', index: 3 }, 4: { title: 'Moon', index: 4, thumbnail: { source: 'https://u.example/wikipedia/pt/m.jpg', width: 200, height: 300 } } } } }, 'lua').map((h) => h.title)).toEqual(['Lua', 'Moon']);
  expect(fromTvmaze([{ show: { name: 'Mar', image: { original: 'http://b.example/m.jpg' } } }, { show: { name: 'Nada', image: null } }])).toMatchObject([{ title: 'Mar', image: 'https://b.example/m.jpg' }]);
  expect(fromSteam({ items: [{ id: 3, name: 'Sol' }, { name: 'x' }] })).toEqual([{ id: 3, title: 'Sol' }]);
  expect([fromWiki(undefined, 'x'), fromTvmaze({}), fromOpenLibrary({ docs: 'x' })]).toEqual([[], [], []]);
});
it('capas: sozinho, só aceita o nome certo', () => {
  const h = (title: string, by?: string) => ({ title, by, image: `https://x.example/${title}${by ?? ''}` });
  expect(sure({ title: 'a lua' }, [h('A Lua de Mel'), h('A Lua')])?.title).toBe('A Lua');
  expect(sure({ title: 'Lua' }, [h('Lua: uma história')])?.title).toBe('Lua: uma história');
  expect(sure({ title: 'Lua' }, [h('Luar')])).toBeUndefined();
  expect(sure({ title: 'Lua', creator: 'Ana' }, [h('Lua', 'Bia'), h('Lua', 'Ana Reis')])?.by).toBe('Ana Reis');
  expect(sure({ title: 'Lua', creator: 'Ana' }, [h('Lua', 'Bia')])).toBeUndefined();
  const dune = fromOpenLibrary({ docs: [{ title: 'Duna', cover_i: 1, author_name: ['Outra'], edition_count: 1 }, { title: 'Dune', cover_i: 2, author_name: ['Frank'], edition_count: 90, editions: { docs: [{ title: 'Duna', cover_i: 3 }] } }] });
  expect(sure({ title: 'duna' }, dune)).toMatchObject({ by: 'Frank', image: 'https://covers.openlibrary.org/b/id/3-L.jpg' });
  expect(sure({ title: 'duna' }, [{ ...h('Duna', 'Outra'), known: 1 }, { ...h('Dune', 'Frank'), known: 90 }])).toBeUndefined();
  expect(blend('mar', [h('Maré'), h('Mar')], [h('Maré')]).map((x) => x.title)).toEqual(['Mar', 'Maré']);
});
