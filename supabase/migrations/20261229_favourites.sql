-- Birden v124: favourite birds and places, readable only by their owner.
create table if not exists public.favourites (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('bird','place')),
  key        text not null check (char_length(key) between 1 and 200),
  name       text check (char_length(name) <= 200),
  sci        text check (char_length(sci) <= 200),
  lat        double precision check (lat between -90 and 90),
  lng        double precision check (lng between -180 and 180),
  code       text check (char_length(code) <= 40),
  is_on      boolean not null default true,
  changed_at timestamptz not null default now(),
  primary key (user_id, kind, key)
);
alter table public.favourites enable row level security;
drop policy if exists "Own favourites" on public.favourites;
create policy "Own favourites" on public.favourites
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.favourites from anon;
grant select, insert, update, delete on public.favourites to authenticated;
