import { addDays } from '../../src/core/dates';
import { findLink } from '../../src/core/link';
import type { Energy, Rec } from '../../src/core/model';
import { photoOk } from '../../src/core/photo';
import * as P from '../../src/core/porta';
import { add, mark, read, Refused, rpc } from './_banco';
import { allowed, pageInfo } from './link';

/** A porta dos atalhos do celular e dos widgets. Responde em frase curta, para a Siri ler, ou em dados, para os cartões. */
type Ask = Record<string, string> & { foto?: string };
const MAX = 3_000_000;
const plain = (text: string, status = 200) => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

function picture(bytes: Uint8Array): string | undefined {
  const type = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'jpeg' : bytes[0] === 0x89 && bytes[1] === 0x50 ? 'png' : bytes[8] === 0x57 && bytes[9] === 0x45 ? 'webp' : undefined;
  if (!type) return undefined;
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:image/${type};base64,${btoa(s)}`;
}
/** Aceita o que o app Atalhos e o MacroDroid mandam: formulário, JSON ou texto puro. O que vem no endereço também vale. */
async function askOf(request: Request): Promise<Ask> {
  const out: Ask = {};
  new URL(request.url).searchParams.forEach((v, k) => { out[k] = v; });
  if (request.method !== 'POST') return out;
  if (Number(request.headers.get('content-length') ?? 0) > MAX) throw new Refused(413, 'Isso é grande demais para guardar.');
  const type = request.headers.get('content-type') ?? '';
  if (/form/i.test(type)) {
    for (const [k, v] of await request.formData()) {
      if (typeof v === 'string') { out[k] = v; continue; }
      if (v.size > MAX) throw new Refused(413, 'Isso é grande demais para guardar.');
      out.foto = picture(new Uint8Array(await v.arrayBuffer())) ?? 'outra';
    }
    return out;
  }
  const text = (await request.text()).slice(0, MAX);
  if (/^\s*\{/.test(text)) {
    try { for (const [k, v] of Object.entries(JSON.parse(text) as object)) if (['string', 'number', 'boolean'].includes(typeof v)) out[k] = String(v); return out; } catch {
      // Um aviso com aspas pode quebrar o JSON montado à mão. O texto não se perde.
      for (const [, k, v] of text.matchAll(/"(\w+)"\s*:\s*"([\s\S]*?)"(?=\s*[,}])/g)) out[k] = v;
      if (Object.keys(out).length) return out;
    }
  }
  if (text.trim()) out.texto ??= text;
  return out;
}
/** O que muda algo só vale por POST: um link aberto sem querer não anota nada. */
const CHANGES = new Set(['aviso', 'nota', 'gasto', 'link', 'foto', 'ver', 'cuidado', 'agua', 'feito', 'ok', 'foco', 'us', 'reagir']);

async function answer(request: Request): Promise<Response> {
  const secret = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!/^juki_[0-9a-f]{48}$/.test(secret)) throw new Refused(401, 'Falta a chave do pearl, ou ela foi colada pela metade.');
  const ask = await askOf(request), what = ask.o ?? '', now = new Date();
  if (CHANGES.has(what) && request.method !== 'POST') throw new Refused(405, 'No atalho, troque o método para POST.');
  const text = (ask.texto ?? '').trim(), title = (ask.titulo ?? '').trim();
  // Quem só acrescenta não lê o fuso da conta; o atalho pode dizer o dele.
  const tz = (() => { try { return new Intl.DateTimeFormat('pt-BR', { timeZone: ask.fuso || 'America/Sao_Paulo' }).resolvedOptions().timeZone; } catch { return 'America/Sao_Paulo'; } })();
  const c = P.ctxAt(now, tz), put = async (a: P.Added) => { await add(secret, a.recs); return plain(a.say); };
  switch (what) {
    case 'aviso': return put(P.addNotice(c, title, text));
    case 'gasto': return put(P.addSpend(c, text));
    case 'ver': return put(P.addToSee(c, title, text));
    case 'nota': case 'foto': {
      if (ask.foto && !photoOk(ask.foto)) throw new Refused(413, ask.foto === 'outra' ? 'Não consegui ler essa foto. No atalho, converta para JPEG.' : 'A foto ficou grande. No atalho, reduza para 900 de largura.');
      return put(P.addNote(c, [title, text].filter(Boolean).join('\n'), ask.foto));
    }
    case 'link': {
      const link = findLink(text), here = new URL(request.url).hostname;
      if (!link || !allowed(new URL(link), here)) return put(P.addNote(c, text));
      return put(P.addWish(c, link, await pageInfo(new URL(link), here)));
    }
    case 'us': case 'reagir': {
      const ok = await rpc<boolean>('key_us', { secret, words: text || '🖤', ...(what === 'reagir' ? { react_to: ask.id ?? '' } : {}) });
      return plain(ok ? (what === 'us' ? 'Mandei para o us.' : 'Reagi.') : 'O us ainda não está ligado.');
    }
    case 'imagem': {
      const data = ask.id && (/^[0-9a-f-]{36}$/.test(ask.id) && ask.us ? await rpc<string | null>('key_photo', { secret, photo: ask.id }) : await rpc<string | null>('key_image', { secret, record: ask.id }));
      const m = data ? data.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/) : undefined;
      if (!m) throw new Refused(404, 'Sem imagem.');
      return new Response(Uint8Array.from(atob(m[2]), (x) => x.charCodeAt(0)), { headers: { 'Content-Type': m[1], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
    }
  }
  const got = await read(secret), mine = P.ctxAt(now, got.tz);
  if (got.scope !== 'use') throw new Refused(401, 'Essa chave só serve para a agenda.');
  const save = async (r: { recs: Rec[]; say: string }) => { await mark(secret, r.recs); return r; };
  const show = (db: typeof got.db, say?: string) => json({ ...P.board(db, mine, got.tz, got.goth, got.us, got.marks ?? undefined), say });
  /** Os cartões pedem a tela nova junto com o toque, para não buscar duas vezes. */
  const done = (r: { recs: Rec[]; say: string }) => (ask.tela ? show(new Map([...got.db, ...r.recs.map((x) => [x.id, x] as const)]), r.say) : plain(r.say));
  const energy = ([1, 2, 3] as Energy[]).find((e) => String(e) === ask.energia);
  switch (what) {
    case 'tela': return show(got.db);
    case 'agora': return plain(P.sayNow(got.db, mine, energy));
    case 'dia': return plain(P.sayDay(got.db, mine, mine.today));
    case 'amanha': return plain(P.sayDay(got.db, mine, addDays(mine.today, 1)));
    case 'noite': return plain(P.sayNight(got.db, mine));
    case 'dinheiro': return plain(P.sayMoney(got.db, mine));
    case 'kpop': return plain(P.sayKpop(got.db, mine, got.tz));
    case 'cuidado': return done(await save(P.markCare(got.db, mine, ask.id ?? text, !!ask.virar)));
    case 'agua': return done(await save(P.drink(got.db, mine, Number(ask.ml ?? text) || 250)));
    case 'feito': return done(await save(P.markDone(got.db, mine, ask.id ?? '')));
    case 'ok': {
      const r = P.confirm(got.db, mine, ask.id);
      // Primeiro o gasto, depois o aviso some: se cair no meio, nada se perde e repetir não duplica.
      const [bank, rest] = [r.recs.filter((x) => x.kind === 'bank'), r.recs.filter((x) => x.kind !== 'bank' && !got.db.has(x.id))];
      await add(secret, rest);
      await mark(secret, bank);
      return done(r);
    }
    case 'foco': { const r = P.focus(got.db, mine, Number(ask.minutos ?? text.match(/\d+/)?.[0] ?? 0), ask.nome ?? ''); await add(secret, r.recs); return done(r); }
    default: throw new Refused(400, 'O atalho não disse o que quer. Confira o campo "o".');
  }
}
export async function onRequest({ request }: { request: Request }): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'POST') return plain('Use GET ou POST.', 405);
  try { return await answer(request); } catch (e) {
    if (e instanceof Refused) return plain(e.message, e.status);
    return plain('Algo deu errado no pearl. Tente de novo.', 500);
  }
}
