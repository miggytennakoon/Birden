-- NOT APPLIED. Run only after the owner has looked at find_duplicate_sightings.sql and said yes.
-- Removes exact copies (same person, bird, time and place), keeping the oldest of each, then stops new
-- copies with a unique index. Notes and exact spots live in sighting_private, keyed by bird and day,
-- so nothing there is lost. Sightings of the same bird at different times are left alone.
-- One piece: if any line fails, nothing changes.
begin;

delete from public.sightings s
using public.sightings k
where s.user_id = k.user_id
  and s.bird_sci is not distinct from k.bird_sci
  and s.bird_name is not distinct from k.bird_name
  and s.logged_at = k.logged_at
  and coalesce(s.location_name, '') = coalesce(k.location_name, '')
  and s.id > k.id;

-- The app sends one row per bird per day; this keeps two phones syncing at once from both adding it.
-- (The app reads the account again and carries on if it meets this.)
create unique index if not exists sightings_no_repeats
  on public.sightings (user_id, bird_sci, logged_at, coalesce(location_name, ''));

commit;
