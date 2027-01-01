import { describe, expect, it, vi } from 'vitest';
import * as A from './actions';
import type { Db, Rec } from './model';
import { blend, catchUp, fuse, heardOf, lastOf, latest, slim } from './listens';
import { reportOf, together, type Listen } from './listens';
import * as U from './us';

const c = A.makeCtx(new Date('2027-01-04T15:00:00'));
const put = (db: Db, recs: Rec[]): Db => { const m = new Map(db); for (const r of recs) m.set(r.id, r); return m; };
const row = (id: string, kind: U.UsKind, x: Partial<U.UsRow> = {}): U.UsRow => ({ id, kind, mine: true, data: {}, at: '2027-01-04T10:00:00.000Z', updatedAt: '2027-01-04T10:00:00.000Z', ...x });

describe('us', () => {
  it('a fila aparece por cima do servidor, sem mudar o autor nem a soma', () => {
    const old = row('l', 'item', { mine: false, total: 5, data: { title: 'A' } });
    expect(U.merge([old], [row('l', 'item', { data: { title: 'B' }, updatedAt: '2027-01-04T11:00:00.000Z' })])[0]).toMatchObject({ mine: false, total: 5, data: { title: 'B' } });
    expect(U.merge([old], [row('l', 'item', { deleted: true, updatedAt: '2027-01-04T11:00:00.000Z' })])).toHaveLength(0);
  });
  it('pega o emoji inteiro e ignora letras', () => {
    expect(U.firstEmoji('oi 👩🏽‍💻 e')).toBe('👩🏽‍💻');
    expect(U.firstEmoji('🇧🇷')).toBe('🇧🇷');
    expect(U.firstEmoji('abc 12')).toBeUndefined();
  });
  it('conta dias seguidos: hoje em aberto e descanso não quebram', () => {
    const done = new Set(['2027-01-01', '2027-01-03']);
    expect(U.streak(() => true, (d) => done.has(d), (d) => d === '2027-01-02', '2027-01-04')).toBe(2);
    expect(U.streak(() => true, (d) => done.has(d), () => false, '2027-01-04')).toBe(1);
  });
  it('anotação pessoal só vai se a pessoa pedir', () => {
    const m = { kind: 'media', id: 'm', shelf: 'book', title: 'X', status: 'done', finishes: [], note: 'segredo', rating: 2, createdAt: '', updatedAt: '' } as never;
    expect(JSON.stringify(U.mediaCard(m, 'Livro', false))).not.toMatch(/segredo|rating/);
    expect(JSON.stringify(U.mediaCard(m, 'Livro', true))).toContain('segredo');
  });
  it('guardar faz uma cópia com o horário de quem guarda', () => {
    const card = U.eventCard({ title: 'Live', date: '2027-01-10', time: '20:00' }, '', false);
    expect(U.keep(c, 'p1', card)).toMatchObject({ id: 'us:p1', kind: 'event', title: 'Live', date: '2027-01-10', time: '20:00' });
    expect(U.keep(c, 'p2', { type: 'win', title: 'x' })).toBeUndefined();
  });
  it('horário ocupado não leva o motivo e junta o que encosta', () => {
    const e = (id: string, time: string, endTime?: string) => ({ ...c.base(id), kind: 'event', title: 'Consulta', date: '2027-01-05', time, endTime }) as Rec;
    const spans = U.busySpans(put(new Map(), [e('a', '10:00', '11:00'), e('b', '11:00', '12:00'), e('c', '15:00')]), '2027-01-05', 1);
    expect(spans).toEqual([[U.instant('2027-01-05', '10:00'), U.instant('2027-01-05', '12:00')], [U.instant('2027-01-05', '15:00'), U.instant('2027-01-05', '16:00')]]);
    expect(JSON.stringify(spans)).not.toContain('Consulta');
    const free = U.freeSlots(spans, '2027-01-05', 1, 120, '');
    expect(free.map((x) => U.local(x).time)).toEqual(['12:00', '18:00']);
  });
  it('trabalho em horário fixo conta como ocupado, só nos dias de trabalho', () => {
    const with_ = (start: string, end: string) => put(new Map(), [{ ...c.base('settings'), kind: 'settings', work: { days: [1, 2, 3, 4, 5], start, end } } as unknown as Rec]);
    const day = with_('07:00', '14:00'), at = (d: string, h: string) => U.instant(`2027-01-${d}`, h);
    expect(U.busySpans(day, '2027-01-08', 4)).toEqual([[at('08', '07:00'), at('08', '14:00')], [at('11', '07:00'), at('11', '14:00')]]);
    expect(U.freeSpans(U.busySpans(day, '2027-01-08', 1), '2027-01-08', [9, 24], 60, '')).toEqual([[at('08', '14:00'), at('09', '00:00')]]);
    expect(U.busySpans(with_('22:00', '06:00'), '2027-01-09', 1)).toEqual([[at('09', '00:00'), at('09', '06:00')]]);
  });
  it('tarefa com hora ocupa lugar, sem levar o nome', () => {
    const at = (d: string, h: string) => U.instant(`2027-01-${d}`, h), times = (db: Db, d: string, n = 1) => U.busySpans(db, `2027-01-${d}`, n).map((s) => s.map((x) => U.local(x).time));
    const task = (id: string, x: object) => ({ ...c.base(id), kind: 'task', title: 'Segredo', status: 'open', date: '2027-01-05', ...x }) as unknown as Rec;
    expect(times(put(new Map(), [task('a', { time: '15:00', minutes: 90 }), task('b', { time: '19:00' }), task('c', {}), task('d', { time: '21:00', status: 'done' }), task('e', { time: '22:00', status: 'archived' })]), '05')).toEqual([['15:00', '16:30'], ['19:00', '20:00']]);
    expect(JSON.stringify(U.busySpans(put(new Map(), [task('a', { time: '15:00' })]), '2027-01-05', 1))).not.toContain('Segredo');
    // Passa da meia-noite: o dia seguinte também sabe.
    expect(U.busySpans(put(new Map(), [task('a', { time: '23:30', minutes: 60 })]), '2027-01-06', 1)).toEqual([[at('06', '00:00'), at('06', '00:30')]]);
  });
  it('tarefa que se repete respeita o que mudou só em um dia', () => {
    const occ = (date: string, x: object) => ({ ...c.base(`occ:r:${date}`), kind: 'occurrence', taskId: 'r', date, status: 'open', ...x }) as unknown as Rec;
    const db = put(new Map(), [{ ...c.base('r'), kind: 'task', title: 'Pilates', status: 'open', date: '2027-01-04', time: '18:00', minutes: 60, rule: { freq: 'day', every: 1 } } as unknown as Rec, occ('2027-01-05', { status: 'skipped' }), occ('2027-01-06', { time: '20:00' }), occ('2027-01-07', { movedTo: '2027-01-08', time: '10:00' }), occ('2027-01-09', { status: 'done' })]);
    expect(U.busySpans(db, '2027-01-04', 7).map(([a]) => `${U.local(a).day.slice(8)} ${U.local(a).time}`)).toEqual(['04 18:00', '06 20:00', '08 10:00', '08 18:00', '10 18:00']);
  });
  it('o que cai na mesma hora fica lado a lado', () => {
    const b = (key: string, a: string, z: string): U.Block => ({ key, id: key, type: 'task', title: key, start: U.instant('2027-01-05', a), end: U.instant('2027-01-05', z) });
    expect(U.lanes([b('a', '10:00', '12:00'), b('b', '11:00', '13:00'), b('c', '12:00', '14:00'), b('d', '15:00', '16:00')]).map((x) => [x.key, x.lane, x.of])).toEqual([['a', 0, 2], ['b', 1, 2], ['c', 0, 2], ['d', 0, 1]]);
  });
  it('plano aceito entra uma vez só, e quem apagou não vê voltar', () => {
    const start = U.instant('2027-01-08', '20:00'), items = [row('p', 'plan', { data: { title: 'Filme', start } }), row('answer:p:x', 'answer', { parent: 'p', mine: false, data: { yes: true, start } })];
    expect(U.planEvents(new Map(), c, [items[0]])).toHaveLength(0);
    const db = put(new Map(), U.planEvents(new Map(), c, items));
    expect(db.get('us:p')).toMatchObject({ title: 'Filme', date: '2027-01-08', time: '20:00' });
    expect(U.planEvents(db, c, items)).toHaveLength(0);
    const gone = put(db, [{ ...db.get('us:p')!, deletedAt: 'x' } as Rec]);
    expect(U.planEvents(gone, c, items)).toHaveLength(0);
    const other = U.instant('2027-01-09', '20:00');
    expect(U.planEvents(db, c, [{ ...items[0], data: { title: 'Filme', start: other } }, items[1]])).toHaveLength(0);
  });
  it('só vale o sim de quem não propôs o horário; cancelar tira da agenda e voltar devolve', () => {
    const start = U.instant('2027-01-08', '20:00'), plan = row('p', 'plan', { data: { title: 'Filme', start, by: 'x' } });
    const yes = (who: string) => row(`answer:p:${who}`, 'answer', { parent: 'p', data: { yes: true, start } });
    expect(U.agreed([plan, yes('x')], plan)).toBe(false);
    expect(U.agreed([plan, yes('y')], plan)).toBe(true);
    const on = put(new Map(), U.planEvents(new Map(), c, [plan, yes('y')])), off = { ...plan, data: { ...plan.data, off: true } };
    const out = put(on, U.planEvents(on, c, [off, yes('y')]));
    expect(out.get('us:p')?.deletedAt).toBeTruthy();
    expect(U.planEvents(out, c, [off, yes('y')])).toHaveLength(0);
    expect(put(out, U.planEvents(out, c, [plan, yes('y')])).get('us:p')?.deletedAt).toBeUndefined();
  });
  it('avisa só de proposta da outra conta, futura e sem resposta para aquele horário', () => {
    const now = '2027-01-04T12:00:00.000Z', start = U.instant('2027-01-08', '20:00'), plan = row('p', 'plan', { data: { title: 'Filme', start, by: 'x' } });
    const said = (at: string) => row('answer:p:y', 'answer', { parent: 'p', data: { yes: false, start: at } });
    expect(U.waiting([plan], 'y', now)).toHaveLength(1);
    expect(U.waiting([plan], 'x', now)).toHaveLength(0);
    expect(U.waiting([plan, said(start)], 'y', now)).toHaveLength(0);
    expect(U.waiting([plan, said(U.instant('2027-01-07', '20:00'))], 'y', now)).toHaveLength(1);
    expect(U.waiting([{ ...plan, data: { ...plan.data, off: true } }], 'y', now)).toHaveLength(0);
    expect(U.waiting([plan], 'y', '2027-01-09T12:00:00.000Z')).toHaveLength(0);
  });
  it('mantém progresso, desejos e horários em dia, sem repetir nem apagar em aparelho novo', () => {
    const w = A.newWish(c, 'Bolsa', { cents: 1000, why: 'motivo particular' }), items = [row('w', 'watch'), row(`wish:${w.id}`, 'wish')];
    const m = { ...c.base('m'), kind: 'media', shelf: 'show', title: 'S', status: 'doing', finishes: [], at: 3, season: 2, together: 'w' } as Rec;
    const first = U.upkeep(put(new Map(), [w, m]), items, 'eu', { busy: true }, '2027-01-04', () => 'R$ 10');
    expect(first.put.map((p) => p.kind).sort()).toEqual(['busy', 'wish']);
    expect(U.upkeep(new Map(), [row('prog:w:eu', 'progress'), row('focus:eu', 'focus')], 'eu', {}, '2027-01-04', () => undefined).drop).toHaveLength(2);
    expect(JSON.stringify(first.put)).not.toContain('particular');
    const now = [items[0], ...first.put.map((p) => row(p.id, p.kind, { data: p.data, parent: p.parent, ep: p.ep }))];
    expect(U.upkeep(put(new Map(), [w, m]), now, 'eu', { busy: true }, '2027-01-04', () => 'R$ 10')).toEqual({ put: [], drop: [] });
    expect(U.upkeep(new Map(), now, 'eu', { busy: true }, '2027-01-04', () => undefined).drop).toHaveLength(0);
    expect(U.upkeep(put(new Map(), [{ ...w, status: 'got' }]), now, 'eu', {}, '2027-01-04', () => undefined).drop.map((d) => d.kind).sort()).toEqual(['busy', 'wish']);
  });
  it('acha todo o espaço livre dos dois no dia, sem o que já passou', () => {
    const at = (h: string) => U.instant('2027-01-05', h), busy: [string, string][] = [[at('13:00'), at('15:00')], [at('10:00'), at('12:00')], [at('11:00'), at('12:30')], [at('07:00'), at('09:30')]];
    const free = (now: string, hours: [number, number] = [9, 24]) => U.freeSpans(busy, '2027-01-05', hours, 60, now).map((s) => s.map((x) => U.local(x).time));
    expect(free('')).toEqual([['15:00', '00:00']]);
    expect(free(at('16:10'))).toEqual([['16:30', '00:00']]);
    expect(free('', [12, 18])).toEqual([['15:00', '18:00']]);
    expect(U.freeSpans([], '2027-01-05', [9, 24], 60, at('23:30'))).toEqual([]);
  });
});

