-- Regalo diario y cobro de sesiones individuales.
-- El cliente de desarrollo usa una billetera local (src/core/billing/wallet.ts);
-- en producción estas funciones son la única forma de mover el saldo.

insert into public.app_settings values
  ('daily_bonus', '2'), ('solo_session_cost', '1'), ('local_group_cost', '1')
on conflict (key) do update set value = excluded.value;

-- Entrega el regalo del día (una vez por día calendario de Lima). Idempotente:
-- la restricción unique (ref, reason) de wallet_transactions evita duplicados.
create or replace function public.claim_daily_bonus()
returns integer language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  bonus integer := (select value::int from app_settings where key = 'daily_bonus');
  day text := to_char(now() at time zone 'America/Lima', 'YYYY-MM-DD');
  inserted integer;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  insert into wallet_transactions (user_id, amount, reason, ref)
    values (uid, bonus, 'Regalo diario', uid::text || ':' || day)
    on conflict (ref, reason) do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return 0; end if;
  insert into wallets (user_id, balance) values (uid, bonus)
    on conflict (user_id) do update set balance = wallets.balance + bonus, updated_at = now();
  return bonus;
end $$;
grant execute on function public.claim_daily_bonus to authenticated;

-- Cobra una acción individual (repaso, práctica, desafío, partida contra bots o en el mismo
-- dispositivo). El precio sale de app_settings: el cliente solo dice qué tipo de acción es.
create or replace function public.spend_credits(p_kind text, p_reason text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  cost integer;
  new_balance integer;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  cost := case p_kind
    when 'solo' then (select value::int from app_settings where key = 'solo_session_cost')
    when 'local' then (select value::int from app_settings where key = 'local_group_cost')
    else null end;
  if cost is null then raise exception 'INVALID_KIND'; end if;
  update wallets set balance = balance - cost, updated_at = now()
    where user_id = uid and balance >= cost
    returning balance into new_balance;
  if not found then raise exception 'INSUFFICIENT_CREDITS'; end if;
  insert into wallet_transactions (user_id, amount, reason, ref)
    values (uid, -cost, left(p_reason, 120), gen_random_uuid()::text);
  return new_balance;
end $$;
grant execute on function public.spend_credits to authenticated;
