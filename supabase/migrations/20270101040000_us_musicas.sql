-- Músicas do us: o servidor anota a última música de cada perfil do Last.fm que está no us, mesmo com o app fechado.
-- O serviço público só entrega a música de agora ou a última. Por isso a rotina pergunta a cada minuto enquanto toca e bem menos quando está parado.
begin;
create table public.us_plays (
  who uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null,
  pair uuid not null references public.us_pairs (id) on delete cascade,
  name text not null,
  title text not null check (length(title) between 1 and 300),
  artist text not null default '' check (length(artist) <= 300),
  album text not null default '' check (length(album) <= 300),
  link text not null default '' check (length(link) <= 600),
  primary key (who, at)
);
create index us_plays_pair on public.us_plays (pair, at);
-- Em que pé está a pergunta de cada pessoa.
create table private.us_hearing (
  who uuid primary key references auth.users (id) on delete cascade,
  pair uuid not null references public.us_pairs (id) on delete cascade,
  name text not null,
  req bigint,
  next_at timestamptz not null default now(),
  title text, artist text, since timestamptz,
  polls int not null default 0
);
alter table public.us_plays enable row level security;
alter table private.us_hearing enable row level security;
revoke all on public.us_plays, private.us_hearing from public, anon, authenticated;

-- O nome de cada um no Last.fm, como está escrito no us. Só com a ligação ativa.
create function private.us_names() returns table (who uuid, pair uuid, name text) language sql stable security definer set search_path = '' as $$
  select x.who, x.pair, x.name from (
    select i.author as who, i.pair, btrim(i.data ->> 'title') as name from public.us_items i join public.us_pairs p on p.id = i.pair and p.state = 'on' where i.id = 'lastfm' and i.kind = 'item' and not i.deleted
    union all
    select case when p.a = i.author then p.b else p.a end, i.pair, btrim(i.data ->> 'note') from public.us_items i join public.us_pairs p on p.id = i.pair and p.state = 'on' where i.id = 'lastfm' and i.kind = 'item' and not i.deleted
  ) x where x.name ~ '^[A-Za-z][A-Za-z0-9_-]{1,14}$' $$;

-- Guarda uma música. A mesma, vista tocando e depois com a hora certa, é uma vez só.
create function private.us_play(h private.us_hearing, t jsonb, moment timestamptz) returns void language plpgsql security definer set search_path = '' as $$
declare song text := left(t ->> 'name', 300); singer text := left(coalesce(t #>> '{artist,#text}', ''), 300); url text := coalesce(t ->> 'url', '');
begin
  if exists (select 1 from public.us_plays p where p.who = h.who and p.title = song and p.artist = singer and p.at between moment - interval '6 minutes' and moment + interval '6 minutes') then return; end if;
  insert into public.us_plays (who, at, pair, name, title, artist, album, link)
  values (h.who, moment, h.pair, h.name, song, singer, left(coalesce(t #>> '{album,#text}', ''), 300), case when length(url) <= 600 and starts_with(url, 'https://www.last.fm/music/') then url else '' end)
  on conflict (who, at) do nothing;
end $$;

create function private.us_heard(person uuid, t jsonb, seen timestamptz) returns void language plpgsql security definer set search_path = '' as $$
declare h private.us_hearing; song text := left(t ->> 'name', 300); singer text := left(coalesce(t #>> '{artist,#text}', ''), 300); moment timestamptz;
begin
  select * into h from private.us_hearing where who = person;
  if h.who is null or coalesce(song, '') = '' then return; end if;
  if t #>> '{@attr,nowplaying}' = 'true' then
    if h.title = song and h.artist = singer then h.polls := h.polls + 1; else h.title := song; h.artist := singer; h.since := seen; h.polls := 1; end if;
    -- Só conta depois de vista duas vezes: uma música pulada não entra.
    if h.polls = 2 then perform private.us_play(h, t, h.since); end if;
    h.next_at := seen + interval '50 seconds';
  else
    moment := to_timestamp((t #>> '{date,uts}')::bigint);
    if moment between seen - interval '30 days' and seen + interval '5 minutes' then perform private.us_play(h, t, moment); end if;
    h.title := null; h.artist := null; h.since := null; h.polls := 0;
    h.next_at := seen + case when moment > seen - interval '2 hours' then interval '110 seconds' else interval '290 seconds' end;
  end if;
  update private.us_hearing set title = h.title, artist = h.artist, since = h.since, polls = h.polls, next_at = h.next_at where who = person;
end $$;

-- A cada minuto: lê as respostas que chegaram e faz as perguntas que venceram.
create function private.us_hear_tick() returns void language plpgsql security definer set search_path = '' as $$
declare x record;
begin
  for x in select h.who, r.status_code, r.content, r.created from private.us_hearing h join net._http_response r on r.id = h.req loop
    begin
      if x.status_code = 200 then perform private.us_heard(x.who, x.content::jsonb -> 'track', x.created); end if;
    exception when others then null; -- uma resposta estranha não para a rotina
    end;
    update private.us_hearing set req = null where who = x.who;
  end loop;
  delete from public.us_plays p where not exists (select 1 from public.us_pairs q where q.id = p.pair and q.state = 'on');
  delete from private.us_hearing h where not exists (select 1 from private.us_names() n where n.who = h.who and n.name = h.name);
  insert into private.us_hearing (who, pair, name) select n.who, n.pair, n.name from private.us_names() n on conflict (who) do nothing;
  for x in select h.who, h.name from private.us_hearing h where h.next_at <= now() loop
    -- Se a resposta não vier, tenta de novo em 5 minutos.
    update private.us_hearing set next_at = now() + interval '290 seconds',
      req = net.http_get(url := 'https://lastfm-last-played.biancarosa.com.br/' || x.name || '/latest-song', timeout_milliseconds := 10000) where who = x.who;
  end loop;
end $$;

-- O que os dois ouviram desde uma data. Só para quem está na ligação, e só dos perfis que ainda estão no us.
create function public.us_plays_since(since timestamptz) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('mine', x.who = auth.uid(), 'at', x.at, 'title', x.title, 'artist', x.artist, 'album', x.album, 'link', x.link) order by x.at desc), '[]'::jsonb)
  from (select p.* from public.us_plays p join private.us_names() n on n.who = p.who and n.pair = p.pair and n.name = p.name
    where p.pair = (select (private.us_mine()).id) and p.at >= since order by p.at desc limit 10000) x $$;

revoke execute on function private.us_names(), private.us_play(private.us_hearing, jsonb, timestamptz), private.us_heard(uuid, jsonb, timestamptz), private.us_hear_tick() from public, anon, authenticated;
revoke execute on function public.us_plays_since(timestamptz) from public, anon;
grant execute on function public.us_plays_since(timestamptz) to authenticated;
select cron.schedule('us-musicas', '* * * * *', 'select private.us_hear_tick()');
-- Nome tirado ou trocado: o que era dele sai no dia seguinte. O resto fica por pouco mais de um ano.
select cron.schedule('us-musicas-limpeza', '27 6 * * *', $$delete from public.us_plays p where p.at < now() - interval '400 days' or not exists (select 1 from private.us_names() n where n.who = p.who and n.name = p.name)$$);
commit;
-- Caminho de volta: select cron.unschedule('us-musicas'), cron.unschedule('us-musicas-limpeza'); drop function public.us_plays_since, private.us_hear_tick, private.us_heard, private.us_play, private.us_names; drop table private.us_hearing, public.us_plays;