describe('Ouvindo no us', () => {
  it('aceita nome ou link do perfil e recusa outros endereços', () => {
    expect(['https://www.last.fm/user/exemplo_1', 'last.fm/pt/user/exemplo-2?x=1', ' @exemplo '].map((t) => U.profileName('lastfm', t))).toEqual(['exemplo_1', 'exemplo-2', 'exemplo']);
    expect(['https://listenbrainz.org/user/ex%20emplo/', 'exemplo.b'].map((t) => U.profileName('listenbrainz', t))).toEqual(['ex emplo', 'exemplo.b']);
    expect([U.profileName('lastfm', 'https://example.com/user/a'), U.profileName('listenbrainz', 'https://example.com/a'), U.profileName('listenbrainz', '')]).toEqual([undefined, undefined, undefined]);
  });
  it('cada conta vê o próprio perfil como seu', () => {
    const r = row('listenbrainz', 'item', { data: { title: 'quemcriou', note: 'aoutra' } });
    expect(U.profiles([r], 'listenbrainz')).toMatchObject({ mine: 'quemcriou', theirs: 'aoutra' });
    expect(U.profiles([{ ...r, mine: false }], 'listenbrainz')).toMatchObject({ mine: 'aoutra', theirs: 'quemcriou' });
    expect(U.profiles([r], 'lastfm').mine).toBeUndefined();
  });
  it('lê a música com capa e link, e só aceita endereço conhecido', () => {
    const id = 'e96c2e7b-94fd-4fbe-9c44-1a27d8664825', t = { track_name: 'Faixa', artist_name: 'A' };
    expect(heardOf({ listened_at: 1, track_metadata: { ...t, additional_info: { origin_url: 'https://open.spotify.com/track/abc' }, mbid_mapping: { caa_id: 5, caa_release_mbid: id } } }, 'x')).toEqual({ title: 'Faixa', artist: 'A', link: 'https://open.spotify.com/track/abc', cover: `https://coverartarchive.org/release/${id}/5-250.jpg`, now: undefined, at: '1970-01-01T00:00:01.000Z' });
    expect(heardOf({ track_metadata: { ...t, additional_info: { origin_url: 'javascript:alert(1)' }, mbid_mapping: null } }, 'x', true)).toMatchObject({ link: 'https://listenbrainz.org/user/x/', now: true, cover: undefined });
  });
  it('o que fica guardado é leve e dá a mesma música', () => {
    const l: Listen = { listened_at: 9, track_metadata: { track_name: 'Faixa', artist_name: 'A', release_name: 'D', additional_info: { spotify_id: 'https://open.spotify.com/track/abc', duration_ms: 5 }, mbid_mapping: { caa_id: 5, caa_release_mbid: 'e96c2e7b-94fd-4fbe-9c44-1a27d8664825' } } };
    expect(heardOf(slim(l), 'x')).toEqual(heardOf(l, 'x')); expect(JSON.stringify(slim(l))).not.toContain('duration');
  });
  it('com histórico guardado, pede só o que é novo', async () => {
    const t = Math.floor(Date.now() / 1000), l = (ago: number, track_name: string): Listen => ({ listened_at: t - ago * 86_400, track_metadata: { track_name, artist_name: 'A' } });
    const asked: string[] = [], answer = (list: Listen[]) => vi.stubGlobal('fetch', async (u: string) => { asked.push(u); return new Response(JSON.stringify({ payload: { listens: list } })); });
    const names = (x: Listen[]) => x.map((i) => i.track_metadata!.track_name);
    answer([l(1, 'B'), l(5, 'A')]);
    const first = await catchUp('x', 35);
    expect(asked[0]).toContain('max_ts'); expect(names(first.list)).toEqual(['B', 'A']);
    answer([l(0, 'C'), l(1, 'B')]);
    const next = await catchUp('x', 2, first);
    expect(asked[1]).toContain(`min_ts=${t - 3 * 86_400}`); expect(names(next.list)).toEqual(['C', 'B', 'A']); expect(next.days).toBe(35);
    await catchUp('x', 60, next); expect(asked[2]).toContain('max_ts');
    vi.unstubAllGlobals();
  });
  it('mostra as últimas com o que já chegou, sem esperar o resto', () => {
    const p = { mine: true, at: '2027-01-10T10:00:00.000Z', title: 'Um', artist: 'A', album: '', link: '' };
    expect(latest([], [p], [], 'x', 'x').map((h) => h.title)).toEqual(['Um']);
  });
});

