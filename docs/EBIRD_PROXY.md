# The eBird key: moving it to the server (v103)

Birden used to carry its eBird key inside the app. From v103 the app asks our own Supabase function,
`supabase/functions/ebird`, and the function asks eBird. The key lives only in a Supabase secret.

**Where this is (19 Dec 2026):** steps 1 to 3 are done and the function is live. v103 is in Xcode and showed nearby
birds in the Simulator. Left: try it on the iPhone, then step 5 at the very end.

Never write the key into a file, a commit or a chat.

## Steps for the owner

**1. Get a new key.** Sign in at https://ebird.org/api/keygen and request one. If it shows the same key as
before, ask eBird to replace it (they already have an email from us), and carry on with the old one for now.

**2. Save it in Supabase.** Open https://supabase.com/dashboard/project/lkbwrphnwanvwgcjkmjd/functions/secrets
and add a secret: name `EBIRD_API_KEY`, value the new key. Save.

Or in Terminal (this leaves the key in Terminal's history, so the dashboard is better):

```bash
npx supabase@latest secrets set EBIRD_API_KEY=your-new-key --project-ref lkbwrphnwanvwgcjkmjd
```

**3. Deploy the function.** In Terminal, from the Birden folder. The first time, `npx supabase@latest login`
opens a browser to sign in.

```bash
npx supabase@latest functions deploy ebird --project-ref lkbwrphnwanvwgcjkmjd
```

Check it. This should print a long list of bird codes, not an error:

```bash
curl -s https://lkbwrphnwanvwgcjkmjd.supabase.co/functions/v1/ebird/product/spplist/LK | head -c 200
```

- `{"error":"setup"}`: the secret is missing or misspelt.
- `{"error":"upstream"}`: eBird said no. The function's logs give the number: 403 means the key was pasted wrongly;
  418 means eBird didn't like the `User-Agent` (it refuses Deno's default one, so the function sends its own).

**4. Copy v103 into Xcode and test.**

```bash
npm run cap:sync
```

Press Run in Xcode, in the Simulator first. Check: Discover shows nearby birds, Describe gives suggestions, and
an offline region downloads. Then do the same on the iPhone.

**5. Retire the old key, last of all.** The old key stays in this public repository's history and in old
`birden_vNN.html` files, so replacing it is the only real fix. The live website (v93) still uses it, so wait until
v103 is on the website and on every phone, then ask eBird to switch the old key off.

## How it works

- **Allowed requests only:** nearby and notable sightings, one species near you at public hotspots (v106, kept an hour), public hotspots around a point and one hotspot's recent birds or one past day (v115), one past day for a region, a region's species list,
  a country's regions, and the taxonomy. Anything else is a 404. Parameters are checked and unknown ones dropped.
- **Rough place only:** the app rounds coordinates to two decimals (about 1 km). The function does too.
- **Fewer calls to eBird:** nearby sightings are kept for 5 minutes, a past day for 1 day, species lists for 7 days,
  regions and taxonomy for 30 days. Phones keep them (`Cache-Control`), and the function shares them between
  people while it's warm.
- **Limit:** 1,500 new questions a day per IP address, stored as a hash, in the counter photo ID already uses
  (`claim_photo_id`). No new migration. Shared answers don't count. If the counter is down, birds still load.
- **Tests:** `node tests/run-handler-tests.mjs` (the function) and `tests/ebird-proxy.spec.mjs` (the app).

## Daily total (v106)

Besides 1,500 a day per address, the function stops at **20,000 new questions a day for everyone together**, so a
surge can't use the key heavily. It counts in the same table as photo ID, under its own name (`ebird-total`), so it
never touches photo ID's limit. Answers already shared from the function's memory don't count. At the limit people
get the same calm "limit" answer and the app shows its built-in birds. To change it, add a secret
`EBIRD_DAILY_TOTAL` (a number). Redeploy after changing the function:

```bash
npx supabase@latest functions deploy ebird --project-ref lkbwrphnwanvwgcjkmjd
```
