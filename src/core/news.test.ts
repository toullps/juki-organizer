import { describe, expect, it } from 'vitest';
import { newsOf } from './news';
import type { Data, UsKind, UsRow } from './us';

const T = '2027-01-04T10:00:00.000Z', LATER = '2027-01-04T11:00:00.000Z';
const row = (id: string, kind: UsKind, data: Data, x: Partial<UsRow> = {}): UsRow => ({ id, kind, mine: false, data, at: T, updatedAt: T, ...x });
const news = (was: UsRow[], now: UsRow[]) => newsOf(was, now, 'eu', '2027-01-04');
const edit = (r: UsRow, data: Data): UsRow => ({ ...r, data: { ...r.data, ...data }, updatedAt: LATER });

describe('novidades do us', () => {
  it('avisa post, resposta e reação da outra pessoa, e nada do que é meu', () => {
    const mine = row('p', 'post', { text: 'oi' }, { mine: true });
    expect(news([], [mine])).toEqual([]);
    expect(news([mine], [mine, row('q', 'post', { text: 'olha isso' }), row('r', 'reply', { text: 'kkk' }, { parent: 'p' }), row('e', 'react', { emoji: '🖤' }, { parent: 'p' })])).toMatchObject([
      { text: 'postou no feed', body: 'olha isso', to: '/us' }, { text: 'respondeu você', body: 'kkk' }, { text: 'reagiu 🖤 ao seu post', body: 'oi' }]);
  });
  it('no que os dois mudam, conta quem mexeu por último', () => {
    const film = row('f', 'item', { list: 'Filmes', title: 'Parasita' }, { mine: true });
    expect(news([film], [edit(film, { done: true, who: 'ela' })])).toMatchObject([{ text: 'marcou Parasita', to: '/us/listas' }]);
    expect(news([film], [edit(film, { done: true, who: 'eu' })])).toEqual([]);
    expect(news([{ ...film, mine: false }], [edit({ ...film, mine: false }, { done: true })])).toEqual([]);
  });
  it('plano proposto, aceito e mudado', () => {
    const start = '2027-01-08T23:00:00.000Z', plan = row('p', 'plan', { title: 'Filme', start, by: 'eu' }, { mine: true });
    expect(news([], [{ ...plan, mine: false }])[0]).toMatchObject({ text: 'propôs um plano', to: '/us/planos' });
    expect(news([plan], [plan, row('answer:p:ela', 'answer', { yes: true, start }, { parent: 'p' })])[0].text).toBe('aceitou o seu plano');
    expect(news([plan], [edit(plan, { off: true, who: 'ela' })])[0].text).toBe('cancelou um plano');
  });
  it('não mostra a resposta da semana antes da minha, nem o que roda sozinho', () => {
    const ask = row('ask:2027-01-03:ela', 'item', { list: 'ask', text: 'segredo' });
    expect(JSON.stringify(news([], [ask]))).not.toContain('segredo');
    expect(news([ask], [ask, row('ask:2027-01-03:eu', 'item', { list: 'ask', text: 'x' }, { mine: true })])).toEqual([]);
    expect(news([], [row('busy:ela', 'busy', { spans: [] }), row('walk:ela', 'item', { list: 'walk', steps: 2 }), row('lastfm', 'item', { list: 'lastfm', title: 'x' })])).toEqual([]);
  });
  it('várias coisas no mesmo projeto viram um aviso só, e mudar a ordem não avisa', () => {
    const head = row('j', 'item', { list: 'proj', title: 'Viagem' }), e = (id: string, pos: number) => row(id, 'item', { list: 'proj', title: id, entry: { block: 'next', pos } }, { parent: 'j' });
    expect(news([], [e('a', 1), head, e('b', 2)])).toEqual([{ key: 'j', text: 'criou um projeto para vocês', body: 'Viagem e mais 2', to: '/us/projetos/j', soft: false }]);
    expect(news([head, e('a', 1)], [head, edit(e('a', 1), { entry: { block: 'next', pos: 5 }, who: 'ela' })])).toEqual([]);
  });
});
