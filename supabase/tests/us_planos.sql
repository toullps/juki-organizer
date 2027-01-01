-- Prova do aviso de proposta. Roda depois das migrações, em um banco vazio de teste.
\set ON_ERROR_STOP on
\set a '''00000000-0000-4000-8000-00000000000a'''
\set b '''00000000-0000-4000-8000-00000000000b'''
insert into auth.users values (:a), (:b);
insert into public.us_pairs (a, b) values (:a, :b);
create function pg_temp.put(i text, k text, d jsonb default '{}', x jsonb default '{}') returns void language sql as $$ select public.us_push(jsonb_build_array(jsonb_build_object('id', i, 'kind', k, 'data', d, 'updatedAt', clock_timestamp()) || x)) $$;
create function pg_temp.is(t text, who uuid, want text) returns void language plpgsql as $$ declare got text; begin
  select string_agg((message ->> 'title') || ' | ' || (message ->> 'body') || ' | ' || (message ->> 'url'), ' ; ' order by at, id) into got from public.push_queue where user_id = who and id like 'us:plano:%';
  if got is distinct from want then raise exception 'FALHOU: % (%)', t, got; end if; raise notice 'ok: %', t; end $$;
set request.uid = :a; select public.us_me('{"name":"A","tz":"America/Sao_Paulo","hush":false}'), public.us_link('invite');
set request.uid = :b; select public.us_me('{"name":"B","tz":"Asia/Tokyo","hush":false}'), public.us_link('accept');
set request.uid = :a;
select pg_temp.put('p', 'plan', jsonb_build_object('title', 'Filme', 'start', '2027-01-08T23:00:00.000Z', 'by', :a));
select pg_temp.is('proposta avisa no fuso de quem recebe', :b, 'A propôs um plano | Filme, 09/01 às 08h00 | /us/planos');
select pg_temp.is('quem propõe não recebe', :a, null);
select pg_temp.put('p', 'plan', jsonb_build_object('title', 'Filme bom', 'start', '2027-01-08T23:00:00.000Z', 'by', :a));
select pg_temp.is('mudar só o nome não avisa', :b, 'A propôs um plano | Filme, 09/01 às 08h00 | /us/planos');
set request.uid = :b;
select pg_temp.put('r', 'answer', '{"yes":true,"start":"2027-01-08T23:00:00.000Z"}', '{"parent":"p"}');
select pg_temp.is('resposta avisa quem propôs', :a, 'B topou | Filme bom, 08/01 às 20h00 | /us/planos');
select pg_temp.put('p', 'plan', jsonb_build_object('title', 'Filme bom', 'start', '2027-01-09T23:00:00.000Z', 'by', :b));
select pg_temp.is('outro horário troca o aviso anterior', :a, 'B propôs outro horário | Filme bom, 09/01 às 20h00 | /us/planos');
set request.uid = :a;
select pg_temp.put('ra', 'answer', '{"yes":false,"start":"2027-01-09T23:00:00.000Z"}', '{"parent":"p"}');
select pg_temp.is('não pode', :b, 'A não pode nesse horário | Filme bom, 10/01 às 08h00 | /us/planos');
select pg_temp.put('p', 'plan', jsonb_build_object('title', 'Filme bom', 'start', '2027-01-09T23:00:00.000Z', 'by', :b, 'off', true));
select pg_temp.is('cancelar avisa', :b, 'A cancelou um plano | Filme bom, 10/01 às 08h00 | /us/planos');
select pg_temp.put('ruim', 'plan', jsonb_build_object('title', 'x', 'start', 'sem data', 'by', :a));
do $$ begin if not exists (select 1 from public.us_items where id = 'ruim') then raise exception 'FALHOU: plano com data estranha'; end if; raise notice 'ok: erro no aviso não impede o plano'; end $$;
delete from public.push_queue; update public.us_people set quiet = true where user_id = :b;
select pg_temp.put('q', 'plan', jsonb_build_object('title', 'Jogo', 'start', '2027-01-08T23:00:00.000Z', 'by', :a));
select pg_temp.is('quem pausou o us não recebe', :b, null);
