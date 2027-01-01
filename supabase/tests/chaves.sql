-- Prova direta das chaves no banco: o que cada uma alcança e o que nunca alcança. Roda depois de base.sql e das migrações.
\set ON_ERROR_STOP on
\set a '''00000000-0000-4000-8000-00000000000a'''
\set b '''00000000-0000-4000-8000-00000000000b'''
insert into auth.users values (:a, '{}'), (:b, '{"look":"gotico"}');
insert into public.us_pairs (a, b, state) values (:a, :b, 'on');
insert into public.us_people (user_id, name, hush) values (:a, 'A', false), (:b, 'B', false);
create function pg_temp.ok(t text, v boolean) returns void language plpgsql as $$ begin if v is not true then raise exception 'FALHOU: %', t; end if; raise notice 'ok: %', t; end $$;
create function pg_temp.fails(t text, q text) returns void language plpgsql as $$ begin begin execute q; exception when others then raise notice 'ok: % (%)', t, sqlerrm; return; end; raise exception 'FALHOU: %', t; end $$;
create function pg_temp.rec(i text, k text, x jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('id', i, 'kind', k, 'updatedAt', clock_timestamp(), 'createdAt', clock_timestamp()) || x) $$;
create function pg_temp.push(i jsonb) returns void language sql as $$ select public.push_records(jsonb_build_array(jsonb_build_object('id', i -> 0 ->> 'id', 'kind', i -> 0 ->> 'kind', 'updated_at', i -> 0 ->> 'updatedAt', 'data', i -> 0))) $$;
create function pg_temp.sees(k text, i text) returns boolean language sql as $$ select exists (select 1 from jsonb_array_elements(public.key_read(k) -> 'records') x where x ->> 'id' = i) $$;
create temp table k (n text primary key, v text); grant all on k to anon, authenticated;
set role authenticated;
set request.uid = :b;
insert into k values ('b_use', public.key_new('widgets', 'use', 'Asia/Tokyo'));
select pg_temp.push(pg_temp.rec('b-task', 'task', '{"title":"só do B","status":"open"}'));
set request.uid = :a;
insert into k values ('add', public.key_new('atalhos', 'add', 'Nada/Errado')), ('use', public.key_new('widgets', 'use', 'America/Sao_Paulo')), ('cal', public.key_new('agenda', 'cal', 'America/Sao_Paulo')), ('gone', public.key_new('velha', 'use', 'America/Sao_Paulo'));
select pg_temp.fails('uso inventado não existe', $$select public.key_new('x', 'tudo', '')$$);
select pg_temp.fails('a tabela é fechada', 'select * from public.device_keys');
select pg_temp.ok('a lista não mostra a chave nem o resumo', (select count(*) = 4 and not bool_or(to_jsonb(l) ? 'hash') from public.key_list() l));
select pg_temp.push(pg_temp.rec('t1', 'task', '{"title":"Carta","status":"open","description":"íntimo"}'));
select pg_temp.push(pg_temp.rec('h1', 'habit', '{"name":"Água"}'));
select pg_temp.push(pg_temp.rec('n1', 'note', '{"text":"segredo"}'));
select pg_temp.push(pg_temp.rec('m1', 'money', '{"title":"Luz","cents":100}'));
select pg_temp.push(pg_temp.rec('w1', 'wish', '{"title":"Álbum","status":"want","image":"data:x"}'));
select public.key_drop((select id from public.key_list() where name = 'velha'));

set role anon; set request.uid = '';
select pg_temp.fails('sem login não cria chave', $$select public.key_new('x', 'use', '')$$);
select pg_temp.fails('chave cancelada não abre', $$select public.key_read((select v from k where n = 'gone'))$$);
select pg_temp.fails('chave errada não abre', $$select public.key_read('juki_00')$$);
select pg_temp.fails('chave vazia não abre', $$select public.key_read(null)$$);

-- atalhos: só acrescenta
select pg_temp.fails('atalhos não leem', $$select public.key_read((select v from k where n = 'add'))$$);
select pg_temp.fails('atalhos não marcam', $$select public.key_mark((select v from k where n = 'add'), pg_temp.rec('t1', 'task', '{"status":"done"}'))$$);
select public.key_add((select v from k where n = 'add'), pg_temp.rec('n2', 'note', '{"text":"nova"}'));
select public.key_add((select v from k where n = 'add'), pg_temp.rec('n1', 'note', '{"text":"trocada"}'));
select public.key_add((select v from k where n = 'add'), pg_temp.rec('b1', 'bank', '{"cents":1700}'));
select pg_temp.fails('atalhos não criam ajustes', $$select public.key_add((select v from k where n = 'add'), pg_temp.rec('settings', 'settings'))$$);
select pg_temp.fails('atalhos não criam pontos de tarefa', $$select public.key_add((select v from k where n = 'add'), pg_temp.rec('xp:task:t1:0', 'ledger'))$$);

