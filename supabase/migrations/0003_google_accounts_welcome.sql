-- Cuentas con Google y créditos de bienvenida.
-- Al crearse un usuario en auth.users (primer "Continuar con Google") se crea su perfil y se
-- le regalan los créditos de bienvenida UNA sola vez: la restricción unique (ref, reason) de
-- wallet_transactions hace que credit_wallet sea idempotente.

insert into public.app_settings values ('welcome_credits', '30')
on conflict (key) do update set value = excluded.value;

alter table public.profiles
  add column if not exists avatar_url text,
  add column if not exists email text;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  bonus integer := coalesce((select value::int from app_settings where key = 'welcome_credits'), 30);
begin
  insert into profiles (id, display_name, avatar_url, email)
    values (
      new.id,
      coalesce(meta->>'full_name', meta->>'name', split_part(coalesce(new.email, ''), '@', 1), ''),
      coalesce(meta->>'avatar_url', meta->>'picture'),
      new.email
    )
    on conflict (id) do update
      set display_name = case when profiles.display_name = '' then excluded.display_name else profiles.display_name end,
          avatar_url = coalesce(excluded.avatar_url, profiles.avatar_url),
          email = coalesce(excluded.email, profiles.email);
  -- los invitados anónimos no reciben bienvenida (evita crear cuentas para farmear créditos);
  -- la reciben cuando vinculan su cuenta de Google (trigger de abajo)
  if coalesce(new.is_anonymous, false) then
    return new;
  end if;
  perform credit_wallet(new.id, bonus, 'Bienvenida a SaludPlay', new.id::text || ':welcome');
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- invitado anónimo que luego entra con Google: recibe la bienvenida en ese momento
drop trigger if exists on_auth_user_upgraded on auth.users;
create trigger on_auth_user_upgraded
  after update of is_anonymous on auth.users
  for each row when (old.is_anonymous and not new.is_anonymous)
  execute function public.handle_new_user();
