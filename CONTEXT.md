# Birden — Project Context

> **Purpose of this file:** Complete context for a Claude project about Birden, so
> conversations about ideas, features, strategy, and code can start fully informed.
> Companion files: `BLUEPRINT.md` (the phased roadmap) and `birden_v76.html` (the app).
> If this file and the code ever disagree, the code wins — but tell the human.

---

## 1. What Birden is (in one breath)

Birden is a **calm, beginner-friendly bird-noticing app** — a single-page web app
(packaged toward an iOS App Store release) whose real purpose is **mental wellbeing
through getting people outside and noticing nature**, using birds as the gentle hook.

Tagline: **"Notice more. Worry less."**
Voice samples: *"You don't need a rare bird to have a good day outside." · "Even a
pigeon counts." · "The birds don't care about your email address."*

It is **not** trying to be a better Merlin or eBird. It is a *wellbeing companion*
that happens to involve birds, aimed at nervous beginners — not serious birders.

---

## 2. The ethos (the thing to protect in every decision)

Birden exists because **nature engagement measurably improves mental health**
(green-prescribing evidence: ~£500/course vs ~£1,000 for 10 CBT sessions; "20 minutes
a day" guidance; nature-prescription trials showing benefits worth several times cost).
Birden is the digital, in-pocket version of the RSPB's paper "Nature Prescription."

**Design principles that follow from the ethos:**
- **No pressure.** No streak-guilt, no leaderboards, no social comparison, no FOMO.
  (Streak-reminder notifications were deliberately removed — see BLUEPRINT Phase 2a.)
- **Reward presence, not accumulation.** Celebrate *having gone outside* and *places
  explored*, not points piling up.
- **Beginner-first.** Welcoming, unintimidating, "every bird is a start."
- **Gentle encouragement is good; nagging is not.** Dawn-chorus / evening-window
  nudges = yes. "Don't break your streak!" = no.
- **Privacy as a feature.** Username-only accounts, no email, no personal data.
  *"We don't want your data. We want you to go outside."*

**The tension to keep resolving:** the app still has XP, levels, and achievements
inherited from a gamier earlier vision. These are being softened/reframed so they
don't contradict the ethos. Keep: **regions & per-region species counts** (framed as
*exploration/discovery*, a map of where you've noticed birds — the human likes these).
Cut/soften: streaks-as-pressure, grind achievements, any leaderboard/friends social layer.

---

## 3. Who it's for

- **Primary:** anxious / stressed / burnt-out adults who would benefit from more time
  outdoors but find "birding" intimidating or nerdy.
- **Secondary:** curious beginners, families, people wanting a low-stakes daily reason
  to step outside.
- **Explicitly NOT the core audience:** hardcore listers / twitchers (they have eBird
  and Merlin; Birden shouldn't chase them).

---

## 4. Strategic positioning (vs Merlin & eBird)

- **Merlin (Cornell):** best-in-class ID — on-device neural models, offline species
  packs, instant Sound ID, 10,000+ species. Recently added "Observation Deck" (daily
  feed) and "Habitat Galleries" — i.e. moving toward discovery/engagement.
- **eBird (Cornell):** the global standard for listing & citizen-science data.
- **Birden's wedge:** neither of those is a *wellbeing product*; both are tools *for
  birders*. Birden is a *companion for humans* who happen to be near birds.

**Strategic stance:** Do **not** compete on identification accuracy (unwinnable arms
race). Compete on *calm, beginner-friendliness, and the "go outside and feel better"
experience*. Treat Merlin/eBird as infrastructure to point power-users toward, not
rivals to beat. Birden should be a **category of one**.

---

## 5. Feature set (by tab)

Bottom nav: **Discover · My Birds · Reflections · Profile**, plus a central
**Identify** button (FAB).

### Discover
- **Bird of the Day** — stable daily rotation from local species, framed as a gentle
  invitation ("Look out for it" / "a gentle one to look for today"); no XP numbers shown
  (the 2× award still happens quietly behind the scenes).
- **Spotted Nearby ("radar")** — live eBird sightings near you (Today / This week /
  Rare), with distance, freshness, and rare-bird alerts.
- **Today's Thought** — a curated, attributed mindful quote (daily rotation).
- Missions (where surfaced) are phrased as gentle **invitations**, not scored tasks:
  no XP labels, no "N/3" counter, and they evaluate against *today's* sightings.
- **"How big was it?" / describe chips** — size/colour/behaviour/habitat chips that
  *rank* birds like a field-guide "most likely" list (a manual, no-AI ID aid). They no
  longer filter (the old hard-AND gave "0 matches" on one off answer); `scoreBird()`
  scores size (exact/one-step/neutral), colours (+2 each, small penalty only if known
  colours all miss), behaviour/habitat (+1, never excludes), and nearness (big boost for
  birds reported nearby, scaled by count). Shows a "Closest matches" top-10 with a calm
  one-line "why" + "Show more"; no %/confidence. eBird birds get size/colour from an
  offline `TRAIT_HINTS` table + family-size fallback (never defaulted to "medium").
- **All Birds Near You** — browsable local species list (eBird + built-in POOL).

### My Birds (the life list)
- Life list with **Overall / This Year** toggle, species count, **map** of sightings
  (Leaflet + OpenStreetMap tiles), **List/Grid** views, sort options.
- **Regions** — species-per-region counts ("how many birds around Nuwara Eliya"),
  endemic count. (Kept and valued — framed as exploration.) The modal shows just
  "N species" per region (no totals/bars as of Phase 4). **GB is county-level**: a shared
  `_regionFromAddr()` buckets UK sightings by county (`GB-<County>` keys with readable
  labels) instead of England/Scotland/Wales/NI, across live GPS, manual search, and CSV
  import. A one-time boot migration (`_migrateGbRegions`) re-resolves old nation-level GB
  entries to county via throttled Nominatim reverse.
- **Import / Export** — eBird CSV import (`MyEBirdData.csv` format, incl. the `County`
  column for GB) and export. Regions missing from any entry/history that has coords (e.g.
  birds pulled from the cloud before the `sightings` table had region columns) are filled in
  the background by `_backfillRegions()` via Nominatim; cloud sync reads/writes
  `iso_subdivision` + `subdivision_label` when those columns exist (graceful fallback if not).
- **Search** (header 🔍): rows show a photo (lazy-loaded via the Discover `_thumbObserver`
  path) and a plain trait line (`_birdTraitDesc`), not the Latin name.
- Per-bird detail sheet: photo gallery, Wikipedia-sourced info (About / Habitat /
  Range / Behaviour / Conservation), sighting history, log/edit.

### Reflections  *(rebuilt in Phase 2d/2f/2g; condensed in 2i)*
- A calm journal, not a trophy cabinet. Top to bottom:
  - **Monthly recap** *(Phase 4)* — a gentle month-in-review ("In November you spent 9 days
    outside and met 3 new birds."), offline from the life list. Shows the previous month
    only during the first 7 days of a new month, then hides; "×" dismisses it
    (`birden_recap_dismissed`). `_monthRecap()` / `_recapText()`. Profile also shows a quiet
    "This month: N days outside".
  - **On this day** — a gentle past-year memory ("A year ago you noticed the Kingfisher"), offline.
  - **Your regulars** — birds noticed on 3+ distinct days ("Seen N times since <month>").
  - **Milestones** — one chip per *ladder family* (species, days, places, regions, countries,
    oneDay, returning, endemics, rarity), showing only the highest earned rung
    ("200 species · Master Birder"); ~6–9 chips. Below, a collapsible **"Little discoveries · N"**
    row holds the one-off badges (time of day, colours, behaviour, habitats, bird families, SL
    specials, BOTD, photo ID, eBird). Tapping a chip toasts its description. No locked badges,
    no progress bars, no "X of N"; subtitle reads "A few things you've noticed".
- `ACH` was pruned (BLUEPRINT 2i): removed XP/level, streaks, duplicate species rungs,
  social, and merged region/country/resight duplicates. Each entry now carries a `fam`
  (and `n` for ladders); `_FAM_ORDER`/`_FAM_UNIT` drive the chip layout.
- **Per-bird notes** live in **My Birds** now (not Reflections): editable from the detail
  sheet (`#dp-note`, "Add a note"/"Edit note" → `editBirdNote`) and shown as a one-line
  italic snippet on the list row. `b.note` (≤140 chars) is **device-local** — not yet synced
  to Supabase (no DB column); it survives cloud pull because merges mutate entries in place.

### Profile  *(reframed in Phase 2b)*
- Username, join date, avatar (generated bird SVG).
- Stats lead with **Days outside / Species / Places** (not XP/rank). As of Phase 4 (v78,
  `phase4-fixes`) **user-facing XP is fully gone**: no "+N xp" pills on radar/discover/
  life-list cards, no "Double XP" in the log confirmation ("Today's bird · added to your
  list"), no "+N XP" on the share card. The header pill is **presence-based** — the
  username when signed in, else "N days out". XP/level machinery still runs under the hood.
- **Community** — stats (Birders / Sightings / Species / This Week) and a community
  sightings feed (grouped by user + location + day). All user/remote strings shown here
  (and in the radar/rare strip, and CSV-imported names/cities) are escaped via
  `escapeHTML()` before innerHTML — stored-XSS guard added in Phase 4.
- Sign in / Join / Sign out. **Delete account** (v80) sits at the bottom of Profile when you're signed in. It goes through an in-app sheet and calls the Supabase RPC `delete_my_account()`. The birds on the phone stay.
- The community sightings feed is **web only**. The iOS app shows just the community stats (Apple 1.2).
- **Offline regions** *(Phase 5, v79)* — save a country's birds to the device (like
  Merlin packs). The list shows your area first, then saved packs, then popular countries,
  then "Show all". Each row shows an estimated size and Download, then Update/Remove;
  downloads can be paused and resumed.

### Identify (central FAB)
- **Photo ID** — camera or upload → iNaturalist Computer Vision (location-biased).
- **Sound ID — CUT for v1** (BLUEPRINT 1b). The mic entry point is removed (no mic
  permission requested); `_ftb*`/`openFTB` code is dormant for a properly-hosted revival
  in Phase 5. In-app we point users to Merlin Sound ID instead.

---

## 6. Identification systems (state & plan)

- **Photo ID — iNaturalist Computer Vision** (`/v1/computervision/score_image`,
  location-biased). Free, no key, good for common species. **Needs connectivity.**
  (A Claude/Netlify low-confidence fallback was scaffolded but never deployed and has
  been removed as dead code.)
- **Sound ID — CUT for v1** (was BirdNET via `app.py` on a HuggingFace Space that slept →
  20–60s cold starts). Entry point removed; code dormant. Revival in Phase 5 would use a
  persistent host (BirdNET 2.4.0 / evaluate Google Perch 2.0). `app.py` stays in the repo.
- **"Describe" filters** — manual size/colour/behaviour narrowing; no network, on-ethos.

**Relevant external tech (as of late 2026):** BirdNET 2.4.0 (Nov 2025) + BirdNET+ V3.0
dev preview; **Google DeepMind Perch 2.0** (Aug 2025) — open SOTA bioacoustics model on
Kaggle (1.5M+ recordings, 14,500+ species) — the model to benchmark sound ID against.

---

## 7. Tech stack & architecture

- **Frontend:** ONE self-contained file — `birden_v76.html` (~8,100 lines: CSS + HTML +
  ~250 JS functions + a 219-species built-in `POOL`). Also copied to `index.html` for
  the Netlify root. **Buildless** (no bundler, no framework). Leaflet, Supabase JS, html2canvas and the fonts are served locally from `vendor/` (v81; no CDN).
- **Backend:** Supabase (Postgres + Auth + RLS).
- **Auth:** username-only. Supabase needs an email internally, so sign-up uses a
  synthetic `username@birden.app`; UI shows only username + password. **Requires
  "Confirm email" to be OFF** in Supabase, or sign-up fails silently.
- **Biggest structural liability:** the 8k-line monolith — every change risks a
  regression. Kept deliberately single-file (one `birden_vNN.html` per phase); Phase 3c
  split was skipped in favour of that convention + the smoke/offline tests as the safety net.
- **Served files:** `index.html` (byte-identical to the current `birden_vNN.html`) + `sw.js`
  (service worker, at site root for correct scope on Netlify).

---

## 8. Data model (Supabase)

Project ref **`lkbwrphnwanvwgcjkmjd`** (Mumbai / ap-south-1). All tables have RLS.
- **profiles** — `id` (uuid, = auth user), `username` (unique), `avatar_color`,
  `join_date`, `total_sightings`, `life_list_count`.
- **sightings** — `id`, `user_id`, `bird_name`, `bird_sci`, `rarity`, `xp`, `endemic`,
  `lat`, `lng`, `location_name`, `notes`, `with_friend_id`, `logged_at`.
- **bird_info_cache** — Wikipedia-sourced bird info cached by `bird_sci`.
- **friendships** — schema exists for a future social layer, but social/leaderboard
  UI is **parked** (anti-ethos). Table can stay unused.

**Sync model:** local life list lives in `localStorage` (`birden_ll`); on sign-in the
app **pulls** cloud→local then **pushes** local→cloud (dedup by species+date), so every
device converges to the union of all sightings. Sync writes surface errors as toasts
(counters can no longer silently lie).

---

## 9. External services (fragility map)

Each can break independently (CARTO already did — it started requiring an API key).
- **eBird API** — nearby sightings / radar / region species counts.
- **iNaturalist** — photos (taxa API) AND photo ID (computer vision).
- **Wikipedia** — bird info + photo fallback.
- **Xeno-canto** — reference audio.
- **Nominatim (OSM)** — reverse geocoding / place names.
- **IP geolocation** — ipwho.is → ipapi.co (ip-api.com dropped in v80: no HTTPS on its free plan, and commercial use isn't allowed).
- **sunrise-sunset.org** — dawn/dusk nudge timing.
- **OpenStreetMap tiles** — map base layer (replaced CARTO).
- ~~HuggingFace Space (BirdNET sound ID)~~ — removed from the app in v81 (`app.py` stays in the repo for a possible future revival).
- **Supabase** — accounts, sightings, caches.
- **Offline packs** survive all of the above going dark (Phase 5).

Resilience work (graceful per-service fallbacks + a single endpoint config block) is
BLUEPRINT Phase 3a.

---

## 10. Hosting & deployment pipeline

- **Repo:** GitHub `miggytennakoon/Birden` (branch `main`).
- **Host:** Netlify, auto-deploys on every push to `main` → **birden-app.netlify.app**.
- **Workflow:** edit `birden_v76.html` → copy to `index.html` → commit → push →
  Netlify deploys (~30–60s). Always hard-refresh to bypass cache when testing.
- **App Store goal:** wrap the existing HTML with **Capacitor** (native shell + native
  plugins for geolocation/camera/push/haptics), add offline support, privacy policy,
  icons/screenshots, enrol in Apple Developer Program ($99/yr), TestFlight → review.
  Birden's use of camera/mic/location/notifications helps clear Apple's 4.2
  "minimum functionality" bar; offline support is the other key to not being seen as a
  thin web wrapper.

---

## 11. Current state (as of this context file)

Recently fixed/shipped:
- New Supabase project + schema + RLS, wired in and deployed (old project was dead/gone).
- Map tiles: CARTO → OpenStreetMap (CARTO now needs a key).
- **Photo performance overhaul:** persistent localStorage URL cache used *online*,
  single-request thumbnail resolver, lazy-load via IntersectionObserver (was: ~40%
  blank cards + slow, from re-fetching everything every load and a 70-request herd).
- Two-way sync on sign-in; sync errors surface as toasts (no more lying counters).
- Removed streak-guilt notifications; kept dawn/dusk encouragement nudges.
- Removed dead Claude photo-fallback code.
- Gentler GPS-denied UX (keeps IP location instead of alarming).
- **Curated attributed quotes** (Emerson, Oliver, Dickinson, Carson, Muir, etc.) now
  drive "Today's Thought" (daily rotation, shown with attribution) and are appended to
  the dawn/dusk nudges. Array: `CURATED_QUOTES`; helpers `_curatedQuoteOfDay` /
  `_shortNudgeQuote`.
- **Phase 1 complete:** dead ID code removed; Sound ID cut for v1.
- **Phase 3 complete (source now `birden_v77.html`):**
  - 3a — all external data calls go through an `API` config block + `fetchJSON()` (timeout,
    graceful null/[], one calm per-service notice). No white-screens / error spam.
  - 3b — offline-first: service worker `sw.js` (cache `birden-shell-v77`) caches the app shell
    (network-first for the page, SWR for Leaflet/fonts/Supabase, cache-first for images);
    registered only over http/https so `file://` dev is untouched. Last location persists
    (`birden_loc`) and restores on boot before IP/GPS; geo lookups skipped when offline. Own
    life-list photos cached to IndexedDB (`fieldCache`) on boot. Airplane-mode launch shows
    your birds + last place — verified by `tests/offline.spec.mjs`.
  - 3c — **skipped**: splitting the monolith conflicts with the single-file-per-phase
    convention (and the Capacitor "bundle one web asset" plan). `sw.js` is the only separate
    file (service workers can't be inline).
  - 3d — `tests/smoke.spec.mjs` + `tests/reflections.spec.mjs` + `tests/offline.spec.mjs`
    (Playwright). Smoke/offline fall back to installed Chrome if the chromium binary is absent.
- **Phase 2 complete (ethos alignment):**
  - 2a — grind achievements pruned (region-% ids 111/112/113); social fully parked.
  - 2b — profile reframed to Days outside / Species / Places; header shows days outside.
  - 2c — one gentle nudge system; rare-alert no longer dangles +XP.
  - 2d — Reflections rebuilt as a quiet timeline + earned milestones + optional notes.
  - 2e — missions are invitations; fixed the today-vs-lifelist check bug.
  - 2f — "Your regulars" added; **fixed repeat-sighting cloud sync** (`addSighting` now
    calls `syncSightingsToCloud`).
  - 2g — "On this day" memory in Reflections (offline).
  - 2h — confetti only for a first bird, `prefers-reduced-motion` respected; level-ups calm.
  - Helpers added: `buildReflections`, `buildRegulars`, `_onThisDay`, `editReflectNote`,
    `_reducedMotion`, `_friendlyDay`.

Open / pending:
- Turn OFF "Confirm email" in Supabase (manual dashboard step — user).
- Verify 2-device sync convergence end-to-end, incl. repeat-sighting propagation.
- **Needs real-device testing:** all Phase 2 changes were syntax-checked only (no live
  test in this environment).
- **Privacy & support pages (v82, `index.html` = `birden_v82.html`, sw `birden-shell-v82`):**
  `/privacy/` and `/support/` are static pages (the source of truth; `docs/PRIVACY.md` just
  points to them). They're linked from the Profile footer. `SUPPORT_EMAIL` is a placeholder to replace.
- **Native-ready offline shell (v81, `index.html` = `birden_v81.html`, sw cache `birden-shell-v81`):**
  all third-party files are in `vendor/` (no CDN). Notifications go through `Notif`
  (Capacitor Local Notifications in the app). The camera uses `@capacitor/camera` in the
  app. Sound ID code is gone (no microphone).
- **Release compliance (v80, `birden_v80.html` = `index.html`, sw cache `birden-shell-v80`):**
  account deletion, feed hidden in the iOS app, plainer sign-in copy, in-app confirm sheet
  (`birdenConfirm`). The SQL is in `docs/migrations/delete_my_account.sql` and must be run by hand.
- **Phase 5 — offline region packs (source `birden_v79.html`, branch `phase-5`):**
  - Data: eBird `spplist/{CC}` + taxonomy (species only); one iNat **medium** photo per
    bird, **strict CC0/CC-BY/CC-BY-SA** only, with a Wikipedia fallback whose Commons
    licence is checked. Plus the Wikipedia summary (CC BY-SA). Every photo's attribution
    is stored and shown.
  - Storage: IndexedDB `birden-packs` (`packs` / `species` / `photos` Blobs), and
    `navigator.storage.persist()` is requested. About 76 KB per bird (UK is roughly 65–70 MB).
  - Downloader `_packDownload`: resumable from the manifest, cancellable, at most 5
    requests in flight, with calm progress text ("212 of 540 birds").
  - Offline: `_packIndex` feeds the list, search, describe, thumbnails and the detail
    sheet. Live-only features (radar, photo ID, calls) show "This needs a connection.
    Your downloaded birds are still here." `_packAudioFor` is the songs hook.
  - Tests: `tests/pack-{photo,storage,ebird,download,ui,offline}.spec.mjs`.
  - Release notes: `index.html` is still v78. Shipping means copying v79 to it and
    bumping the `sw.js` cache. `APP_VER` is still "78" (bumping it re-shows onboarding).
- **Phase 4 in progress (source now `birden_v78.html`):** Capacitor iOS scaffolding
  added — `package.json`, `capacitor.config.json` (appId `app.birden.mobile`,
  `webDir: www`), `scripts/build-web.mjs`. Web-side `BirdenNative` layer wires native
  geolocation (via a `navigator.geolocation` shim), haptics, splash + status-bar —
  all dormant on web. The native build (`cap add ios` → Simulator) needs a Mac with
  full Xcode; see `docs/CAPACITOR_SETUP.md`. Prep docs in `docs/` (AUDIT, PRIVACY,
  PHASE4_PLAN, APPSTORE_LISTING). Phases 1–3 done; 3b offline clears Apple 4.2.
- Pending ethos cleanup for the v78 pass (from `docs/AUDIT.md`): remove the `+Nxp`
  card pills (E1/E2), soften the daily-challenge "+N xp earned" wording (E3).

---

## 12. Known issues / tech debt

- **8k-line single file** — maintainability risk; incremental split planned.
- **No tests / no build step** — every change is manual browser verification.
- ~~Sound ID cold starts~~ — resolved by cutting Sound ID for v1.
- **Many free-tier external deps** — any one changing terms/rate-limits can break a
  feature (CARTO was the warning shot).
- **Gamification ↔ ethos tension** — mid-reframe.
- **219-species hand-maintained `POOL`** — maintenance burden; could lean more on
  live eBird/iNat data.

---

## 13. Design language (visual identity)

- **Mood:** warm, calm, natural, editorial. Cream paper + forest green, generous
  whitespace, soft shadows, rounded cards.
- **Palette (CSS tokens):** bg `#F7F4EF` (warm cream), surface `#FFFFFF`, text `#1C1A17`,
  secondary text `#6B6355` / `#9C9286`, **green `#3D7A5C`** (primary), green-light
  `#EAF3EE`, amber `#967550` (endemic/secondary accent), blue `#5B7EA8`, red `#C04040`
  (rare/alert). Shadows are soft and low-opacity.
- **Typography:** **Lora** (serif) for display/headings & quotes — gives the reflective,
  literary feel; **DM Sans** for UI/body.
- **Rarity language:** Common / Uncommon / Rare / Special (never harsh), with gentle
  colour pips.
- **Iconography:** clean line SVGs; generated per-user bird-silhouette avatars.
- **Tone of copy:** second person, warm, unhurried, reassuring. Never competitive or
  urgent. Quotes lean mindful ("Listen before you look." / "A puddle is enough habitat.").

Any new UI must feel like it belongs in this world: calm, warm, literary, uncluttered.

---

## 14. Glossary (internal shorthand)

- **POOL** — the 219-species built-in fallback dataset (shown before eBird loads).
- **LL** — the life list (array in `localStorage` key `birden_ll`).
- **FTB** — the Sound ID / "find the bird" recording+spectrogram UI (`_ftb*` functions).
- **BOTD** — Bird of the Day.
- **radar** — the "Spotted Nearby" live eBird feed on Discover.
- **describe filters** — size/colour/behaviour chips for name-free narrowing.
- **region / isoSubdivision** — ISO 3166-2 area codes used for per-region counts.
- **`_resolveThumb` / `_fetchOneThumb`** — the fast single-request thumbnail path.
- **`_thumbObserver`** — IntersectionObserver that lazy-loads list thumbnails.
- **`syncSightingsToCloud` / `pullSightingsFromCloud`** — the two-way sync pair.

---

## 15. How to be most useful when discussing Birden

- **Protect the ethos first.** If an idea adds pressure, comparison, or dark patterns,
  flag it even if it would boost "engagement."
- **Default to calm & simple.** Fewer, warmer features beat more features.
- **Don't recommend out-ID-ing Merlin.** Steer toward the wellbeing wedge.
- **Mind the monolith.** Code suggestions should fit a buildless single-file app
  (or argue for the incremental split) and match the design language.
- **Everything ships through GitHub → Netlify**, and the destination is the App Store.
- **When unsure, check `birden_v76.html` and `BLUEPRINT.md`** — they're the source of truth.
