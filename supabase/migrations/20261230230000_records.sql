-- Todos os registros do app em uma tabela só: cada um tem id próprio e pertence a uma conta.
create sequence public.records_rev;

create table public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  kind text not null check (length(kind) between 1 and 40),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 200000),
  updated_at timestamptz not null,
  rev bigint not null default nextval('public.records_rev'),
  primary key (user_id, id)
);
create index records_user_rev on public.records (user_id, rev);

alter table public.records enable row level security;
create policy "ver os próprios registros" on public.records for select to authenticated using ((select auth.uid()) = user_id);
create policy "criar os próprios registros" on public.records for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "mudar os próprios registros" on public.records for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.records from anon, authenticated;
grant select, insert, update on public.records to authenticated;
revoke all on sequence public.records_rev from anon, authenticated;
grant usage on sequence public.records_rev to authenticated;

-- Vale a edição mais recente. A trava por conta garante que `rev` apareça em ordem para os outros aparelhos.
create function public.push_records(items jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'login necessário'; end if;
  if jsonb_array_length(items) > 500 then raise exception 'lote grande demais'; end if;
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text, 0));
  insert into public.records as r (user_id, id, kind, data, updated_at)
  select (select auth.uid()), i ->> 'id', i ->> 'kind', i -> 'data', (i ->> 'updated_at')::timestamptz
  from jsonb_array_elements(items) as i
  on conflict (user_id, id) do update
    set kind = excluded.kind, data = excluded.data, updated_at = excluded.updated_at, rev = nextval('public.records_rev')
    where excluded.updated_at > r.updated_at;
end $$;
revoke execute on function public.push_records(jsonb) from public, anon;
grant execute on function public.push_records(jsonb) to authenticated;
