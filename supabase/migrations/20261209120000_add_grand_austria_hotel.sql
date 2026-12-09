-- Allow 'Grand Austria Hotel' matches in public.matches.
do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.matches'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%7 Wonders%'
  loop
    execute format('alter table public.matches drop constraint %I', c_name);
  end loop;
end $$;

alter table public.matches
  add constraint matches_game_check
  check (game in ('Azul', '7 Wonders', 'Grand Austria Hotel'));
