-- Regalo de bienvenida (30 créditos) para todo usuario nuevo o invitado en beta.
-- Idempotente gracias a unique (ref, reason) en wallet_transactions.

insert into public.app_settings values ('welcome_credits', '30')
on conflict (key) do update set value = excluded.value;

create or replace function public.grant_welcome_for(p_user uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare
  amount integer := coalesce((select value::int from app_settings where key = 'welcome_credits'), 30);
  inserted integer;
begin
  if p_user is null then return 0; end if;
  insert into wallet_transactions (user_id, amount, reason, ref)
    values (p_user, amount, 'Bienvenida a SaludPlay', p_user::text || ':welcome')
    on conflict (ref, reason) do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return 0; end if;
  insert into wallets (user_id, balance) values (p_user, amount)
    on conflict (user_id) do update set balance = wallets.balance + amount, updated_at = now();
  return amount;
end $$;
revoke all on function public.grant_welcome_for from public, anon, authenticated;

create or replace function public.claim_welcome_credits()
returns integer language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  return public.grant_welcome_for(auth.uid());
end $$;
grant execute on function public.claim_welcome_credits to authenticated;

create or replace function public.on_auth_user_welcome()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.grant_welcome_for(new.id);
  return new;
end $$;

drop trigger if exists trg_auth_user_welcome on auth.users;
create trigger trg_auth_user_welcome
  after insert on auth.users
  for each row execute function public.on_auth_user_welcome();
