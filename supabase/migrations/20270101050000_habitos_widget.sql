-- O widget de hábitos mostra os últimos meses. Além do que já lia, a chave dos widgets passa a ler, de cada hábito, só os dias marcados.
-- Nenhum registro muda. Quem pode chamar continua igual, porque a função é a mesma.
create or replace function public.key_read(secret text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.device_keys; kinds text[]; p public.us_pairs; other uuid;
begin
  k := private.key_check(secret, array['use', 'cal']);
  kinds := case when k.scope = 'cal' then array['task', 'occurrence', 'event']
    else array['task', 'occurrence', 'event', 'habit', 'habitLog', 'day', 'settings', 'money', 'moneyOcc', 'card', 'invoice', 'debt', 'jar', 'jarMove', 'wish', 'media', 'bank', 'ledger'] end;
  select * into p from public.us_pairs where k.user_id in (a, b) and state = 'on';
  other := case when p.a = k.user_id then p.b else p.a end;
  return jsonb_build_object('tz', k.tz, 'scope', k.scope,
    'goth', coalesce((select u.raw_app_meta_data ->> 'look' = 'gotico' from auth.users u where u.id = k.user_id), false),
    'records', coalesce((select jsonb_agg(r.data - 'image' - 'note' - 'why' - 'description') from public.records r
      where r.user_id = k.user_id and r.kind = any (kinds) and not r.data ? 'deletedAt'
        and (r.kind not in ('habitLog', 'day', 'ledger') or r.updated_at > now() - interval '3 days')
        and (r.kind <> 'media' or r.data ->> 'status' = 'doing') and (r.kind <> 'wish' or r.data ->> 'status' not in ('got', 'removed', 'redeemed'))), '[]'::jsonb),
    'marks', case when k.scope = 'use' then coalesce((select jsonb_object_agg(m.habit, m.days) from (
      select r.data ->> 'habitId' as habit, jsonb_agg(jsonb_build_array(r.data ->> 'date', r.data ->> 'level', r.data -> 'amount')) as days from public.records r
      where r.user_id = k.user_id and r.kind = 'habitLog' and not r.data ? 'deletedAt' and r.data ->> 'habitId' is not null and r.data ->> 'habitId' <> 'agua'
        and r.data ->> 'level' in ('minimum', 'full', 'rest') and r.data ->> 'date' >= to_char(now() - interval '190 days', 'YYYY-MM-DD')
      group by 1) m), '{}'::jsonb) end,
    'us', case when k.scope = 'use' and p.id is not null then jsonb_build_object(
      'name', (select u.name from public.us_people u where u.user_id = other),
      'post', (select jsonb_build_object('id', i.id, 'text', i.data ->> 'text', 'photo', i.data ->> 'photo', 'card', i.data -> 'card' ->> 'title', 'at', i.created_at) from public.us_items i
        where i.pair = p.id and i.kind = 'post' and i.author = other and private.us_sees(i, k.user_id) order by i.created_at desc limit 1),
      'plans', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'mine', i.author = k.user_id, 'parent', i.parent, 'data', i.data, 'at', i.created_at, 'updatedAt', i.updated_at) order by i.created_at)
        from public.us_items i where i.pair = p.id and i.kind in ('plan', 'answer') and not i.deleted and private.us_sees(i, k.user_id)), '[]'::jsonb)) end);
end $$;
