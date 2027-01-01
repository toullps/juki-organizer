import { describe, expect, it } from 'vitest';
import * as A from './actions';
import { isDay } from './dates';
import { eventsOn, nextEvent } from './items';
import * as K from './kpop';
import { all, get, settingsOf, type Db, type Rec } from './model';
import { daySummary } from './reminders';

let n = 0;
const c = A.makeCtx(new Date('2027-01-04T15:00:00'), () => `id${++n}`);
const put = (db: Db, recs: Rec[]): Db => { const m = new Map(db); for (const r of recs) m.set(r.id, r); return m; };
const T = '2027-01-04';
/** O dia e a hora deste computador para um horário de Seul. */
const here = (iso: string) => { const x = A.makeCtx(new Date(iso)); return { date: x.today, time: x.time }; };

describe('agenda de K-pop', () => {
  it('tem datas válidas, artistas conhecidos e fonte em tudo', () => {
    const list = K.kpopItems(new Map());
    expect(list.length).toBeGreaterThan(100);
    for (const i of list) { expect(isDay(i.day), i.id).toBe(true); expect(i.src, i.id).toMatch(/^https:/); if (i.end) expect(i.end > i.day, i.id).toBe(true); }
  });
  it('acompanhar põe na agenda uma vez só, e dá para voltar atrás', () => {
    let db: Db = new Map();
    const find = () => K.kpopItems(db).find((i) => i.id === 'txt-01-07')!;
    db = put(db, K.toggleFollow(db, c, find()));
    expect(all(db, 'event')).toMatchObject([{ id: 'kp:txt-01-07', area: 'K-pop', date: '2027-01-07', endDate: '2027-01-08' }]);
    expect(K.kpopItems(db).filter((i) => i.title === find().title)).toHaveLength(1);
    db = put(db, K.toggleFollow(db, c, find()));
    expect(all(db, 'event')).toHaveLength(0);
    db = put(db, K.toggleFollow(db, c, find()));
    expect(get(db, 'event', 'kp:txt-01-07')).toBeTruthy();
  });
  it('o que é de K-pop fica fora da agenda, mas entra no resumo', () => {
    let db: Db = new Map();
    db = put(db, K.toggleFollow(db, c, K.kpopItems(db).find((i) => i.id === 'gda-1')!));
    const day = all(db, 'event')[0].date;
    expect(eventsOn(db, day)).toHaveLength(0);
    expect(nextEvent(db, T, '10:00')).toBeUndefined();
    expect(daySummary(db, day, day)).toContain('Golden Disc');
  });
  it('põe as faixas em fileiras sem sobrepor', () => {
    const list = K.kpopItems(new Map());
    const bars = K.bars(list, '2027-01-03', '2027-01-09');
    for (const a of bars) for (const b of bars) if (a !== b && a.lane === b.lane) expect(a.from + a.size <= b.from || b.from + b.size <= a.from).toBe(true);
    expect(K.bars(list, '2027-01-10', '2027-01-16').find((b) => b.item.id === 'jxj-01-08')).toMatchObject({ from: 0, size: 1, came: true, goes: false });
  });
  it('separa utts de grupos e liga cada um ao seu grupo', () => {
    const s = (kpop?: object) => settingsOf(kpop ? put(new Map(), A.saveSettings(new Map(), c, { kpop })) : new Map());
    const f = K.following(s());
    expect(f.utts).toHaveLength(21); expect(f.groups).toHaveLength(17);
    expect([...f.utts, ...f.groups].sort()).toEqual([...K.ARTISTS].sort());
    expect(f.utts).toEqual(expect.arrayContaining(['V', 'G-Dragon', 'Changmin (Q)'])); expect(f.groups).toEqual(expect.arrayContaining(['EXO-CBX', 'NCT WISH']));
    expect([K.groupOf('V'), K.groupOf('G-Dragon'), K.groupOf('Jake'), K.groupOf('ENHYPEN'), K.groupOf('EVAN'), K.groupOf('Xiumin')]).toEqual(['BTS', 'solo', 'ENHYPEN', undefined, 'solo', 'EXO-CBX']);
    expect(K.following(s({ off: ['Jake'] })).utts).not.toContain('Jake');
    expect(K.following(s({ groups: 'ikon, evan', utts: 'jinhwan, Alguém' }))).toEqual({ groups: ['iKON', 'EVAN'], utts: ['Jinhwan', 'Alguém'] });
  });
  it('a data do grupo vale para o utt, a de outro integrante não', () => {
    const list = K.kpopItems(new Map()), of = (a: string) => list.filter((i) => K.isOf(i, a)).map((i) => i.id);
    const jay = K.nearest(list, 'Jay', T)!;
    expect(jay).toMatchObject({ act: 'ENHYPEN', city: 'Jacarta' }); expect(K.withGroup(jay, 'Jay')).toBe(true);
    expect(of('Mingyu').some((id) => id.startsWith('jxj'))).toBe(false); expect(of('SEVENTEEN')).toContain('jxj-01-08');
    expect(K.nearest(list, 'Changmin (Q)', T)).toMatchObject({ act: 'Q', day: '2027-01-16' });
    expect(K.nearest(list, 'V', T)).toMatchObject({ act: 'BTS' });
    expect(list.filter((i) => i.type === 'bday' && K.isOf(i, 'Jay')).every((i) => i.who[0] === 'Jay')).toBe(true);
    expect(K.sideOf(list.find((i) => i.act === 'Minho')!)).toBe('SHINee'); expect(K.sideOf(jay)).toBeUndefined();
  });
  it('junta as cidades de uma turnê em uma coisa só', () => {
    const list = K.upcoming(K.kpopItems(new Map()), T), all = K.tours(list), atz = all.filter((t) => t.item.name === 'ZERO TO ALL');
    expect(atz).toHaveLength(1); expect(atz[0].item.city).toBe('Incheon'); expect(atz[0].stops.length).toBeGreaterThan(5);
    expect(all.flatMap((t) => t.stops)).toHaveLength(list.length);
    expect(K.stopsOf(list, atz[0].item, T)).toEqual(atz[0].stops);
  });
  it('esconde só quando nenhum artista da data interessa', () => {
    const ids = (off: string[]) => K.kpopItems(put(new Map(), A.saveSettings(new Map(), c, { kpop: { off } }))).map((i) => i.id);
    expect(ids(['Hyunjin'])).toContain('mag-hyunjin-esquire');
    expect(ids(['Hyunjin', 'Stray Kids'])).not.toContain('mag-hyunjin-esquire');
  });
  it('quem escreveu a própria lista só vê datas dela', () => {
    const db = (kpop: object) => put(new Map(), A.saveSettings(new Map(), c, { kpop }));
    expect(K.kpopItems(db({ groups: '', utts: '' }))).toHaveLength(0);
    const mine = K.kpopItems(db({ groups: 'stray kids, Grupo Inventado', utts: '' }));
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((i) => i.who.includes('Stray Kids') && i.type !== 'bday')).toBe(true);
    const s = settingsOf(db({ groups: 'straykids\nGrupo Inventado', utts: 'hyunjin' }));
    expect(K.artistsOf(s)).toEqual(['Stray Kids', 'Grupo Inventado', 'Hyunjin']);
    expect(K.withoutDates(s)).toEqual(['Grupo Inventado']);
    expect(K.artistsOf(settingsOf(new Map()))).toEqual(K.ARTISTS);
  });
  it('artistas do catálogo extra só aparecem para quem os escreveu', () => {
    const db = put(new Map(), A.saveSettings(new Map(), c, { kpop: { groups: 'AESPA, Ikon', utts: 'Woodz, Bangchan' } })), mine = K.kpopItems(db);
    expect(K.artistsOf(settingsOf(db))).toEqual(['aespa', 'iKON', 'WOODZ', 'Bangchan']);
    expect(K.withoutDates(settingsOf(db))).toEqual([]);
    expect(mine.filter((i) => i.type === 'bday').map((i) => i.id)).toEqual(['bday-woodz', 'bday-bangchan']);
    expect(mine.every((i) => i.act || i.type === 'bday')).toBe(true);
    expect(K.namesIn('Seongmin, Minho')).toEqual(['Seungmin', 'Lee Know']);
    const default_ = K.kpopItems(new Map()).map((i) => i.id);
    for (const id of ['aespa-01-14', 'bday-taemin', 'bday-heeseung', 'evan-01-30']) expect(default_).not.toContain(id);
  });
  it('outro interesse tem página própria e fica fora do K-pop e da agenda', () => {
    const db = put(new Map(), K.addNotice(c, K.readNotice('final dia 12 às 9h', T), 'final', 'Xadrez'));
    expect(K.topicItems(db, 'Xadrez')).toHaveLength(1);
    expect(K.topicItems(db, 'Outro')).toHaveLength(0);
    expect(K.kpopItems(db).some((i) => i.own)).toBe(false);
    expect(eventsOn(db, '2027-01-12')).toHaveLength(0);
  });
  it('lê avisos colados e converte o horário da Coreia', () => {
    expect(K.readNotice('Key on Amazing Saturday January 9, 7:30 PM KST https://x.com/a/1', T)).toEqual({ title: 'Key on Amazing Saturday', link: 'https://x.com/a/1', there: '19:30', ...here('2027-01-09T19:30:00+09:00') });
    expect(K.readNotice('[270112] ATEEZ no Music Bank 17h KST', T)).toMatchObject({ title: 'ATEEZ no Music Bank', ...here('2027-01-12T17:00:00+09:00') });
    expect(K.readNotice('백현 1월 20일 오후 6시 컴백 한국시간', T)).toMatchObject(here('2027-01-20T18:00:00+09:00'));
    expect(K.readNotice('live do Vernon dia 12 às 9h', T)).toEqual({ title: 'live do Vernon', link: undefined, date: '2027-01-12', endDate: undefined, time: '09:00' });
    expect(K.readNotice('revista do Mingyu 5 de fevereiro', T)).toMatchObject({ date: '2027-02-05' });
    expect(K.readNotice('Mingyu vai aparecer na TV', T).date).toBeUndefined();
    expect(K.readNotice('Xiumin no programa às 20h', T).date).toBeUndefined();
  });
  it('reconhece artista e tipo', () => {
    expect(K.whoIn('Stray Kids e Key na TV')).toEqual(['Key', 'Stray Kids']);
    expect(K.whoIn('monkey vai jaywalking')).toEqual([]);
    expect(K.guessType('Mingyu na capa da Vogue')).toBe('mag');
    expect(K.guessType('ATEEZ no Music Bank')).toBe('tv');
  });
});
it('só traz aniversário de quem está na lista de artistas', () => {
  for (const i of K.kpopItems(new Map()).filter((x) => x.type === 'bday')) expect(K.ARTISTS).toContain(i.title.replace('Aniversário do ', ''));
});
