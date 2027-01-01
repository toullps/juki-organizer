-- Dois acertos nos avisos do celular. Nenhum registro muda; só a fila de avisos (push_queue).
begin;

-- 1. Marcar algo como feito no widget ou no atalho tira da fila as repetições daquele aviso.
-- Antes, o aparelho continuava lembrando até o app ser aberto. No app nada muda: ele já refaz a fila inteira.
create function private.mark_hush() returns trigger language plpgsql security definer set search_path = '' as $$
declare heads text[]; meta numeric;
begin
  -- Só as marcas que chegam por chave. Quem está no app tem login.
  if auth.uid() is not null then return new; end if;
  if new.kind = 'task' and new.data ->> 'status' = 'done' then heads := array['task|' || new.id || '|'];
  elsif new.kind = 'occurrence' and new.data ->> 'status' = 'done' then heads := array['task|' || (new.data ->> 'taskId') || '@' || (new.data ->> 'date') || '|'];
  elsif new.kind = 'habitLog' and new.data ->> 'habitId' = 'agua' then
    select (r.data ->> 'target')::numeric into meta from public.records r where r.user_id = new.user_id and r.id = 'agua' and r.kind = 'habit';
    if (new.data ->> 'amount')::numeric >= coalesce(meta, 2000) then heads := array['water|agua|' || (new.data ->> 'date') || '|']; end if;
  elsif new.kind = 'habitLog' and new.data ->> 'level' in ('minimum', 'full', 'rest') then heads := array['habit|' || (new.data ->> 'habitId') || '|' || (new.data ->> 'date') || '|'];
  end if;
  if heads[1] is not null then delete from public.push_queue q where q.user_id = new.user_id and starts_with(q.id, heads[1]); end if;
  return new;
exception when others then
  return new;
end $$;
revoke execute on function private.mark_hush() from public, anon, authenticated;
create trigger mark_hush after insert or update on public.records for each row when (new.kind in ('task', 'occurrence', 'habitLog')) execute function private.mark_hush();

-- 2. O celular avisa quando a outra pessoa põe algo num projeto dos dois, nas drs ou nas listas, ou responde um post seu.
-- Usa o caminho de sempre (private.us_tell), então respeita a pausa do us e o horário de silêncio de quem recebe.
-- Espera 3 minutos e junta: várias coisas no mesmo lugar viram um aviso só. Posts comuns e reações continuam sem avisar.
create function private.us_item_told() returns trigger language plpgsql security definer set search_path = '' as $$
declare p public.us_pairs; head public.us_items; was public.push_queue; me uuid := auth.uid(); other uuid; who text; list text := new.data ->> 'list'; place text; title text; body text; url text; n int;
begin
  if me is null or new.deleted then return new; end if;
  select * into p from public.us_pairs where id = new.pair;
  if p.state <> 'on' or me not in (p.a, p.b) then return new; end if;
  other := case when p.a = me then p.b else p.a end;
  if not private.us_sees(new, other) then return new; end if;
  body := coalesce(nullif(new.data ->> 'title', ''), 'Abra o us para ver.');
  if new.kind = 'reply' then
    if tg_op <> 'INSERT' then return new; end if;
    select * into head from public.us_items i where i.pair = new.pair and i.id = new.parent and i.author = other and not i.deleted;
    if head.id is null then return new; end if;
    place := 'resposta:' || head.id; title := ' respondeu você'; body := coalesce(nullif(new.data ->> 'text', ''), 'Abra o us para ver.'); url := '/us';
  elsif list in ('proj', 'dr') then
    if new.parent is null then head := new; else select * into head from public.us_items i where i.pair = new.pair and i.id = new.parent and not i.deleted; end if;
    if head.id is null then return new; end if;
    if tg_op = 'INSERT' then
      title := case when new.parent is null then case list when 'dr' then ' criou uma dr nova' else ' criou um projeto para vocês' end else ' pôs algo em ' || coalesce(nullif(left(head.data ->> 'title', 40), ''), 'us') end;
    elsif list = 'proj' and new.parent is not null and coalesce((new.data -> 'entry' ->> 'done')::boolean, false) and not coalesce((old.data -> 'entry' ->> 'done')::boolean, false) then
      title := ' concluiu algo em ' || coalesce(nullif(left(head.data ->> 'title', 40), ''), 'us');
    else return new; end if;
    place := list || ':' || head.id; url := case list when 'dr' then '/us/drs/' else '/us/projetos/' end || head.id;
  elsif tg_op = 'INSERT' and list in ('Filmes', 'K-pop', 'Jogos', 'Para ler', 'Músicas', 'Para fazer online') then
    place := 'lista:' || list; url := '/us/listas';
    title := ' pôs algo na lista ' || case list when 'Filmes' then 'Filmes e séries' when 'Para fazer online' then 'Para fazer' else list end;
  else return new; end if;
  select * into was from public.push_queue q where q.user_id = other and q.id = left('us:' || place, 200) for update;
  if was.id is not null then
    n := coalesce((was.message ->> 'n')::int, 0) + 1;
    update public.push_queue q set message = q.message || jsonb_build_object('n', n, 'body', left(coalesce(q.message ->> 'first', ''), 160) || ' e mais ' || n) where q.user_id = other and q.id = was.id;
    return new;
  end if;
  select nullif(u.name, '') into who from public.us_people u where u.user_id = me;
  perform private.us_tell(other, place, coalesce(who, 'us') || title, body);
  update public.push_queue q set at = greatest(q.at, now() + interval '3 minutes'), message = q.message || jsonb_build_object('url', url, 'tag', left('us-' || place, 100), 'first', left(body, 160))
  where q.user_id = other and q.id = left('us:' || place, 200);
  return new;
exception when others then
  -- O aviso é um extra: se algo der errado nele, o item é gravado do mesmo jeito.
  return new;
end $$;
revoke execute on function private.us_item_told() from public, anon, authenticated;
create trigger us_item_told after insert or update on public.us_items for each row when (new.kind in ('item', 'reply')) execute function private.us_item_told();
commit;
-- Caminho de volta: drop trigger mark_hush on public.records; drop trigger us_item_told on public.us_items; drop function private.mark_hush(), private.us_item_told();
