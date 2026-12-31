-- "us": o espaço de duas contas, e apagar a própria conta.
-- As tabelas não têm política nem permissão: o app só chega nelas pelas funções abaixo, e cada função decide o que a pessoa pode ver.
-- Assim um comentário trancado, um presente escolhido ou o motivo de um horário ocupado nunca sai do servidor.
begin;
create schema if not exists private;

create table public.us_pairs (
  id uuid primary key default gen_random_uuid(),
  a uuid not null unique references auth.users (id) on delete cascade,
  b uuid not null unique references auth.users (id) on delete cascade,
  state text not null default 'off' check (state in ('off', 'invited', 'on')),
  by_user uuid,
  at timestamptz not null default now(),
  check (a <> b)
);
create table public.us_people (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (length(name) <= 60),
  symbol text not null default '' check (length(symbol) <= 20),
  groups text not null default '' check (length(groups) <= 2000),
  utts text not null default '' check (length(utts) <= 2000),
  quiet boolean not null default false,
  tz text not null default 'America/Sao_Paulo' check (length(tz) <= 60),
  hush boolean not null default true,
  hush_from time not null default '22:00',
  hush_to time not null default '06:00'
);
create table public.us_items (
  pair uuid not null references public.us_pairs (id) on delete cascade,
  id text not null check (length(id) between 1 and 160),
  kind text not null check (kind in ('post', 'reply', 'react', 'plan', 'answer', 'item', 'watch', 'progress', 'note', 'wish', 'gift', 'busy', 'focus', 'goal', 'voucher')),
  author uuid not null references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 20000),
  open_at timestamptz,
  parent text check (length(parent) <= 160),
  ep numeric,
  total numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null,
  deleted boolean not null default false,
  primary key (pair, id)
);
create index us_items_parent on public.us_items (pair, parent);
create table public.us_photos (
  pair uuid not null references public.us_pairs (id) on delete cascade,
  id uuid not null,
  author uuid not null references auth.users (id) on delete cascade,
  data text not null check (length(data) < 400000 and data ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$'),
  created_at timestamptz not null default now(),
  primary key (pair, id)
);
create index us_photos_author on public.us_photos (author);
alter table public.us_pairs enable row level security;
alter table public.us_people enable row level security;
alter table public.us_items enable row level security;
alter table public.us_photos enable row level security;
revoke all on public.us_pairs, public.us_people, public.us_items, public.us_photos from public, anon, authenticated;

-- Quem está comigo. Só vale com a ligação ativa.
create function private.us_mine() returns public.us_pairs language sql stable security definer set search_path = '' as $$
  select p from public.us_pairs p where auth.uid() in (p.a, p.b) and p.state = 'on' $$;
-- O que a outra pessoa escreveu e eu já posso ler. Presente escolhido nunca; cápsula só na data; comentário só para quem chegou lá.
create function private.us_sees(i public.us_items, who uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select i.author = who or (not i.deleted and i.kind <> 'gift' and (i.open_at is null or i.open_at <= now())
    and (i.kind <> 'note' or coalesce((select g.ep from public.us_items g where g.pair = i.pair and g.kind = 'progress' and g.parent = i.parent and g.author = who and not g.deleted limit 1), -1) >= i.ep)
    and (i.kind not in ('reply', 'react') or exists (select 1 from public.us_items p where p.pair = i.pair and p.id = i.parent and not p.deleted
      and (p.author = who or ((p.open_at is null or p.open_at <= now()) and p.kind not in ('gift', 'note')))))) $$;

create function private.us_tell(who uuid, ref text, title text, body text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.us_people; here timestamp; hold timestamptz := now();
begin
  select * into p from public.us_people where user_id = who;
  if p.quiet then return; end if;
  if found and p.hush and p.hush_from <> p.hush_to then
    here := now() at time zone p.tz;
    if (p.hush_from > p.hush_to and (here::time >= p.hush_from or here::time < p.hush_to)) or (p.hush_from < p.hush_to and here::time >= p.hush_from and here::time < p.hush_to) then
      hold := (here::date + p.hush_to + case when here::time >= p.hush_to then interval '1 day' else interval '0' end) at time zone p.tz;
    end if;
  end if;
  insert into public.push_queue (user_id, id, at, message)
  values (who, left('us:' || ref, 200), hold, jsonb_build_object('title', left(title, 80), 'body', left(body, 200), 'tag', 'us', 'url', '/us', 'silent', true))
  on conflict (user_id, id) do nothing;
end $$;
revoke execute on function private.us_mine(), private.us_sees(public.us_items, uuid), private.us_tell(uuid, text, text, text) from public;

-- Tudo que esta conta pode ver, de uma vez.
create function public.us_pull() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); p public.us_pairs; other uuid;
begin
  if me is null then raise exception 'login necessário'; end if;
  select * into p from public.us_pairs where me in (a, b);
  if not found then return jsonb_build_object('state', 'none'); end if;
  other := case when p.a = me then p.b else p.a end;
  return jsonb_build_object('state', p.state, 'mine', p.by_user = me, 'pair', p.id, 'now', now(),
    'other', case when p.state <> 'off' then (select jsonb_build_object('id', other, 'name', u.name, 'symbol', u.symbol, 'groups', u.groups, 'utts', u.utts) from public.us_people u where u.user_id = other) end,
    'quiet', coalesce((select u.quiet from public.us_people u where u.user_id = me), false),
    'items', case when p.state = 'on' then coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'mine', i.author = me, 'data', i.data, 'openAt', i.open_at, 'parent', i.parent, 'ep', i.ep, 'total', i.total, 'at', i.created_at, 'updatedAt', i.updated_at) order by i.created_at)
      from public.us_items i where i.pair = p.id and not i.deleted and private.us_sees(i, me)), '[]'::jsonb) else '[]'::jsonb end,
    'locked', case when p.state = 'on' then coalesce((select jsonb_agg(jsonb_build_object('kind', i.kind, 'openAt', i.open_at, 'parent', i.parent, 'ep', i.ep))
      from public.us_items i where i.pair = p.id and not i.deleted and i.author <> me and not private.us_sees(i, me) and (i.kind = 'note' or (i.kind = 'post' and i.open_at is not null))), '[]'::jsonb) else '[]'::jsonb end);
