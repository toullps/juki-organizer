import { describe, expect, it } from 'vitest';
import * as A from './actions';
import { settingsOf, type Db, type Rec } from './model';
import { dropCat, joinNote, nextTone, noteCats, saveCat, splitNote, TITLE_MAX } from './notes';

const c = A.makeCtx(new Date('2027-01-01T12:00:00-03:00'));
const put = (db: Db, recs: Rec[]): Db => new Map([...db, ...recs.map((r) => [r.id, r] as const)]);

describe('título e texto', () => {
  it('a primeira linha é o título e tudo volta igual', () => {
    expect(splitNote('bolo\n3 ovos\n2 cenouras')).toEqual({ title: 'bolo', body: '3 ovos\n2 cenouras' });
    for (const t of ['', 'bolo', 'bolo\n3 ovos', '\nsem título\nsegunda', 'bolo\n\n3 ovos']) { const { title, body } = splitNote(t); expect(joinNote(title, body)).toBe(t); }
  });
  it('texto sem título não vira título ao salvar', () => expect(splitNote(joinNote('', 'um\ndois'))).toEqual({ title: '', body: 'um\ndois' }));
  it('um parágrafo longo fica no texto, inteiro', () => {
    const long = 'a'.repeat(TITLE_MAX + 1);
    expect(splitNote(long)).toEqual({ title: '', body: long });
    expect(splitNote(joinNote('', long)).body).toBe(long);
  });
});
describe('categorias', () => {
  const note = (text: string, folder?: string) => ({ ...A.newNote(c, text), folder });
  it('as pastas antigas já aparecem com cores diferentes', () => {
    const cats = noteCats(put(new Map(), [note('a', 'receitas'), note('b', 'ideias')]));
    expect(cats.map((x) => x.name)).toEqual(['ideias', 'receitas']);
    expect(new Set(cats.map((x) => x.tone)).size).toBe(2);
  });
  it('criar, trocar nome e cor, apagar sem perder anotação', () => {
    let db = put(new Map(), [note('a', 'receitas')]);
    db = put(db, saveCat(db, c, undefined, { name: 'ideias', tone: 1 }));
    expect(noteCats(db)).toHaveLength(2);
    db = put(db, saveCat(db, c, 'receitas', { name: 'cozinha', tone: 6 }));
    expect(A.notesOf(db)[0].folder).toBe('cozinha');
    expect(noteCats(db).find((x) => x.name === 'cozinha')?.tone).toBe(6);
    db = put(db, dropCat(db, c, 'cozinha'));
    expect(A.notesOf(db)[0]).toMatchObject({ text: 'a', folder: undefined });
    expect(settingsOf(db).noteCats).toEqual([{ name: 'ideias', tone: 1 }]);
  });
  it('não cria duas vezes a mesma e sempre acha uma cor', () => {
    let db: Db = put(new Map(), saveCat(new Map(), c, undefined, { name: 'Ideias', tone: 1 }));
    db = put(db, saveCat(db, c, undefined, { name: 'ideias', tone: 2 }));
    expect(noteCats(db)).toEqual([{ name: 'ideias', tone: 2 }]);
    expect(nextTone(Array.from({ length: 12 }, (_, i) => ({ name: `${i}`, tone: i % 10 })))).toBeTypeOf('number');
  });
});
