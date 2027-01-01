import { expect, it } from 'vitest';
import { blend, fromApple, fromOpenLibrary, fromSteam, fromTvmaze, sure } from './covers';

it('capas: lê cada fonte e ignora o que veio sem imagem', () => {
  expect(fromOpenLibrary({ docs: [{ title: 'Lua', cover_i: 7, author_name: ['Ana'] }, { title: 'Sem capa' }] })).toEqual([{ title: 'Lua', by: 'Ana', image: 'https://covers.openlibrary.org/b/id/7-L.jpg' }]);
  expect(fromApple({ results: [{ trackName: 'Lua', artistName: 'Ana', artworkUrl100: 'https://a.example/x.jpg/100x100bb.jpg' }] })[0].image).toBe('https://a.example/x.jpg/600x900bb.jpg');
  expect(fromTvmaze([{ show: { name: 'Mar', image: { original: 'http://b.example/m.jpg' } } }, { show: { name: 'Nada', image: null } }])).toEqual([{ title: 'Mar', image: 'https://b.example/m.jpg', by: undefined }]);
  expect(fromSteam({ items: [{ id: 3, name: 'Sol' }, { name: 'x' }] })).toEqual([{ id: 3, title: 'Sol' }]);
  expect([fromApple(undefined), fromTvmaze({}), fromOpenLibrary({ docs: 'x' })]).toEqual([[], [], []]);
});
it('capas: sozinho, só aceita o nome certo', () => {
  const h = (title: string, by?: string) => ({ title, by, image: `https://x.example/${title}${by ?? ''}` });
  expect(sure({ title: 'a lua' }, [h('A Lua de Mel'), h('A Lua')])?.title).toBe('A Lua');
  expect(sure({ title: 'Lua' }, [h('Lua: uma história')])?.title).toBe('Lua: uma história');
  expect(sure({ title: 'Lua' }, [h('Luar')])).toBeUndefined();
  expect(sure({ title: 'Lua', creator: 'Ana' }, [h('Lua', 'Bia'), h('Lua', 'Ana Reis')])?.by).toBe('Ana Reis');
  expect(sure({ title: 'Lua', creator: 'Ana' }, [h('Lua', 'Bia')])).toBeUndefined();
  expect(blend('mar', [h('Maré'), h('Mar')], [h('Maré')]).map((x) => x.title)).toEqual(['Mar', 'Maré']);
});