end $$;

-- Recebe a fila do aparelho. O que não pode ser gravado é ignorado sem explicar, para nenhuma resposta contar um segredo.
create function public.us_push(items jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); p public.us_pairs; other uuid; x jsonb; old public.us_items; t timestamptz; fresh boolean; gone boolean; k text; who text;
begin
  if me is null then raise exception 'login necessário'; end if;
  select * into p from private.us_mine();
  if p.id is null then raise exception 'sem ligação'; end if;
  if jsonb_array_length(items) > 200 then raise exception 'lote grande demais'; end if;
  other := case when p.a = me then p.b else p.a end;
  perform pg_advisory_xact_lock(hashtextextended('us:' || p.id::text, 0));
  if (select count(*) from public.us_items where pair = p.id) > 20000 then raise exception 'espaço cheio'; end if;
  for x in select * from jsonb_array_elements(items) loop
    k := x ->> 'kind'; t := least((x ->> 'updatedAt')::timestamptz, now() + interval '5 minutes'); gone := coalesce((x ->> 'deleted')::boolean, false);
    select * into old from public.us_items where pair = p.id and id = x ->> 'id';
    fresh := old.id is null;
    if not fresh and (old.kind <> k or old.updated_at >= t or (old.author <> me and k not in ('plan', 'item', 'goal', 'watch'))) then continue; end if;
    if fresh and gone then continue; end if;
    insert into public.us_items as i (pair, id, kind, author, data, open_at, parent, ep, updated_at, deleted)
    values (p.id, x ->> 'id', k, me, case when gone then '{}'::jsonb else x -> 'data' end, (x ->> 'openAt')::timestamptz, x ->> 'parent', (x ->> 'ep')::numeric, t, gone)
    on conflict (pair, id) do update set data = excluded.data, open_at = excluded.open_at, parent = excluded.parent, ep = excluded.ep, updated_at = excluded.updated_at, deleted = excluded.deleted;
    if fresh and k = 'post' and coalesce((x -> 'data' ->> 'important')::boolean, false) and (x ->> 'openAt') is null then
      select nullif(u.name, '') into who from public.us_people u where u.user_id = me;
      perform private.us_tell(other, x ->> 'id', coalesce(who, 'us') || ' deixou um recado', coalesce(nullif(x -> 'data' ->> 'text', ''), 'Abra o us para ver.'));
    elsif not fresh and gone then
      delete from public.push_queue where user_id = other and id = left('us:' || old.id, 200);
    end if;
  end loop;
  delete from public.us_photos f where f.pair = p.id and f.author = me and f.created_at < now() - interval '1 day'
    and not exists (select 1 from public.us_items i where i.pair = p.id and not i.deleted and i.data ->> 'photo' = f.id::text);
end $$;

-- Soma da meta dos dois. Não fica guardado quem somou.
create function public.us_add(goal text, amount numeric) returns void language plpgsql security definer set search_path = '' as $$
declare p public.us_pairs;
begin
  select * into p from private.us_mine();
  if p.id is null then raise exception 'sem ligação'; end if;
  if amount is null or abs(amount) > 1000000 then raise exception 'valor'; end if;
  update public.us_items set total = greatest(0, total + amount) where pair = p.id and id = goal and kind = 'goal' and not deleted;
end $$;

