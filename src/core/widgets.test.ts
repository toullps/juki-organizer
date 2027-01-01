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
    db = put(db, W.placeWidgets(db, c, W.moveTo(W.pack(home(db), 4), photo.id, 0, () => false, 4)));
    expect(home(db).map((w) => w.id).slice(0, 2)).toEqual([photo.id, 'start']);
    db = put(db, setPhoto(db, c, `w-${photo.id}`, { data: 'data:image/png;base64,AA==' }));
    const out = W.removeWidget(db, c, photo.id);
    expect(out.filter((r) => r.deletedAt).map((r) => r.kind)).toEqual(['photo']);
    expect(home(put(db, out))).toHaveLength(W.DEFAULT_HOME.length);
  });
  it('o celular tem ordem e tamanho próprios, e o computador não muda', () => {
    const phone = (db: Db) => W.homeOf(settingsOf(db), true);
    // Como nas contas antigas: só o computador arrumado, e o celular acompanhando.
    let db: Db = put(new Map(), A.saveSettings(new Map(), c, { home: [...W.DEFAULT_HOME, { id: 'f1', type: 'photo', w: 1, h: 2 }] }));
    const photo = home(db).at(-1)!;
    expect(phone(db).map((w) => w.type)).toEqual([...W.PHONE_HOME.map((w) => w.type), 'calendar', 'photo']);
    db = put(db, setPhoto(db, c, `w-${photo.id}`, { data: 'data:image/png;base64,AA==' }));
    const before = home(db);
    db = put(db, W.placeWidgets(db, c, W.moveTo(W.pack(phone(db), 2), photo.id, 0, () => false, 2), true));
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
  it('arrumar uma tela pela primeira vez não muda a outra', () => {
    const both = (db: Db) => [home(db), W.homeOf(settingsOf(db), true)], db: Db = new Map();
    const [pc, cel] = both(db);
    for (const change of [W.addWidget(db, c, 'photo'), W.removeWidget(db, c, 'water'), W.removeWidget(db, c, 'calendar'), W.setWidget(db, c, 'today', { w: 4, tone: 2 })]) expect(both(put(db, change))[1]).toEqual(cel);
    for (const change of [W.addWidget(db, c, 'photo', true), W.removeWidget(db, c, 'water', true), W.setWidget(db, c, 'today', { h: 2, tone: 2 }, true)]) expect(both(put(db, change))[0]).toEqual(pc);
  });
  it('dá lugar fixo a cada cartão e ninguém fica em cima de ninguém', () => {
    const at = (l: W.Placed[]) => l.map((w) => `${w.id} ${w.x},${w.y}`), pc = W.pack(W.DEFAULT_HOME, 4);
    expect(at(pc)).toEqual(['start 0,0', 'calendar 2,0', 'today 0,1', 'care 0,3', 'water 0,4']);
    expect(at(W.pack(pc, 4))).toEqual(at(pc));
    // Lado a lado troca; em cima ou embaixo passa de um para o outro.
    expect(at(W.moveTo(pc, 'calendar', 0, () => false, 4, 'start')).slice(0, 2)).toEqual(['calendar 0,0', 'start 2,0']);
    expect(at(W.nudge(pc, 'water', 'right', 4)!).at(-1)).toBe('water 1,4');
    expect(at(W.nudge(pc, 'start', 'down', 4)!).slice(0, 3)).toEqual(['today 0,0', 'calendar 2,0', 'start 0,2']);
    const cel = W.pack(W.PHONE_HOME, 2);
    expect(at(W.nudge(cel, 'next', 'left', 2)!).slice(1, 3)).toEqual(['next 0,1', 'start 1,1']);
    expect([W.nudge(cel, 'today', 'left', 2), W.nudge(cel, 'today', 'up', 2)]).toEqual([undefined, undefined]);
    for (const [list, cols] of [[pc, 4], [cel, 2]] as const) for (const w of list) for (const over of list) for (let x = 0; x < cols; x++) {
      const out = W.moveTo(list, w.id, x, (o) => o.y <= over.y, cols, over.id), seen = new Set<string>();
      expect(out).toHaveLength(list.length);
      for (const o of out) for (let i = 0; i < o.w; i++) for (let j = 0; j < o.h; j++) { const k = `${o.x + i},${o.y + j}`; expect(o.x + i < cols && !seen.has(k)).toBe(true); seen.add(k); }
    }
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
