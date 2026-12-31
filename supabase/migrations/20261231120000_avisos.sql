-- Avisos com o app fechado. O app calcula os próximos avisos e guarda aqui; o servidor só envia na hora.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create table public.push_devices (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null check (length(endpoint) between 20 and 2000 and endpoint ~ '^https://[a-z0-9.-]+/'),
  p256dh text not null check (length(p256dh) between 20 and 200),
  auth text not null check (length(auth) between 8 and 100),
  label text not null default '' check (length(label) <= 60),
  created_at timestamptz not null default now(),
  primary key (user_id, endpoint)
);
alter table public.push_devices enable row level security;
create policy "ver os próprios aparelhos" on public.push_devices for select to authenticated using ((select auth.uid()) = user_id);
create policy "ligar o próprio aparelho" on public.push_devices for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "atualizar o próprio aparelho" on public.push_devices for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "desligar o próprio aparelho" on public.push_devices for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.push_devices from anon, authenticated;
grant select, insert, update, delete on public.push_devices to authenticated;

create table public.push_queue (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  at timestamptz not null,
  message jsonb not null check (jsonb_typeof(message) = 'object' and pg_column_size(message) < 2000),
  primary key (user_id, id)
);
create index push_queue_at on public.push_queue (at);
alter table public.push_queue enable row level security;
create policy "ver os próprios avisos" on public.push_queue for select to authenticated using ((select auth.uid()) = user_id);
create policy "criar os próprios avisos" on public.push_queue for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "mudar os próprios avisos" on public.push_queue for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "apagar os próprios avisos" on public.push_queue for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.push_queue from anon, authenticated;
grant select, insert, update, delete on public.push_queue to authenticated;

-- Troca os avisos futuros de uma vez. O que já venceu fica para o servidor enviar.
create function public.set_reminders(items jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'login necessário'; end if;
  if jsonb_array_length(items) > 600 then raise exception 'avisos demais'; end if;
  perform pg_advisory_xact_lock(hashtextextended('avisos:' || (select auth.uid())::text, 0));
  delete from public.push_queue q where q.user_id = (select auth.uid()) and q.at > now();
  insert into public.push_queue as q (user_id, id, at, message)
  select (select auth.uid()), i ->> 'id', (i ->> 'at')::timestamptz, i -> 'message'
  from jsonb_array_elements(items) as i
  where (i ->> 'at')::timestamptz > now()
  on conflict (user_id, id) do update set at = excluded.at, message = excluded.message;
end $$;
revoke execute on function public.set_reminders(jsonb) from public, anon;
grant execute on function public.set_reminders(jsonb) to authenticated;

-- Segredos do envio, fora do alcance da API. As chaves de envio são criadas pela própria função na primeira vez.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.push_config (
  one boolean primary key default true check (one),
  cron_key text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  url text,
  public_key text,
  private_key text
);
insert into private.push_config default values;

create function public.push_keys(new_public text default null, new_private text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if new_public is not null and new_private is not null then
    update private.push_config set public_key = new_public, private_key = new_private where public_key is null;
  end if;
  return (select jsonb_build_object('public', c.public_key, 'private', c.private_key) from private.push_config c);
end $$;
-- Entrega os avisos vencidos uma única vez, com os aparelhos de cada conta. Avisos com mais de 2 horas de atraso são descartados.
create function public.push_claim(key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if not exists (select 1 from private.push_config c where c.cron_key = key) then raise exception 'chave inválida'; end if;
  with due as (
    delete from public.push_queue q where (q.user_id, q.id) in (
      select d.user_id, d.id from public.push_queue d where d.at <= now() order by d.at limit 200 for update skip locked
    ) returning q.user_id, q.at, q.message
  )
  select coalesce(jsonb_agg(jsonb_build_object('user', p.user_id, 'endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth, 'message', due.message)), '[]'::jsonb)
  into result from due join public.push_devices p on p.user_id = due.user_id where due.at > now() - interval '2 hours';
  return result;
end $$;
revoke execute on function public.push_keys(text, text) from public, anon, authenticated;
revoke execute on function public.push_claim(text) from public, anon, authenticated;
grant execute on function public.push_keys(text, text) to service_role;
grant execute on function public.push_claim(text) to service_role;

-- A cada minuto, e só quando há algo para enviar.
create function private.push_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare c private.push_config;
begin
  if not exists (select 1 from public.push_queue where at <= now()) then return; end if;
  select * into c from private.push_config;
  if c.url is null then return; end if;
  perform net.http_post(url := c.url, body := '{"action":"send"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', c.cron_key), timeout_milliseconds := 20000);
end $$;
revoke execute on function private.push_tick() from public;
select cron.schedule('avisos', '* * * * *', 'select private.push_tick()');
-- O histórico do agendador cresce uma linha por minuto.
select cron.schedule('avisos-limpeza', '17 6 * * *', $$delete from cron.job_run_details where end_time < now() - interval '3 days'$$);
-- Depois de publicar a função "avisos": update private.push_config set url = 'https://SEU-PROJETO.supabase.co/functions/v1/avisos';
