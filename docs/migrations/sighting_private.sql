-- Birden v89 — personal notes and exact spots, readable only by their owner.
-- NOT APPLIED YET. Run once in the Supabase SQL editor (project lkbwrphnwanvwgcjkmjd).
-- Why a separate table: public.sightings has a "Public sightings" policy (using true),
-- so anything stored there can be read by anyone. Until this is run, the app keeps
-- notes and sub-locations on the phone.
create table if not exists public.sighting_private (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  bird_key     text not null,             -- lower-case scientific name (or common name)
  day          text not null default '',  -- YYYY-MM-DD, or '' for the bird's own note
  sub_location text,
  note         text,
  primary key (user_id, bird_key, day)
);
alter table public.sighting_private enable row level security;
create policy "Own private rows" on public.sighting_private
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.sighting_private from anon;
-- delete_my_account() removes the profile row, which cascades to this table.
