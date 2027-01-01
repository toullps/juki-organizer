-- Prova das músicas do us. Roda depois das migrações, em um banco vazio de teste.
\set ON_ERROR_STOP on
\set a '''00000000-0000-4000-8000-00000000000a'''
\set b '''00000000-0000-4000-8000-00000000000b'''
insert into auth.users values (:a), (:b);
insert into public.us_pairs (a, b) values (:a, :b);
create function pg_temp.is(t text, got anyelement, want anyelement) returns void language plpgsql as $$ begin if got is distinct from want then raise exception 'FALHOU: % (%)', t, got; end if; raise notice 'ok: %', t; end $$;
create function pg_temp.names(a text, b text) returns void language sql as $$ select public.us_push(jsonb_build_array(jsonb_build_object('id', 'lastfm', 'kind', 'item', 'updatedAt', clock_timestamp(), 'data', jsonb_build_object('list', 'lastfm', 'title', a, 'note', b)))) $$;
create function pg_temp.now_(t text) returns jsonb language sql as $$ select jsonb_build_object('name', t, 'artist', '{"#text":"Ana"}'::jsonb, 'url', 'https://www.last.fm/music/x', '@attr', '{"nowplaying":"true"}'::jsonb) $$;
create function pg_temp.was(t text, at timestamptz) returns jsonb language sql as $$ select jsonb_build_object('name', t, 'artist', '{"#text":"Ana"}'::jsonb, 'url', 'javascript:x', 'date', jsonb_build_object('uts', extract(epoch from at)::bigint::text)) $$;
create function pg_temp.songs(who_ uuid) returns text language sql as $$ select string_agg(title, ',' order by at) from public.us_plays where who = who_ $$;
set request.uid = :a; select public.us_link('invite'); set request.uid = :b; select public.us_link('accept'); set request.uid = :a;
select private.us_hear_tick(); select pg_temp.is('sem nome não pergunta', (select count(*) from net.asked), 0::bigint);
select pg_temp.names('fm_a', 'fm_b'); select private.us_hear_tick(); select private.us_hear_tick();
select pg_temp.is('pergunta uma vez por pessoa', (select string_agg(split_part(url, '/', 4), ',' order by url) from net.asked), 'fm_a,fm_b');
insert into net._http_response select h.req, 200, jsonb_build_object('track', pg_temp.was('Antiga', now() - interval '3 hours'))::text, now() from private.us_hearing h where h.who = :a;
insert into net._http_response select h.req, 200, '<html>', now() from private.us_hearing h where h.who = :b;
select private.us_hear_tick(); select pg_temp.is('guarda a última e recusa link de fora', (select title || link from public.us_plays), 'Antiga'); select pg_temp.is('resposta estranha não para a rotina', (select count(*) from private.us_hearing where req is null), 2::bigint);
select private.us_heard(:a, pg_temp.now_('Um'), now()); select pg_temp.is('vista uma vez ainda não conta', pg_temp.songs(:a), 'Antiga');
select private.us_heard(:a, pg_temp.now_('Um'), now() + interval '1 minute'), private.us_heard(:a, pg_temp.now_('Um'), now() + interval '2 minutes'); select pg_temp.is('tocando conta uma vez', pg_temp.songs(:a), 'Antiga,Um');
select private.us_heard(:a, pg_temp.was('Um', now() - interval '40 seconds'), now() + interval '4 minutes'); select pg_temp.is('a hora certa não repete', pg_temp.songs(:a), 'Antiga,Um');
select private.us_heard(:a, pg_temp.now_('Pulada'), now() + interval '5 minutes'), private.us_heard(:a, pg_temp.now_('Dois'), now() + interval '6 minutes'), private.us_heard(:a, pg_temp.now_('Dois'), now() + interval '7 minutes'); select pg_temp.is('pulada não entra', pg_temp.songs(:a), 'Antiga,Um,Dois');
select private.us_heard(:b, pg_temp.was('Dele', now() - interval '1 hour'), now());
set role authenticated;
select pg_temp.is('os dois veem', (select string_agg((x ->> 'title') || (x ->> 'mine'), ',') from jsonb_array_elements(public.us_plays_since(now() - interval '1 day')) x), 'Doistrue,Umtrue,Delefalse,Antigatrue');
set request.uid = '00000000-0000-4000-8000-00000000000c'; select pg_temp.is('quem é de fora não vê', public.us_plays_since('2000-01-01'), '[]'::jsonb);
do $$ begin perform 1 from public.us_plays; raise exception 'FALHOU: tabela aberta'; exception when insufficient_privilege then raise notice 'ok: tabela fechada'; end $$;
do $$ begin perform private.us_hear_tick(); raise exception 'FALHOU: rotina aberta'; exception when insufficient_privilege then raise notice 'ok: rotina fechada'; end $$;
reset role; set request.uid = :a;
select pg_temp.names('fm_a', ''); select private.us_hear_tick();
select pg_temp.is('nome tirado some da leitura', (select count(*) from jsonb_array_elements(public.us_plays_since('2000-01-01')) x where x ->> 'mine' = 'false'), 0::bigint); select pg_temp.is('e para de perguntar', (select string_agg(name, ',') from private.us_hearing), 'fm_a');
select public.us_link('leave'); select private.us_hear_tick(); select pg_temp.is('sair apaga tudo', (select count(*) from public.us_plays) + (select count(*) from private.us_hearing), 0::bigint);
