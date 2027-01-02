-- Birden — account deletion (Apple App Store guideline 5.1.1(v))
-- Updated by supabase/migrations/20261221_lock_down.sql (v105), which drops the friendships table.
-- Run once in the Supabase SQL editor (project lkbwrphnwanvwgcjkmjd).
-- The app calls it as: supa.rpc('delete_my_account')
--
-- SECURITY DEFINER so it can remove the auth.users row, but it only ever acts on
-- auth.uid() — the caller's own account. It takes no arguments.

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

  -- Other people's sightings logged "with" this user keep the bird, lose the link.
  update public.sightings set with_friend_id = null where with_friend_id = uid;
  delete from public.sightings   where user_id = uid;
  delete from public.profiles    where id = uid;
  delete from auth.users         where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public;
revoke all on function public.delete_my_account() from anon;
grant execute on function public.delete_my_account() to authenticated;
