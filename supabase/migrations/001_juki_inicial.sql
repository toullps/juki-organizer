-- juki · organizador da vida — estrutura inicial do Supabase
-- Rode este arquivo inteiro uma vez no SQL Editor de um projeto novo.
-- Pode rodar de novo sem problema: ele não apaga dados.

-- 1) Dados do app: um documento por pessoa -------------------------------
create table if not exists public.app_state (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb       not null,
  rev        bigint      not null default 1,
  updated_at timestamptz not null default now()
);

comment on table public.app_state is 'Todos os dados do juki de cada pessoa (tarefas, Shoyo, finanças, shows...). rev aumenta a cada gravação para detectar edição em dois aparelhos ao mesmo tempo.';

alter table public.app_state enable row level security;

drop policy if exists "app_state: ler os próprios dados" on public.app_state;
create policy "app_state: ler os próprios dados" on public.app_state
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "app_state: criar os próprios dados" on public.app_state;
create policy "app_state: criar os próprios dados" on public.app_state
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "app_state: alterar os próprios dados" on public.app_state;
create policy "app_state: alterar os próprios dados" on public.app_state
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "app_state: apagar os próprios dados" on public.app_state;
create policy "app_state: apagar os próprios dados" on public.app_state
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.app_state from anon;
grant select, insert, update, delete on public.app_state to authenticated;

-- 2) Gravação segura entre aparelhos ---------------------------------------
-- Só grava se ninguém tiver gravado uma versão mais nova desde a última leitura
-- (p_base_rev). Se outro aparelho gravou antes, devolve erro 'conflito' e o app
-- pergunta qual versão manter. p_force = true sobrescreve de propósito.
create or replace function public.save_app_state(p_data jsonb, p_base_rev bigint, p_force boolean default false)
returns table (new_rev bigint, saved_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_cur bigint;
begin
  if v_uid is null then
    raise exception 'nao_autenticado' using errcode = '28000';
  end if;

  select s.rev into v_cur from public.app_state s where s.user_id = v_uid for update;

  if v_cur is null then
    insert into public.app_state (user_id, data, rev) values (v_uid, p_data, 1);
    return query select 1::bigint, now();
    return;
  end if;

  if not p_force and v_cur <> p_base_rev then
    raise exception 'conflito' using errcode = 'P0001', detail = v_cur::text;
  end if;

  update public.app_state s
     set data = p_data, rev = v_cur + 1, updated_at = now()
   where s.user_id = v_uid;

  return query select v_cur + 1, now();
end;
$$;

revoke all on function public.save_app_state(jsonb, bigint, boolean) from public, anon;
grant execute on function public.save_app_state(jsonb, bigint, boolean) to authenticated;

-- 3) Arquivos (PDFs, fotos, exames...) ------------------------------------
-- Bucket privado. Cada pessoa só acessa a pasta com o próprio id: <user_id>/<arquivo>
insert into storage.buckets (id, name, public, file_size_limit)
values ('arquivos', 'arquivos', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = 20971520;

drop policy if exists "arquivos: ler os próprios" on storage.objects;
create policy "arquivos: ler os próprios" on storage.objects
  for select to authenticated
  using (bucket_id = 'arquivos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "arquivos: enviar os próprios" on storage.objects;
create policy "arquivos: enviar os próprios" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'arquivos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "arquivos: atualizar os próprios" on storage.objects;
create policy "arquivos: atualizar os próprios" on storage.objects
  for update to authenticated
  using (bucket_id = 'arquivos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'arquivos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "arquivos: apagar os próprios" on storage.objects;
create policy "arquivos: apagar os próprios" on storage.objects
  for delete to authenticated
  using (bucket_id = 'arquivos' and (storage.foldername(name))[1] = (select auth.uid())::text);
