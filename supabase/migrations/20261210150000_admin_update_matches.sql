-- Allow authorized administrators to edit existing matches in public.matches.
grant update on table public.matches to authenticated;

drop policy if exists "Only the admin can update matches" on public.matches;

create policy "Only the admin can update matches"
  on public.matches for update
  to authenticated
  using (public.is_boardgames_admin())
  with check (public.is_boardgames_admin());
