import { calendar, ctxAt } from '../../../src/core/porta';
import { read, Refused } from '../_banco';

/** A agenda do pearl para o calendário do celular. Só para ver, com uma chave que não alcança mais nada. */
export async function onRequestGet({ params }: { params: { chave: string | string[] } }): Promise<Response> {
  const secret = String(params.chave).replace(/\.ics$/, '');
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' };
  try {
    const { db, tz } = await read(secret);
    return new Response(calendar(db, ctxAt(new Date(), tz), tz), { headers: { ...headers, 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="juki.ics"' } });
  } catch (e) { return new Response(e instanceof Refused ? e.message : 'Tente de novo.', { status: e instanceof Refused ? e.status : 500, headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } }); }
}
