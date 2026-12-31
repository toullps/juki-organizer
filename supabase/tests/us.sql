-- Prova direta no banco, sem passar pela tela: duas contas ligadas e uma de fora. Roda em um banco vazio de teste.
\set ON_ERROR_STOP on
\set a '''00000000-0000-4000-8000-00000000000a'''
\set b '''00000000-0000-4000-8000-00000000000b'''
\set c '''00000000-0000-4000-8000-00000000000c'''
insert into auth.users values (:a), (:b), (:c);
insert into public.us_pairs (a, b) values (:a, :b);
create function pg_temp.ok(t text, v boolean) returns void language plpgsql as $$ begin if v is not true then raise exception 'FALHOU: %', t; end if; raise notice 'ok: %', t; end $$;
create function pg_temp.fails(t text, q text) returns void language plpgsql as $$ begin begin execute q; exception when others then raise notice 'ok: % (%)', t, sqlerrm; return; end; raise exception 'FALHOU: %', t; end $$;
create function pg_temp.has(i text) returns boolean language sql as $$ select exists (select 1 from jsonb_array_elements(public.us_pull() -> 'items') x where x ->> 'id' = i) $$;
create function pg_temp.put(i text, k text, d jsonb default '{}', x jsonb default '{}') returns void language sql as $$ select public.us_push(jsonb_build_array(jsonb_build_object('id', i, 'kind', k, 'data', d, 'updatedAt', clock_timestamp()) || x)) $$;
set role authenticated;

set request.uid = :a;
select pg_temp.fails('sem ligação não grava', $$select pg_temp.put('p0', 'post')$$);
select public.us_me('{"name":"A","tz":"Nada/Errado","hush":false}'), public.us_link('invite');
select pg_temp.fails('tabela fechada para leitura', 'select * from public.us_items');
select pg_temp.fails('tabela fechada para gravação', 'update public.us_pairs set state = ''on''');
select public.us_link('accept');
select pg_temp.ok('quem convida não aceita por conta própria', public.us_pull() ->> 'state' = 'invited');
set request.uid = :c;
select pg_temp.ok('conta de fora não vê nada', public.us_pull() = '{"state":"none"}');
select pg_temp.fails('conta de fora não aceita', $$select public.us_link('accept')$$);
set request.uid = :b;
select public.us_me('{"name":"B","tz":"Asia/Tokyo","hush":false,"groups":"G"}'), public.us_link('accept');
select pg_temp.ok('ligação ativa', public.us_pull() ->> 'state' = 'on' and public.us_pull() -> 'other' ->> 'name' = 'A');

-- recado, edição e autoria
select pg_temp.put('p1', 'post', '{"text":"oi"}');
set request.uid = :a;
select pg_temp.ok('o outro vê o recado', pg_temp.has('p1'));
select pg_temp.put('p1', 'post', '{"text":"trocado"}');
select pg_temp.ok('ninguém edita o recado do outro', (public.us_pull() -> 'items' -> 0 -> 'data' ->> 'text') = 'oi');
select pg_temp.put('p1', 'post', '{}', '{"deleted":true}');
select pg_temp.ok('ninguém apaga o recado do outro', pg_temp.has('p1'));
set request.uid = :c;
select pg_temp.fails('conta de fora não grava', $$select pg_temp.put('x', 'post')$$);

-- comentário trancado
set request.uid = :a;
select pg_temp.put('w1', 'watch', '{"title":"Série"}'), pg_temp.put('w1:a', 'progress', '{}', '{"parent":"w1","ep":5}'), pg_temp.put('n1', 'note', '{"text":"SPOILER"}', '{"parent":"w1","ep":5}');
set request.uid = :b;
select pg_temp.ok('comentário trancado sem progresso', not pg_temp.has('n1') and public.us_pull()::text not like '%SPOILER%');
select pg_temp.ok('mas dá para saber que existe', (public.us_pull() -> 'locked' -> 0 ->> 'ep') = '5');
select pg_temp.put('w1:b', 'progress', '{}', '{"parent":"w1","ep":4}');
select pg_temp.ok('trancado no episódio anterior', public.us_pull()::text not like '%SPOILER%');
select pg_temp.put('n1', 'note', '{}', '{"parent":"w1","ep":0}');
select pg_temp.ok('não dá para destrancar mexendo no comentário', public.us_pull()::text not like '%SPOILER%');
select pg_temp.put('w1:b', 'progress', '{}', '{"parent":"w1","ep":5}');
select pg_temp.ok('abre para quem chegou lá', pg_temp.has('n1'));

