-- Chaves para atalhos, widgets e calendário. Cada chave é de uma conta só, vale para um uso e pode ser cancelada em Ajustes.
-- O texto da chave aparece uma única vez, para quem criou. Aqui fica só o resumo dela, que não serve para entrar.
begin;
create schema if not exists private;
create table public.device_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 40),
  -- add: só acrescenta. use: lê o necessário e muda o item tocado. cal: só a agenda.
  scope text not null check (scope in ('add', 'use', 'cal')),
  hash bytea not null unique,
  tz text not null default 'America/Sao_Paulo',
  created_at timestamptz not null default now(),
  used_at timestamptz,
  day date not null default current_date,
  count integer not null default 0
);
create index device_keys_user on public.device_keys (user_id);
alter table public.device_keys enable row level security;
revoke all on public.device_keys from public, anon, authenticated;

create function public.key_new(label text, scope text, tz text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); secret text := 'juki_' || encode(extensions.gen_random_bytes(24), 'hex');
begin
  if me is null then raise exception 'login necessário'; end if;
  perform pg_advisory_xact_lock(hashtextextended('chaves:' || me::text, 0));
  if (select count(*) from public.device_keys k where k.user_id = me) >= 20 then raise exception 'chaves demais'; end if;
  insert into public.device_keys (user_id, name, scope, hash, tz) values (me, left(btrim(label), 40), key_new.scope, sha256(convert_to(secret, 'UTF8')),
    coalesce((select n.name from pg_catalog.pg_timezone_names n where n.name = key_new.tz), 'America/Sao_Paulo'));
  return secret;
end $$;
create function public.key_list() returns table (id uuid, name text, scope text, created_at timestamptz, used_at timestamptz) language sql stable security definer set search_path = '' as $$
  select k.id, k.name, k.scope, k.created_at, k.used_at from public.device_keys k where k.user_id = auth.uid() order by k.created_at $$;
create function public.key_drop(key_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.device_keys k where k.id = key_id and k.user_id = auth.uid() $$;

-- De quem é a chave, se ela servir para isto. Conta o uso do dia, para uma chave perdida não virar um cano aberto.
create function private.key_check(secret text, scopes text[]) returns public.device_keys language plpgsql security definer set search_path = '' as $$
declare k public.device_keys;
begin
  update public.device_keys d set used_at = now(), day = current_date, count = case when d.day = current_date then d.count + 1 else 1 end
  where d.hash = sha256(convert_to(coalesce(secret, ''), 'UTF8')) and d.scope = any (scopes) returning * into k;
  if k.id is null then raise exception 'chave inválida' using errcode = '28000'; end if;
  if k.count > 3000 then raise exception 'chave usada demais hoje' using errcode = '53400'; end if;
  return k;
end $$;

-- Só acrescenta. Se o registro já existe, nada muda, e a resposta não conta isso.
create function public.key_add(secret text, items jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare k public.device_keys;
begin
  k := private.key_check(secret, array['add', 'use']);
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) not between 1 and 5 then raise exception 'lote' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(items) i where i ->> 'kind' is null or i ->> 'kind' not in ('note', 'bank', 'money', 'wish', 'media', 'focus', 'ledger')
    or (i ->> 'kind' = 'ledger' and i ->> 'id' not like 'xp:focus:%') or i ? 'deletedAt'
    or i ->> 'id' is null or i ->> 'updatedAt' is null) then raise exception 'item' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(k.user_id::text, 0));
  insert into public.records (user_id, id, kind, data, updated_at)
  select k.user_id, i ->> 'id', i ->> 'kind', i, least((i ->> 'updatedAt')::timestamptz, now() + interval '1 minute') from jsonb_array_elements(items) i
  on conflict (user_id, id) do nothing;
end $$;

