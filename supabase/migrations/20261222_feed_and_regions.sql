-- Community feed and regions (v106). No sightings are changed or removed.
-- 1. The website's feed shows only a region (a county or state) or a country, never a place name.
--    Some place names ended in exact coordinates, which the old feed could show.
-- 2. You can fill in the region of your own sightings, and nothing else about them.
-- It runs as one piece: if any line fails, nothing changes.
begin;

-- 1. The feed. Its columns change, so it is dropped and made again.
drop function if exists public.community_feed();
create function public.community_feed()
returns table (username text, location_name text, country text, sightings bigint, latest timestamptz)
language sql stable security definer set search_path = ''
as $$
  select p.username, s.region, s.cc, count(*), max(s.logged_at)
  from (
    select x.user_id, x.logged_at,
      -- a region label with any digit in it is left out, so no number can slip through
      case when x.subdivision_label ~ '[0-9]' then null else nullif(btrim(x.subdivision_label), '') end as region,
      case when upper(split_part(x.iso_subdivision, '-', 1)) ~ '^[A-Z]{2}$' then upper(split_part(x.iso_subdivision, '-', 1)) end as cc
    from public.sightings x
    where x.logged_at >= now() - interval '30 days'
  ) s
  join public.profiles p on p.id = s.user_id
  group by s.user_id, p.username, s.region, s.cc, (s.logged_at at time zone 'UTC')::date
  order by max(s.logged_at) desc
  limit 25;
$$;
revoke all on function public.community_feed() from public;
grant execute on function public.community_feed() to anon, authenticated;

-- 2. Regions. Only these two columns, and only on your own rows.
revoke update on public.sightings from anon, authenticated;
grant update (iso_subdivision, subdivision_label) on public.sightings to authenticated;
drop policy if exists "Own sightings region update" on public.sightings;
create policy "Own sightings region update" on public.sightings
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

commit;