describe('relatório das músicas', () => {
  const at = (day: string, time: string) => Date.parse(U.instant(day, time)) / 1000;
  const l = (day: string, time: string, track: string, artist: string, album?: string): Listen => ({ listened_at: at(day, time), track_metadata: { track_name: track, artist_name: artist, release_name: album } });
  const list = [l('2027-01-10', '20:00', 'Um', 'A', 'X'), l('2027-01-10', '21:00', 'um', 'a', 'X'), l('2027-01-10', '22:00', 'Um', 'A', 'X'), l('2027-01-04', '00:30', 'Dois', 'B'), l('2027-01-03', '23:59', 'Dois', 'B'), l('2026-12-10', '10:00', 'Três', 'A')];
  it('conta hoje e os 6 dias antes, no fuso de quem olha', () => {
    const r = reportOf(list, 'u', '2027-01-10', 7);
    expect(r).toMatchObject({ total: 4, before: 1, days: [1, 0, 0, 0, 0, 0, 3], parts: [1, 0, 0, 3], fresh: [] });
    expect(r.songs[0]).toMatchObject({ name: 'Um', n: 3 }); expect(r.albums).toHaveLength(1); expect(r.repeat).toMatchObject({ n: 3, day: '2027-01-10' });
  });
  it('sem histórico antes, não compara nem chama de novo', () => { const r = reportOf(list.slice(0, 4), 'u', '2027-01-10', 7); expect([r.before, r.fresh]).toEqual([undefined, []]); });
  it('combinação vai de 0 a 100', () => {
    const r = reportOf(list, 'u', '2027-01-10', 7), none = reportOf([], 'v', '2027-01-10', 7);
    expect(together(r, r).match).toBe(100); expect(together(r, none)).toEqual({ artists: [], songs: [], match: 0 });
    expect(together(r, reportOf([l('2027-01-09', '10:00', 'Outra', 'B')], 'v', '2027-01-10', 7))).toMatchObject({ match: 25, artists: [{ name: 'B', n: 2 }], songs: [] });
  });
});

