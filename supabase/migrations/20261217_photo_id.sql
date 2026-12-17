-- Photo ID (v94): daily counts and a usage log. NOT APPLIED YET: the owner runs this.
-- No photos and no coordinates are stored. Signed-out devices and IP addresses appear only as SHA-256 hashes.

-- How many each person, device, IP address, and everyone together ('total') has used today (UTC).
create table public.photo_id_usage (
  subject text not null,
  day     date not null default (now() at time zone 'utc')::date,
  kind    text not null check (kind in ('user', 'device', 'ip', 'total')),
  count   int  not null default 0,
  user_id uuid references auth.users (id) on delete cascade, -- signed-in people only
  primary key (subject, day)
);
alter table public.photo_id_usage enable row level security;
revoke all on public.photo_id_usage from anon, authenticated;
grant select on public.photo_id_usage to authenticated;
create policy "Own photo ID usage" on public.photo_id_usage
  for select to authenticated using ((select auth.uid()) = user_id);

-- One row per photo ID attempt, so the owner can see what it costs. Nobody can read it from the app.
create table public.photo_id_log (
  id            bigint generated always as identity primary key,
  at            timestamptz not null default now(),
  subject       text not null,
  kind          text not null,
  user_id       uuid references auth.users (id) on delete cascade,
  model         text not null,
  input_tokens  int  not null default 0,
  output_tokens int  not null default 0,
  outcome       text not null check (outcome in ('ok', 'not_bird', 'limit', 'refused', 'error')),
  top_sci       text
);
create index photo_id_log_user on public.photo_id_log (user_id);
alter table public.photo_id_log enable row level security; -- and no policies
revoke all on public.photo_id_log from anon, authenticated;

-- delete_my_account() removes the auth.users row, and both tables above cascade from it,
-- so that person's counts and log rows go with their account.

-- Take one use, in a single step so two photos at once can't both be the fifth.
-- Returns the new count, or -1 when the cap is already reached.
create function public.claim_photo_id(p_subject text, p_kind text, p_cap int, p_user uuid default null)
returns int language plpgsql security definer set search_path = '' as $$
declare c int;
begin
  if p_cap < 1 then return -1; end if;
  insert into public.photo_id_usage as u (subject, kind, count, user_id)
  values (p_subject, p_kind, 1, p_user)
  on conflict (subject, day) do update set count = u.count + 1 where u.count < p_cap
  returning u.count into c;
  return coalesce(c, -1);
end $$;

-- Give one back when the photo never got an answer.
create function public.release_photo_id(p_subject text)
returns void language sql security definer set search_path = '' as $$
  update public.photo_id_usage set count = greatest(count - 1, 0)
  where subject = p_subject and day = (now() at time zone 'utc')::date;
$$;

-- Only the edge function (service role) may call these.
revoke all on function public.claim_photo_id(text, text, int, uuid) from public, anon, authenticated;
revoke all on function public.release_photo_id(text) from public, anon, authenticated;
grant execute on function public.claim_photo_id(text, text, int, uuid) to service_role;
grant execute on function public.release_photo_id(text) to service_role;
