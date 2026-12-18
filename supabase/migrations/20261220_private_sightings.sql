-- Private sightings (v99): only you can read the sightings in your account.
-- Community numbers and the website's feed come from two functions that never return coordinates.
-- Run it once in the SQL editor. It changes who can read, and doesn't touch any sightings.
begin;

-- The numbers on Profile. Totals only.
create or replace function public.community_stats()
returns json language sql stable security definer set search_path = ''
as $$
  select json_build_object(
    'birders',   (select count(*) from public.profiles),
    'sightings', (select count(*) from public.sightings),
    'species',   (select count(distinct bird_sci) from public.sightings),
    'week',      (select count(*) from public.sightings where logged_at >= now() - interval '7 days')
  );
$$;

-- The website's feed: who, the place name, how many, when. A place saved as bare coordinates has no name here.
create or replace function public.community_feed()
returns table (username text, location_name text, sightings bigint, latest timestamptz)
language sql stable security definer set search_path = ''
as $$
  select p.username, s.place, count(*), max(s.logged_at)
  from (
    select x.user_id, x.logged_at,
      case when x.location_name ~ '^\s*-?\d+(\.\d+)?\s*,\s*-?\d' then null else x.location_name end as place
    from public.sightings x
    where x.logged_at >= now() - interval '30 days'
  ) s
  join public.profiles p on p.id = s.user_id
  group by s.user_id, p.username, s.place, (s.logged_at at time zone 'UTC')::date
  order by max(s.logged_at) desc
  limit 25;
$$;

revoke all on function public.community_stats() from public;
revoke all on function public.community_feed()  from public;
grant execute on function public.community_stats() to anon, authenticated;
grant execute on function public.community_feed()  to anon, authenticated;

-- The change itself: your sightings are yours.
drop policy if exists "Public sightings" on public.sightings;
drop policy if exists "Own sightings read" on public.sightings;
create policy "Own sightings read" on public.sightings
  for select to authenticated using ((select auth.uid()) = user_id);

commit;