describe('a música de agora', () => {
  const now = lastOf({ name: 'Faixa', artist: { '#text': 'Ana' }, url: 'https://www.last.fm/music/Ana/_/Faixa', '@attr': { nowplaying: 'true' } }, 'x')!;
  const past = (min: number, title: string) => ({ title, artist: 'Ana', link: 'https://open.spotify.com/track/a', cover: 'c', at: new Date(Date.now() - min * 60_000).toISOString() });
  it('lê a última música e recusa link de fora', () => {
    expect(now).toMatchObject({ title: 'Faixa', artist: 'Ana', now: true, at: undefined });
    expect(lastOf({ name: 'B', date: { uts: '10' }, url: 'javascript:alert(1)' }, 'x')).toMatchObject({ link: 'https://www.last.fm/user/x', at: '1970-01-01T00:00:10.000Z', now: undefined });
    expect(lastOf(undefined, 'x')).toBeUndefined(); expect(lastOf({ name: 'B' }, 'x')).toBeUndefined();
  });
  it('não repete a mesma audição e guarda a capa que chegou depois', () => {
    const out = blend([now], [past(2, 'Faixa'), past(6, 'Outra')]);
    expect(out.map((h) => h.title)).toEqual(['Faixa', 'Outra']); expect(out[0]).toMatchObject({ now: true, cover: 'c' });
    expect(blend([now], [past(60, 'Faixa')])).toHaveLength(2);
    expect(blend([past(90, 'Velha')], [past(5, 'Nova')]).map((h) => h.title)).toEqual(['Nova', 'Velha']);
  });
  it('completa o ListenBrainz só dali para a frente', () => {
    const lb = (at: number, t: string): Listen => ({ listened_at: at, track_metadata: { track_name: t, artist_name: 'Ana' } }), note = (at: number, title: string) => ({ mine: true, at: new Date(at * 1000).toISOString(), title, artist: 'Ana', album: '', link: '' });
    const names = (l: Listen[]) => l.map((x) => x.track_metadata!.track_name);
    expect(names(fuse([lb(5000, 'Dois'), lb(4000, 'Um')], [note(9000, 'Três'), note(5060, 'Dois'), note(4010, 'Um')]))).toEqual(['Três', 'Dois', 'Um']);
    expect(names(fuse([], [note(10, 'Só')]))).toEqual(['Só']);
  });
});
