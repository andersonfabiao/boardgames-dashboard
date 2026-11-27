-- Shared, public read-only game history; write access is restricted to the administrator email.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.boardgames_admins (
  email text primary key check (email = lower(email))
);
alter table private.boardgames_admins enable row level security;
revoke all on table private.boardgames_admins from public, anon, authenticated;

create function public.is_boardgames_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.boardgames_admins a
    where a.email = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );
$$;
revoke all on function public.is_boardgames_admin() from public, anon;
grant execute on function public.is_boardgames_admin() to authenticated;

create table public.matches (
  game text not null check (game in ('Azul', '7 Wonders')),
  id text not null,
  match_date text not null,
  variant text not null default '',
  venue text not null default '',
  city text not null default '',
  latitude double precision,
  longitude double precision,
  players jsonb not null check (jsonb_typeof(players) = 'array'),
  created_at timestamptz not null default now(),
  primary key (game, id),
  check ((latitude is null and longitude is null) or
         (latitude between -90 and 90 and longitude between -180 and 180))
);

create index matches_date_game_idx on public.matches (match_date desc, game);

alter table public.matches enable row level security;
revoke all on table public.matches from anon, authenticated;
grant select on table public.matches to anon, authenticated;
grant insert on table public.matches to authenticated;

create policy "Anyone can read game history"
  on public.matches for select
  to anon, authenticated
  using (true);

create policy "Only the admin can insert matches"
  on public.matches for insert
  to authenticated
  with check (public.is_boardgames_admin());
