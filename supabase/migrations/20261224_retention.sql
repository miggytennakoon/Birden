-- v108: keep things only as long as the privacy page says.
--   photo_id_log   (one row per photo ID: time, model, tokens, outcome)        → 90 days
--   photo_id_usage (daily counters for photo ID and eBird: per user, device,
--                   rough IP and the daily total; kind = user/device/ip/total)  → 90 days
--   suggestions    (the Ideas box)                                             → 2 years at most
-- Runs every day at 03:15 UTC with pg_cron.

create extension if not exists pg_cron;

create or replace function public.birden_tidy_up()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.photo_id_log   where at  < now() - interval '90 days';
  delete from public.photo_id_usage where day < (current_date - 90);
  delete from public.suggestions    where created_at < now() - interval '2 years';
$$;
revoke all on function public.birden_tidy_up() from public, anon, authenticated;

select cron.unschedule('birden-tidy-up') where exists (select 1 from cron.job where jobname = 'birden-tidy-up');
select cron.schedule('birden-tidy-up', '15 3 * * *', $$select public.birden_tidy_up()$$);
