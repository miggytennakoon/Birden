-- Lock down (v105). Nobody's sightings or accounts are changed.
-- 1. Bird pages: only the server can write the shared text. Everyone can still read it.
-- 2. The unused friendships table goes, and Delete account stops mentioning it.
-- 3. Usernames are checked here too, not only in the app.
-- 4. Faster checks on who owns a row, and two indexes (from the Performance Advisor).
-- It runs as one piece: if any line fails, nothing changes.
begin;

-- 1. Bird pages
drop policy if exists "Authenticated cache write"  on public.bird_info_cache;
drop policy if exists "Authenticated cache update" on public.bird_info_cache;
revoke insert, update, delete, truncate on public.bird_info_cache from anon, authenticated;

-- 2. Friends. Delete account has to be updated in the same step, or it would stop working.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in';
  end if;

  update public.sightings set with_friend_id = null where with_friend_id = uid;
  delete from public.sightings   where user_id = uid;
  delete from public.profiles    where id = uid;
  delete from auth.users         where id = uid;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

do $$
begin
  if to_regclass('public.friendships') is not null then
    if exists (select 1 from public.friendships) then
      raise exception 'friendships is not empty, so nothing was changed';
    end if;
    drop policy if exists "Friendships visible" on public.friendships;
    drop table public.friendships;
  end if;
end;
$$;

-- 3. Usernames: 3 to 20 of a-z, 0-9 and _
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,20}$');

-- 4. Same rules as before, worked out once per query instead of once per row
alter policy "Own profile insert"   on public.profiles  with check ((select auth.uid()) = id);
alter policy "Own profile update"   on public.profiles  using ((select auth.uid()) = id);
alter policy "Own sightings insert" on public.sightings with check ((select auth.uid()) = user_id);
alter policy "Own sightings delete" on public.sightings using ((select auth.uid()) = user_id);
alter policy "Own private rows"     on public.sighting_private
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create index if not exists sightings_user      on public.sightings (user_id);
create index if not exists photo_id_usage_user on public.photo_id_usage (user_id);

commit;
