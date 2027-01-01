import { describe, expect, it } from 'vitest';
import * as A from './actions';
import { settingsOf, type Db, type Rec } from './model';
import { setPhoto } from './photo';
import * as W from './widgets';

let n = 0;
const c = A.makeCtx(new Date('2027-01-04T15:00:00'), () => `id${++n}`);
const put = (db: Db, recs: Rec[]): Db => { const m = new Map(db); for (const r of recs) m.set(r.id, r); return m; };
const home = (db: Db) => W.homeOf(settingsOf(db));

describe('cartões da tela Hoje', () => {
  it('põe, muda de tamanho, troca de lugar e tira', () => {
    let db: Db = put(new Map(), W.addWidget(new Map(), c, 'photo'));
    const photo = home(db).at(-1)!;
    expect(photo).toMatchObject({ type: 'photo', w: 1, h: 2 });
    db = put(db, W.setWidget(db, c, photo.id, { w: 9, h: 0 }));
    expect(home(db).at(-1)).toMatchObject({ w: 4, h: 1 });
    db = put(db, W.orderWidgets(db, c, W.reorder(home(db), photo.id, 'start').map((w) => w.id)));
    expect(home(db).map((w) => w.id).slice(0, 2)).toEqual([photo.id, 'start']);
    db = put(db, setPhoto(db, c, `w-${photo.id}`, { data: 'data:image/png;base64,AA==' }));
    const out = W.removeWidget(db, c, photo.id);
    expect(out.filter((r) => r.deletedAt).map((r) => r.kind)).toEqual(['photo']);
    expect(home(put(db, out))).toHaveLength(W.DEFAULT_HOME.length);
  });
  it('o celular tem ordem e tamanho próprios, e o computador não muda', () => {
    const phone = (db: Db) => W.homeOf(settingsOf(db), true);
    let db: Db = put(new Map(), W.addWidget(new Map(), c, 'photo'));
    const photo = home(db).at(-1)!;
    expect(phone(db).map((w) => w.type)).toEqual([...W.PHONE_HOME.map((w) => w.type), 'calendar', 'photo']);
    db = put(db, setPhoto(db, c, `w-${photo.id}`, { data: 'data:image/png;base64,AA==' }));
    const before = home(db);
    db = put(db, W.orderWidgets(db, c, [photo.id], true));
    db = put(db, W.setWidget(db, c, photo.id, { w: 4, h: 1 }, true));
    expect(phone(db)[0]).toMatchObject({ id: photo.id, w: 2, h: 1 });
    expect(home(db)).toEqual(before);
    db = put(db, W.setWidget(db, c, photo.id, { text: 'praia' }));
    expect([phone(db)[0].text, home(db).at(-1)!.text]).toEqual(['praia', 'praia']);
    const out = W.removeWidget(db, c, photo.id, true);
    expect(out.some((r) => r.kind === 'photo')).toBe(false);
    db = put(db, out);
    expect([phone(db).some((w) => w.id === photo.id), home(db).some((w) => w.id === photo.id)]).toEqual([false, true]);
  });
  it('não repete os que só fazem sentido uma vez', () => { expect(W.addWidget(new Map(), c, 'today')).toEqual([]); });
  it('mostra menos nos dias difíceis', () => {
    const s = settingsOf(new Map());
    expect(W.shownIn(W.DEFAULT_HOME, 'essential', s).map((w) => w.type)).toEqual(['start', 'today']);
    expect(W.shownIn(W.DEFAULT_HOME, 'complete', { ...s, hidden: ['habitos'] }).some((w) => w.type === 'care')).toBe(false);
  });
  it('troca a frase a cada dia e só aceita link da web', () => {
    expect([W.phraseOf('um\n\ndois', '2027-01-01'), W.phraseOf('um\n\ndois', '2027-01-02'), W.phraseOf('um\ndois', '2026-12-31')]).toEqual(['um', 'dois', 'dois']);
    expect(W.safeUrl('exemplo.com')).toBe('https://exemplo.com/');
    expect(W.safeUrl('javascript:alert(1)')).toBeUndefined();
  });
});