create function public.us_photo_put(photo uuid, content text) returns void language plpgsql security definer set search_path = '' as $$
declare p public.us_pairs;
begin
  select * into p from private.us_mine();
  if p.id is null then raise exception 'sem ligação'; end if;
  if (select count(*) from public.us_photos where pair = p.id and author = auth.uid()) >= 1500 then raise exception 'espaço cheio'; end if;
  insert into public.us_photos (pair, id, author, data) values (p.id, photo, auth.uid(), content) on conflict do nothing;
end $$;
-- Só entrega fotos de algo que a pessoa já pode ver.
create function public.us_photo_get(ids uuid[]) returns table (id uuid, data text) language sql stable security definer set search_path = '' as $$
  select f.id, f.data from public.us_photos f where f.pair = (private.us_mine()).id and f.id = any (ids[1:12])
    and (f.author = auth.uid() or exists (select 1 from public.us_items i where i.pair = f.pair and not i.deleted and i.author = f.author and i.data ->> 'photo' = f.id::text and private.us_sees(i, auth.uid()))) $$;

create function public.us_me(person jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare z text := person ->> 'tz';
begin
  if auth.uid() is null then raise exception 'login necessário'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names n where n.name = z) then z := null; end if;
  insert into public.us_people as u (user_id) values (auth.uid()) on conflict do nothing;
  update public.us_people u set name = coalesce(left(person ->> 'name', 60), u.name), symbol = coalesce(left(person ->> 'symbol', 20), u.symbol),
    groups = coalesce(left(person ->> 'groups', 2000), u.groups), utts = coalesce(left(person ->> 'utts', 2000), u.utts), quiet = coalesce((person ->> 'quiet')::boolean, u.quiet), tz = coalesce(z, u.tz),
    hush = coalesce((person ->> 'hush')::boolean, u.hush), hush_from = coalesce((person ->> 'from')::time, u.hush_from), hush_to = coalesce((person ->> 'to')::time, u.hush_to)
  where u.user_id = auth.uid();
end $$;

-- Convidar, aceitar e desfazer. O convite vale 7 dias. Desfazer apaga para as duas o que estava lá.
create function public.us_link(action text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); p public.us_pairs; who text;
begin
  select * into p from public.us_pairs where me in (a, b) for update;
  if me is null or p.id is null then raise exception 'sem ligação'; end if;
  if action = 'invite' and p.state = 'off' then
    update public.us_pairs set state = 'invited', by_user = me, at = now() where id = p.id;
    select nullif(u.name, '') into who from public.us_people u where u.user_id = me;
    perform private.us_tell(case when p.a = me then p.b else p.a end, 'convite:' || gen_random_uuid(), 'Convite para o us', coalesce(who || ' convidou você.', 'Você recebeu um convite.'));
  elsif action = 'accept' and p.state = 'invited' and p.by_user is distinct from me then
    if p.at < now() - interval '7 days' then raise exception 'convite vencido'; end if;
    update public.us_pairs set state = 'on', at = now() where id = p.id;
  elsif action = 'leave' and p.state <> 'off' then
    update public.us_pairs set state = 'off', by_user = me, at = now() where id = p.id;
    delete from public.us_items where pair = p.id;
    delete from public.us_photos where pair = p.id;
    delete from public.push_queue where user_id in (p.a, p.b) and id like 'us:%';
  end if;
end $$;

create function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'login necessário'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- A troca dos avisos do app não pode apagar um aviso do us que espera o silêncio acabar.
create or replace function public.set_reminders(items jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'login necessário'; end if;
  if jsonb_array_length(items) > 600 then raise exception 'avisos demais'; end if;
  perform pg_advisory_xact_lock(hashtextextended('avisos:' || (select auth.uid())::text, 0));
  delete from public.push_queue q where q.user_id = (select auth.uid()) and q.at > now() and q.id not like 'us:%';
  insert into public.push_queue as q (user_id, id, at, message)
  select (select auth.uid()), i ->> 'id', (i ->> 'at')::timestamptz, i -> 'message'
  from jsonb_array_elements(items) as i
  where (i ->> 'at')::timestamptz > now()
  on conflict (user_id, id) do update set at = excluded.at, message = excluded.message;
end $$;

revoke execute on function public.us_pull(), public.us_push(jsonb), public.us_add(text, numeric), public.us_photo_put(uuid, text), public.us_photo_get(uuid[]), public.us_me(jsonb), public.us_link(text), public.delete_my_account() from public, anon;
grant execute on function public.us_pull(), public.us_push(jsonb), public.us_add(text, numeric), public.us_photo_put(uuid, text), public.us_photo_get(uuid[]), public.us_me(jsonb), public.us_link(text), public.delete_my_account() to authenticated;
commit;
-- Caminho de volta: drop function public.us_pull, public.us_push, public.us_add, public.us_photo_put, public.us_photo_get, public.us_me, public.us_link, public.delete_my_account; drop table public.us_photos, public.us_items, public.us_people, public.us_pairs; drop function private.us_mine, private.us_tell;