-- O que os widgets e as perguntas precisam, sem imagens nem observações. Anotações, revisões, estudos, trabalho e metas nunca saem por aqui.
create function public.key_read(secret text) returns jsonb language plpgsql security definer set search_path = '' as $$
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
    'us', case when k.scope = 'use' and p.id is not null then jsonb_build_object(
      'name', (select u.name from public.us_people u where u.user_id = other),
      'post', (select jsonb_build_object('id', i.id, 'text', i.data ->> 'text', 'photo', i.data ->> 'photo', 'card', i.data -> 'card' ->> 'title', 'at', i.created_at) from public.us_items i
        where i.pair = p.id and i.kind = 'post' and i.author = other and private.us_sees(i, k.user_id) order by i.created_at desc limit 1),
      'plans', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'mine', i.author = k.user_id, 'parent', i.parent, 'data', i.data, 'at', i.created_at, 'updatedAt', i.updated_at) order by i.created_at)
        from public.us_items i where i.pair = p.id and i.kind in ('plan', 'answer') and not i.deleted and private.us_sees(i, k.user_id)), '[]'::jsonb)) end);
end $$;

-- "Feito", cuidado de um toque e ok no gasto. Nada além do que o botão muda pode ser alterado.
create function public.key_mark(secret text, items jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare k public.device_keys; x jsonb; old public.records; t timestamptz; free text[];
begin
  k := private.key_check(secret, array['use']);
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) not between 1 and 4 then raise exception 'lote' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(k.user_id::text, 0));
  for x in select * from jsonb_array_elements(items) loop
    t := least((x ->> 'updatedAt')::timestamptz, now() + interval '1 minute');
    if t is null or x ->> 'id' is null then raise exception 'item' using errcode = '22023'; end if;
    select * into old from public.records r where r.user_id = k.user_id and r.id = x ->> 'id';
    free := case x ->> 'kind' when 'task' then array['status', 'doneOn', 'steps', 'updatedAt'] when 'bank' then array['deletedAt', 'updatedAt']
      when 'habitLog' then array['level', 'amount', 'updatedAt'] when 'occurrence' then array['status', 'doneOn', 'updatedAt'] end;
    if x ->> 'kind' = 'ledger' then
      if old.id is not null or x ->> 'id' !~ '^xp:(task|habit):' then continue; end if;
    elsif free is null then raise exception 'item' using errcode = '22023';
    elsif old.id is null then
      -- Marca nova só para um hábito ou tarefa que existe.
      if (x ->> 'kind' = 'habitLog' and x ->> 'id' = 'log:' || (x ->> 'habitId') || ':' || (x ->> 'date') and exists (select 1 from public.records r where r.user_id = k.user_id and r.id = x ->> 'habitId' and r.kind = 'habit')) is not true
        and (x ->> 'kind' = 'occurrence' and x ->> 'id' = 'occ:' || (x ->> 'taskId') || ':' || (x ->> 'date') and exists (select 1 from public.records r where r.user_id = k.user_id and r.id = x ->> 'taskId' and r.kind = 'task')) is not true
      then raise exception 'item' using errcode = '22023'; end if;
    elsif old.kind <> x ->> 'kind' then raise exception 'item' using errcode = '22023';
    elsif old.updated_at >= t then continue;
    else
      -- Só os campos do botão são levados em conta; o resto continua como está guardado.
      x := (old.data - free) || coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(x) e where e.key = any (free)), '{}'::jsonb);
    end if;
    insert into public.records as r (user_id, id, kind, data, updated_at) values (k.user_id, x ->> 'id', x ->> 'kind', x, t)
    on conflict (user_id, id) do update set data = excluded.data, updated_at = excluded.updated_at, rev = nextval('public.records_rev');
  end loop;
end $$;