-- widgets
select pg_temp.ok('widgets veem a tarefa sem a observação', (select not x ? 'description' from jsonb_array_elements(public.key_read((select v from k where n = 'use')) -> 'records') x where x ->> 'id' = 't1'));
select pg_temp.ok('widgets não veem anotações', not pg_temp.sees((select v from k where n = 'use'), 'n1'));
select pg_temp.ok('uma conta não vê a outra', not pg_temp.sees((select v from k where n = 'use'), 'b-task') and pg_temp.sees((select v from k where n = 'b_use'), 'b-task'));
select pg_temp.ok('fuso e visual da conta', (public.key_read((select v from k where n = 'b_use')) ->> 'tz') = 'Asia/Tokyo' and (public.key_read((select v from k where n = 'b_use')) ->> 'goth')::boolean);
select public.key_mark((select v from k where n = 'use'), pg_temp.rec('t1', 'task', '{"title":"trocado","status":"done","doneOn":"2027-01-02"}'));
select public.key_mark((select v from k where n = 'use'), pg_temp.rec('log:h1:2027-01-02', 'habitLog', '{"habitId":"h1","date":"2027-01-02","level":"full"}'));
select public.key_mark((select v from k where n = 'use'), pg_temp.rec('b1', 'bank', '{"deletedAt":"2027-01-02"}'));
select pg_temp.fails('marca só de hábito que existe', $$select public.key_mark((select v from k where n = 'use'), pg_temp.rec('log:zz:2027-01-02', 'habitLog', '{"habitId":"zz","date":"2027-01-02"}'))$$);
select pg_temp.fails('tarefa nova não entra por aqui', $$select public.key_mark((select v from k where n = 'use'), pg_temp.rec('t9', 'task', '{"title":"x"}'))$$);
select pg_temp.fails('dinheiro não muda por aqui', $$select public.key_mark((select v from k where n = 'use'), pg_temp.rec('m1', 'money', '{"cents":1}'))$$);
select pg_temp.fails('tarefa da outra conta não existe aqui', $$select public.key_mark((select v from k where n = 'use'), pg_temp.rec('b-task', 'task', '{"status":"done"}'))$$);
select pg_temp.ok('imagem do desejo', public.key_image((select v from k where n = 'use'), 'w1') = 'data:x' and public.key_image((select v from k where n = 'b_use'), 'w1') is null and public.key_image((select v from k where n = 'use'), 'n1') is null);

-- calendário
select pg_temp.ok('calendário só vê a agenda', pg_temp.sees((select v from k where n = 'cal'), 't1') and not pg_temp.sees((select v from k where n = 'cal'), 'm1') and public.key_read((select v from k where n = 'cal')) -> 'us' = 'null'::jsonb);
select pg_temp.fails('calendário não escreve', $$select public.key_add((select v from k where n = 'cal'), pg_temp.rec('n3', 'note'))$$);

-- us
select pg_temp.ok('recado sai', public.key_us((select v from k where n = 'add'), '🖤'));
select pg_temp.ok('dois toques são um recado', public.key_us((select v from k where n = 'add'), '🖤'));
select pg_temp.ok('o outro lê o recado', public.key_read((select v from k where n = 'b_use')) -> 'us' -> 'post' ->> 'text' = '🖤');
select pg_temp.ok('o outro reage', public.key_us((select v from k where n = 'b_use'), '🦇', public.key_read((select v from k where n = 'b_use')) -> 'us' -> 'post' ->> 'id'));
select pg_temp.fails('reagir só ao que existe', $$select public.key_us((select v from k where n = 'b_use'), '🦇', 'nada')$$);
reset role;
select pg_temp.ok('um recado e um aviso', (select count(*) from public.us_items where kind = 'post') = 1 and (select count(*) from public.push_queue where user_id = :b) = 1);
select pg_temp.ok('anotação que existia não foi trocada', (select data ->> 'text' from public.records where user_id = :a and id = 'n1') = 'segredo');
select pg_temp.ok('feito muda só o que o botão muda', (select data ->> 'title' = 'Carta' and data ->> 'status' = 'done' and data ->> 'description' = 'íntimo' from public.records where user_id = :a and id = 't1'));
select pg_temp.ok('o banco não guarda a chave', not exists (select 1 from public.device_keys d, k where encode(d.hash, 'escape') like '%' || k.v || '%'));
