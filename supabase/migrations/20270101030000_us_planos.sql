-- Aviso de proposta: o celular da outra pessoa avisa quando chega um plano, uma resposta ou um cancelamento no us.
-- Usa o mesmo caminho do recado importante (private.us_tell), então respeita a pausa do us e o horário de silêncio de quem recebe.
create function private.us_plan_told() returns trigger language plpgsql security definer set search_path = '' as $$
declare p public.us_pairs; plan public.us_items; me uuid; other uuid; who text; zone text; ref text; head text; at timestamptz;
begin
  if new.deleted or new.kind not in ('plan', 'answer') then return new; end if;
  select * into p from public.us_pairs where id = new.pair;
  me := coalesce(auth.uid(), new.author); other := case when p.a = me then p.b else p.a end;
  if p.state <> 'on' or me not in (p.a, p.b) then return new; end if;
  if new.kind = 'plan' then plan := new; else select * into plan from public.us_items where pair = new.pair and id = new.parent and kind = 'plan' and not deleted; end if;
  if plan.id is null or plan.data ->> 'start' is null then return new; end if;
  if new.kind = 'plan' then
    if coalesce((new.data ->> 'off')::boolean, false) then
      if tg_op = 'INSERT' or coalesce((old.data ->> 'off')::boolean, false) then return new; end if;
      head := ' cancelou um plano';
    elsif tg_op = 'INSERT' then head := ' propôs um plano';
    elsif new.data ->> 'start' is distinct from old.data ->> 'start' then head := ' propôs outro horário';
    else return new; end if;
  else
    -- Quem propôs já topou, e uma resposta só vale para o horário atual.
    if me::text = plan.data ->> 'by' or new.data ->> 'start' is distinct from plan.data ->> 'start' or coalesce((plan.data ->> 'off')::boolean, false) then return new; end if;
    if tg_op = 'UPDATE' and old.data ->> 'yes' is not distinct from new.data ->> 'yes' and old.data ->> 'start' is not distinct from new.data ->> 'start' then return new; end if;
    head := case when (new.data ->> 'yes')::boolean then ' topou' else ' não pode nesse horário' end;
  end if;
  select nullif(u.name, '') into who from public.us_people u where u.user_id = me;
  select u.tz into zone from public.us_people u where u.user_id = other;
  at := (plan.data ->> 'start')::timestamptz;
  ref := 'plano:' || plan.id || ':';
  -- Um aviso segurado pelo silêncio dá lugar ao mais novo do mesmo plano.
  delete from public.push_queue q where q.user_id = other and starts_with(q.id, 'us:' || ref);
  ref := ref || extract(epoch from clock_timestamp())::bigint;
  perform private.us_tell(other, ref, coalesce(who, 'us') || head, coalesce(nullif(plan.data ->> 'title', ''), 'Plano') || ', ' || to_char(at at time zone coalesce(zone, 'America/Sao_Paulo'), 'DD/MM "às" HH24"h"MI'));
  update public.push_queue q set message = q.message || '{"url":"/us/planos","tag":"us-planos"}' where q.user_id = other and q.id = left('us:' || ref, 200);
  return new;
exception when others then
  -- O aviso é um extra: se algo der errado nele, o plano é gravado do mesmo jeito.
  return new;
end $$;
revoke execute on function private.us_plan_told() from public, anon, authenticated;
create trigger us_plan_told after insert or update on public.us_items for each row when (new.kind in ('plan', 'answer')) execute function private.us_plan_told();
-- Caminho de volta: drop trigger us_plan_told on public.us_items; drop function private.us_plan_told();
