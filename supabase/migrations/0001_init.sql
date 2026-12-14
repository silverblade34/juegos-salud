-- SaludPlay: esquema inicial (perfiles, packs, salas, billetera de créditos)
-- Aplicar con: supabase db push

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- perfiles
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default '',
  career text,
  university text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "perfil propio: leer" on public.profiles for select using (auth.uid() = id);
create policy "perfil propio: editar" on public.profiles for update using (auth.uid() = id);
create policy "perfil propio: crear" on public.profiles for insert with check (auth.uid() = id);

-- ------------------------------------------------------------------- packs
create table public.packs (
  id text primary key,
  owner_id uuid references auth.users on delete set null,
  title text not null,
  subject text not null,
  careers text[] not null default '{}',
  visibility text not null default 'private' check (visibility in ('public','unlisted','private','class')),
  data jsonb not null,                -- Pack validado con el esquema Zod de la app
  review_status text not null default 'draft' check (review_status in ('draft','ai','verified')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.packs enable row level security;
create policy "packs públicos o propios" on public.packs for select
  using (visibility in ('public','unlisted') or owner_id = auth.uid());
create policy "packs: crear propios" on public.packs for insert with check (owner_id = auth.uid());
create policy "packs: editar propios" on public.packs for update using (owner_id = auth.uid());

-- -------------------------------------------------------------- billetera
create table public.wallets (
  user_id uuid primary key references auth.users on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);
alter table public.wallets enable row level security;
create policy "billetera propia: leer" on public.wallets for select using (auth.uid() = user_id);
-- sin políticas de escritura: solo funciones security definer / service role modifican saldos

create table public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  amount integer not null,                 -- + recarga, - consumo
  reason text not null,
  ref text,                                -- id de cargo Culqi o id de sala
  created_at timestamptz not null default now(),
  unique (ref, reason)                     -- idempotencia de recargas y cobros
);
alter table public.wallet_transactions enable row level security;
create policy "movimientos propios: leer" on public.wallet_transactions for select using (auth.uid() = user_id);

create table public.credit_packages (
  id text primary key,
  credits integer not null,
  bonus integer not null default 0,
  price_cents integer not null,            -- céntimos de sol, IGV incluido
  active boolean not null default true
);
insert into public.credit_packages (id, credits, bonus, price_cents) values
  ('pack-5', 5, 0, 500), ('pack-10', 10, 2, 1000), ('pack-20', 20, 5, 2000), ('pack-50', 50, 15, 5000);
alter table public.credit_packages enable row level security;
create policy "paquetes: lectura pública" on public.credit_packages for select using (true);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  package_id text not null references public.credit_packages,
  amount_cents integer not null,
  provider text not null default 'culqi',
  provider_charge_id text unique,
  status text not null default 'pending' check (status in ('pending','paid','failed','refunded')),
  raw jsonb,
  created_at timestamptz not null default now()
);
alter table public.payments enable row level security;
create policy "pagos propios: leer" on public.payments for select using (auth.uid() = user_id);

create table public.app_settings (
  key text primary key,
  value jsonb not null
);
insert into public.app_settings values
  ('room_cost', '3'), ('free_rooms_per_week', '1'), ('room_hours', '24');
alter table public.app_settings enable row level security;
create policy "ajustes: lectura pública" on public.app_settings for select using (true);

-- Acredita créditos de un pago confirmado (llamar SOLO desde Edge Functions con service role)
create or replace function public.credit_wallet(p_user uuid, p_amount integer, p_reason text, p_ref text)
returns integer language plpgsql security definer set search_path = public as $$
declare new_balance integer;
begin
  insert into wallet_transactions (user_id, amount, reason, ref) values (p_user, p_amount, p_reason, p_ref)
    on conflict (ref, reason) do nothing;
  if not found then
    select balance into new_balance from wallets where user_id = p_user;
    return coalesce(new_balance, 0);           -- ya acreditado (webhook repetido)
  end if;
  insert into wallets (user_id, balance) values (p_user, p_amount)
    on conflict (user_id) do update set balance = wallets.balance + p_amount, updated_at = now()
    returning balance into new_balance;
  return new_balance;
end $$;
revoke all on function public.credit_wallet from public, anon, authenticated;

-- -------------------------------------------------------------------- salas
create table public.rooms (
  code text primary key,
  host_id uuid not null references auth.users on delete cascade,
  game_id text not null,
  pack_id text,
  max_players integer not null default 4,
  status text not null default 'lobby' check (status in ('lobby','playing','finished')),
  used_free boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.rooms enable row level security;
create policy "salas: lectura para autenticados" on public.rooms for select to authenticated using (true);
create policy "salas: el anfitrión actualiza" on public.rooms for update using (host_id = auth.uid());

create table public.room_players (
  room_code text references public.rooms on delete cascade,
  user_id uuid references auth.users on delete cascade,
  display_name text not null,
  joined_at timestamptz not null default now(),
  primary key (room_code, user_id)
);
alter table public.room_players enable row level security;
-- función security definer para evitar recursión de RLS al consultar la misma tabla
create or replace function public.is_room_member(p_code text) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from room_players where room_code = p_code and user_id = auth.uid());
$$;
create policy "jugadores: ver los de mis salas" on public.room_players for select
  using (public.is_room_member(room_code));
create policy "jugadores: unirme" on public.room_players for insert with check (user_id = auth.uid());

-- Crea una sala cobrando créditos de forma atómica (o usando la sala gratis de la semana)
create or replace function public.create_room(p_game_id text, p_pack_id text, p_max_players integer)
returns json language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  cost integer := (select value::int from app_settings where key = 'room_cost');
  free_limit integer := (select value::int from app_settings where key = 'free_rooms_per_week');
  hours integer := (select value::int from app_settings where key = 'room_hours');
  free_used integer;
  is_free boolean;
  new_code text;
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_max_players < 1 or p_max_players > 40 then raise exception 'INVALID_PLAYERS'; end if;

  select count(*) into free_used from rooms
    where host_id = uid and used_free and created_at >= date_trunc('week', now());
  is_free := free_used < free_limit;

  if not is_free then
    update wallets set balance = balance - cost, updated_at = now()
      where user_id = uid and balance >= cost;
    if not found then raise exception 'INSUFFICIENT_CREDITS'; end if;
  end if;

  loop
    new_code := (select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
                 from generate_series(1, 6));
    exit when not exists (select 1 from rooms where code = new_code);
  end loop;

  insert into rooms (code, host_id, game_id, pack_id, max_players, used_free, expires_at)
    values (new_code, uid, p_game_id, p_pack_id, p_max_players, is_free, now() + make_interval(hours => hours));
  insert into room_players (room_code, user_id, display_name)
    values (new_code, uid, coalesce((select display_name from profiles where id = uid), 'Anfitrión'));
  if not is_free then
    insert into wallet_transactions (user_id, amount, reason, ref) values (uid, -cost, 'Sala online ' || p_game_id, new_code);
  end if;

  return json_build_object('code', new_code, 'used_free', is_free);
end $$;
grant execute on function public.create_room to authenticated;
