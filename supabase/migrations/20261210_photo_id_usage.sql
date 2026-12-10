-- Photo ID daily usage (10/day per user; username 'miggy' unlimited).
-- NOT APPLIED YET — needs the owner's OK.
create table if not exists public.photo_id_usage (
  user_id uuid references auth.users on delete cascade,
  day date not null default (now() at time zone 'utc')::date,
  count int not null default 0,
  primary key (user_id, day)
);
alter table public.photo_id_usage enable row level security;
create policy "Own usage read" on public.photo_id_usage for select using (auth.uid() = user_id);
-- No insert/update policies: only the edge function (service role) writes.

-- Atomically claim one use. Returns the new count, or -1 if the cap is hit.
create or replace function public.claim_photo_id(p_user uuid, p_cap int)
returns int language plpgsql security definer set search_path = public as $$
declare c int;
begin
  insert into photo_id_usage(user_id, day, count) values (p_user, (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day) do update set count = photo_id_usage.count + 1
    where photo_id_usage.count < p_cap
  returning count into c;
  return coalesce(c, -1);
end $$;
revoke all on function public.claim_photo_id(uuid, int) from public, anon, authenticated;
