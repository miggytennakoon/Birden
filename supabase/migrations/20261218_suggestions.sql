-- Share an idea (v95): what people write in Profile → Share an idea.
-- The app can only add rows. You read them in the dashboard: Table Editor → suggestions.

create table public.suggestions (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  body        text not null check (char_length(btrim(body)) between 1 and 1000 and char_length(body) <= 1000),
  user_id     uuid references auth.users (id) on delete set null, -- null when signed out, or once the account is deleted
  app_version text check (char_length(app_version) <= 20),
  platform    text check (platform in ('web', 'ios'))
);
create index suggestions_user on public.suggestions (user_id);

alter table public.suggestions enable row level security;
revoke all on public.suggestions from anon, authenticated;
grant insert (body, user_id, app_version, platform) on public.suggestions to anon, authenticated;

-- Anyone can add an idea, but only under their own account or none. No select, update or delete policy.
create policy "Anyone can share an idea" on public.suggestions
  for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));