-- Recado curto ou reação ao último recado. Só sai com um toque da pessoa. Avisa no celular respeitando o silêncio.
create function public.key_us(secret text, words text, react_to text default null) returns boolean language plpgsql security definer set search_path = '' as $$
declare k public.device_keys; p public.us_pairs; other uuid; new_id text; who text;
begin
  k := private.key_check(secret, array['add', 'use']);
  words := left(btrim(words), 500);
  if words is null or words = '' then raise exception 'item' using errcode = '22023'; end if;
  select * into p from public.us_pairs where k.user_id in (a, b) and state = 'on';
  if p.id is null then return false; end if;
  other := case when p.a = k.user_id then p.b else p.a end;
  perform pg_advisory_xact_lock(hashtextextended('us:' || p.id::text, 0));
  if (select count(*) from public.us_items i where i.pair = p.id) > 20000 then raise exception 'espaço cheio'; end if;
  if react_to is not null then
    if k.scope <> 'use' or length(words) > 20 or not exists (select 1 from public.us_items i where i.pair = p.id and i.id = react_to and i.kind = 'post' and private.us_sees(i, k.user_id)) then raise exception 'item' using errcode = '22023'; end if;
    insert into public.us_items as i (pair, id, kind, author, data, parent, updated_at) values (p.id, 'react:' || react_to || ':' || k.user_id, 'react', k.user_id, jsonb_build_object('emoji', words), react_to, now())
    on conflict (pair, id) do update set data = excluded.data, updated_at = excluded.updated_at, deleted = false where i.author = excluded.author;
    return true;
  end if;
  -- O mesmo toque duas vezes em um minuto é um recado só.
  if exists (select 1 from public.us_items i where i.pair = p.id and i.author = k.user_id and i.kind = 'post' and i.data ->> 'text' = words and i.created_at > now() - interval '1 minute') then return true; end if;
  new_id := gen_random_uuid()::text;
  insert into public.us_items (pair, id, kind, author, data, updated_at) values (p.id, new_id, 'post', k.user_id, jsonb_build_object('text', words, 'important', true), now());
  select nullif(u.name, '') into who from public.us_people u where u.user_id = k.user_id;
  perform private.us_tell(other, new_id, coalesce(who, 'us') || ' deixou um recado', words);
  return true;
end $$;
-- A foto do último recado que a pessoa já pode ver.
create function public.key_photo(secret text, photo uuid) returns text language plpgsql security definer set search_path = '' as $$
declare k public.device_keys;
begin
  k := private.key_check(secret, array['use']);
  return (select f.data from public.us_photos f join public.us_pairs p on p.id = f.pair where k.user_id in (p.a, p.b) and p.state = 'on' and f.id = photo
    and exists (select 1 from public.us_items i where i.pair = p.id and i.kind = 'post' and i.data ->> 'photo' = photo::text and i.author = f.author and private.us_sees(i, k.user_id)));
end $$;
-- Imagem de um desejo ou uma foto escolhida para os cartões, uma por vez.
create function public.key_image(secret text, record text) returns text language plpgsql security definer set search_path = '' as $$
declare k public.device_keys;
begin
  k := private.key_check(secret, array['use']);
  return (select case r.kind when 'photo' then r.data ->> 'data' else r.data ->> 'image' end from public.records r where r.user_id = k.user_id and r.id = record and r.kind in ('wish', 'media', 'photo') and not r.data ? 'deletedAt');
end $$;

revoke execute on function private.key_check(text, text[]) from public;
revoke execute on function public.key_new(text, text, text), public.key_list(), public.key_drop(uuid), public.key_add(text, jsonb), public.key_read(text), public.key_mark(text, jsonb), public.key_us(text, text, text), public.key_photo(text, uuid), public.key_image(text, text) from public, anon;
grant execute on function public.key_new(text, text, text), public.key_list(), public.key_drop(uuid) to authenticated;
-- Quem usa a chave não faz login: a própria chave é a prova.
grant execute on function public.key_add(text, jsonb), public.key_read(text), public.key_mark(text, jsonb), public.key_us(text, text, text), public.key_photo(text, uuid), public.key_image(text, text) to anon, authenticated;
commit;
-- Caminho de volta: drop function public.key_new, public.key_list, public.key_drop, public.key_add, public.key_read, public.key_mark, public.key_us, public.key_photo, public.key_image, private.key_check; drop table public.device_keys;
