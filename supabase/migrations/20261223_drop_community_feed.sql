-- v107: the Community Sightings feed was removed from the app, so nothing calls community_feed() any more.
-- (The live v93 website never used it: it predates v99.) community_stats() stays: Profile still shows the numbers.
-- Safe to run more than once.

drop function if exists public.community_feed();
