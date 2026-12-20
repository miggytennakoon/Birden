-- Read only: lists sightings saved more than once. Changes nothing.
-- Supabase → SQL Editor → New query → paste → Run.
-- "copies" = how many rows. "extra" = how many could go while keeping one.
select bird_name, bird_sci, logged_at, coalesce(location_name, '(no place)') as place,
       count(*) as copies, count(*) - 1 as extra, min(id) as keep_id
from public.sightings
group by user_id, bird_name, bird_sci, logged_at, location_name
having count(*) > 1
order by copies desc, logged_at;

-- Same bird, same day, but different times (older versions saved the time of every tap):
-- select bird_name, (logged_at at time zone 'UTC')::date as day, count(*) as rows
-- from public.sightings group by user_id, bird_name, 2 having count(*) > 1 order by rows desc;
