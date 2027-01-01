import { expect, it } from 'vitest';
import { askFor, pickCover, type Found } from './capas';

const f = (type: Found['type'], title: string, artist: string, image = `${title}.jpg`): Found => ({ type, title, artist, image });
it('capa: só aceita quando é a música certa', () => {
  const song = { kind: 'song', title: 'Noite (feat. Nico)', artist: 'Lia' } as const;
  expect(askFor(song)).toBe('Noite Lia');
  expect(pickCover(song, [f('track', 'Outra', 'Lia'), f('track', 'NOITE', 'Lia, Nico', 'certa')])).toBe('certa');
  expect(pickCover(song, [f('track', 'Noite', 'Outra Pessoa')])).toBeUndefined();
  expect(pickCover(song, [{ ...f('track', 'Noite', 'Lia'), image: undefined }])).toBeUndefined();
});
it('capa: nomes em outro alfabeto, álbum e artista', () => {
  expect(pickCover({ kind: 'song', title: 'Soul', artist: '소녀시대' }, [f('track', 'Soul', "Girls' Generation", 'a')])).toBe('a');
  expect(pickCover({ kind: 'album', title: 'Lua', artist: 'Lia & Nico' }, [f('track', 'Lua', 'Lia', 'faixa'), f('album', 'Lua', 'Lia', 'disco')])).toBe('disco');
  expect(pickCover({ kind: 'artist', title: '', artist: 'LIA' }, [f('track', 'x', 'Nico', 'n'), f('album', 'y', 'Lia', 'l')])).toBe('l');
  const a = (name: string) => f('artist', name, name, `${name}.foto`);
  expect(pickCover({ kind: 'artist', title: '', artist: 'LIA' }, [a('Liam'), a('Lia')])).toBe('Lia.foto');
  expect(pickCover({ kind: 'artist', title: '', artist: 'LIA' }, [a('Liam')])).toBeUndefined();
  expect(pickCover({ kind: 'artist', title: '', artist: '소녀시대' }, [a("Girls' Generation")])).toBe("Girls' Generation.foto");
});
