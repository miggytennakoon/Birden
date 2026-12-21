-- v108: profiles are private. Before this, anyone on the internet (even signed out) could list every
-- username with its join date, counts and photo ID switch. The app only needed that to check whether a
-- username is free, so that is now a small function that answers yes or no and nothing else.

drop policy if exists "Public profiles" on public.profiles;
drop policy if exists "Own profile read" on public.profiles;
create policy "Own profile read" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

-- Is this username free? Same format rule as the table (3 to 20 of a-z, 0-9, _). A bad name is never "free".
create or replace function public.username_available(name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select name ~ '^[a-z0-9_]{3,20}$'
     and not exists (select 1 from public.profiles p where p.username = name);
$$;

revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;
