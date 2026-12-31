// Envia os avisos vencidos (chamada do agendador), entrega a chave pública e manda um aviso de teste.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const named = Deno.env.get('SUPABASE_SECRET_KEYS');
const secret = (named && JSON.parse(named).default) || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(Deno.env.get('SUPABASE_URL')!, secret, { auth: { persistSession: false } });
const SUBJECT = 'https://juki-organizer.pages.dev';
const HOSTS = /^(fcm\.googleapis\.com|(.+\.)?push\.apple\.com|(.+\.)?push\.services\.mozilla\.com|(.+\.)?notify\.windows\.com)$/;
const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Content-Type': 'application/json' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

interface Out { user: string; endpoint: string; p256dh: string; auth: string; message: unknown }

async function keys(): Promise<{ public: string; private: string }> {
  const { data, error } = await admin.rpc('push_keys');
  if (error) throw error;
  if (data.public) return data;
  const k = webpush.generateVAPIDKeys();
  // Se duas chamadas chegarem juntas, vale a primeira que gravou.
  const made = await admin.rpc('push_keys', { new_public: k.publicKey, new_private: k.privateKey });
  if (made.error) throw made.error;
  return made.data;
}
async function deliver(o: Out, k: { public: string; private: string }): Promise<number> {
  const url = new URL(o.endpoint);
  if (url.protocol !== 'https:' || url.port || !HOSTS.test(url.hostname)) return 410;
  try {
    const r = webpush.generateRequestDetails({ endpoint: o.endpoint, keys: { p256dh: o.p256dh, auth: o.auth } }, JSON.stringify(o.message), {
      vapidDetails: { subject: SUBJECT, publicKey: k.public, privateKey: k.private }, TTL: 3600, urgency: 'high',
    });
    const send = () => fetch(r.endpoint, { method: r.method, headers: r.headers as Record<string, string>, body: r.body as BodyInit, redirect: 'manual', signal: AbortSignal.timeout(8000) }).then((x) => x.status, () => 599);
    const status = await send();
    return status === 429 || status >= 500 ? await send() : status;
  } catch { return 400; }
}
async function deliverAll(list: Out[]) {
  if (!list.length) return { sent: 0, failed: 0, removed: 0 };
  const k = await keys();
  const status = await Promise.all(list.map((o) => deliver(o, k)));
  const dead = [...new Map(list.filter((_, i) => status[i] === 404 || status[i] === 410).map((o) => [o.user + o.endpoint, o])).values()];
  for (const o of dead) await admin.from('push_devices').delete().eq('user_id', o.user).eq('endpoint', o.endpoint);
  const sent = status.filter((s) => s >= 200 && s < 300).length;
  if (sent < list.length) console.warn('avisos não entregues', status.filter((s) => s >= 300));
  return { sent, failed: list.length - sent, removed: dead.length };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return reply({ error: 'método' }, 405);
  try {
    const { action, endpoint } = await req.json().catch(() => ({}));
    if (action === 'send') {
      const { data, error } = await admin.rpc('push_claim', { key: req.headers.get('x-cron-key') ?? '' });
      if (error) return reply({ error: 'não autorizado' }, 401);
      return reply(await deliverAll(data));
    }
    const token = req.headers.get('authorization')?.replace(/^Bearer /i, '');
    const { data: { user } } = token ? await admin.auth.getUser(token) : { data: { user: null } };
    if (!user) return reply({ error: 'não autorizado' }, 401);
    if (action === 'key') return reply({ key: (await keys()).public });
    if (action === 'test') {
      const { data } = await admin.from('push_devices').select('endpoint,p256dh,auth').eq('user_id', user.id).eq('endpoint', String(endpoint)).limit(1);
      const message = { title: 'Aviso de teste', body: 'Deu certo. É assim que os avisos chegam aqui.', tag: 'teste', url: '/lembretes', silent: false };
      return reply(await deliverAll((data ?? []).map((d) => ({ ...d, user: user.id, message }))));
    }
    return reply({ error: 'ação' }, 400);
  } catch (e) {
    console.error(e);
    return reply({ error: 'falhou' }, 500);
  }
});
