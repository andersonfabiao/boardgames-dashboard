-- Shared, public read-only players catalog; write access is restricted to the administrator email.
create table if not exists public.players (
  name text primary key check (length(btrim(name)) > 0),
  created_at timestamptz not null default now()
);

alter table public.players enable row level security;
revoke all on table public.players from anon, authenticated;
grant select on table public.players to anon, authenticated;
grant insert on table public.players to authenticated;

drop policy if exists "Anyone can read players" on public.players;
create policy "Anyone can read players"
  on public.players for select
  to anon, authenticated
  using (true);

drop policy if exists "Only the admin can insert players" on public.players;
create policy "Only the admin can insert players"
  on public.players for insert
  to authenticated
  with check (public.is_boardgames_admin());

-- Backfill existing players from already-recorded matches
insert into public.players (name)
select distinct btrim(p->>'name')
from public.matches, jsonb_array_elements(players) as p
where length(btrim(coalesce(p->>'name', ''))) > 0
on conflict (name) do nothing;