-- cápsula e foto
select pg_temp.put('k1', 'post', '{"text":"CAPSULA","photo":"00000000-0000-4000-8000-0000000000f1"}', jsonb_build_object('openAt', now() + interval '1 day'));
select public.us_photo_put('00000000-0000-4000-8000-0000000000f1', 'data:image/png;base64,AAAA');
set request.uid = :a;
select pg_temp.ok('cápsula fechada', public.us_pull()::text not like '%CAPSULA%');
select pg_temp.ok('foto da cápsula fechada', (select count(*) from public.us_photo_get(array['00000000-0000-4000-8000-0000000000f1']::uuid[])) = 0);
set request.uid = :b;
select pg_temp.put('k1', 'post', '{"text":"CAPSULA","photo":"00000000-0000-4000-8000-0000000000f1"}');
set request.uid = :a;
select pg_temp.ok('aberta, com a foto', pg_temp.has('k1') and (select count(*) from public.us_photo_get(array['00000000-0000-4000-8000-0000000000f1']::uuid[])) = 1);
set request.uid = :c;
select pg_temp.ok('conta de fora não vê foto', (select count(*) from public.us_photo_get(array['00000000-0000-4000-8000-0000000000f1']::uuid[])) = 0);

-- presente
set request.uid = :a;
select pg_temp.put('d1', 'wish', '{"title":"Livro"}');
set request.uid = :b;
select pg_temp.put('g1', 'gift', '{"wish":"d1"}', '{"parent":"d1"}');
select pg_temp.ok('quem dá vê', pg_temp.has('g1'));
set request.uid = :a;
select pg_temp.ok('quem fez o desejo não vê nem indício', public.us_pull()::text not like '%g1%' and public.us_pull()::text not like '%gift%');
select pg_temp.put('g1', 'gift', '{"x":1}');
select pg_temp.ok('colidir com o presente não conta nada', public.us_pull()::text not like '%g1%');

-- item em comum e soma
select pg_temp.put('l1', 'item', '{"title":"Filme"}'), pg_temp.put('m1', 'goal', '{"title":"Páginas"}');
set request.uid = :b;
select pg_temp.put('l1', 'item', '{"title":"Filme","done":true}'), public.us_add('m1', 30);
set request.uid = :a;
select public.us_add('m1', 12), pg_temp.put('m1', 'goal', '{"title":"Páginas lidas"}');
select pg_temp.ok('os dois marcam a lista', (select x -> 'data' ->> 'done' from jsonb_array_elements(public.us_pull() -> 'items') x where x ->> 'id' = 'l1') = 'true');
select pg_temp.ok('a soma junta e sobrevive à edição', (select (x ->> 'total')::numeric from jsonb_array_elements(public.us_pull() -> 'items') x where x ->> 'id' = 'm1') = 42);

-- avisos
select pg_temp.put('i1', 'post', '{"text":"importante","important":true}');
set request.uid = :b;
select public.us_me('{"quiet":true}');
set request.uid = :a;
select pg_temp.put('i2', 'post', '{"text":"segurado","important":true}');
select pg_temp.ok('modo quietinho não aparece para o outro', public.us_pull() -> 'other' ? 'quiet' = false);
reset role;
select pg_temp.ok('avisa só o importante, e não no modo quietinho', (select array_agg(id order by id) from public.push_queue where user_id = :b and id not like '%convite%') = array['us:i1']);
update public.us_people set quiet = false, hush = true, hush_from = '00:00', hush_to = '23:59' where user_id = :b;
set role authenticated; select pg_temp.put('i3', 'post', '{"important":true}'); reset role;
select pg_temp.ok('silêncio segura o aviso', (select at > now() or (now() at time zone 'Asia/Tokyo')::time >= '23:59' from public.push_queue where id = 'us:i3'));
set role authenticated; set request.uid = :b; select public.set_reminders('[]'); reset role;
select pg_temp.ok('trocar os avisos do app não apaga o do us', exists (select 1 from public.push_queue where id = 'us:i3'));

-- desfazer e apagar a conta
set role authenticated; set request.uid = :b; select public.us_link('leave');
set request.uid = :a;
select pg_temp.fails('aparelho atrasado não grava depois de desfeito', $$select pg_temp.put('p9', 'post')$$);
select pg_temp.ok('nada sobra', public.us_pull() ->> 'state' = 'off' and public.us_pull() -> 'items' = '[]');
reset role; select pg_temp.ok('nem no banco', (select count(*) from public.us_items) + (select count(*) from public.us_photos) = 0);
set role authenticated; select public.us_link('invite'); reset role;
update public.us_pairs set at = now() - interval '8 days';
set role authenticated; set request.uid = :b;
select pg_temp.fails('convite vencido', $$select public.us_link('accept')$$);
select public.delete_my_account();
reset role; select pg_temp.ok('conta apagada, só a própria', (select count(*) from auth.users) = 2);
