# Birden — Build Blueprint

**North star:** Ship Birden to the Apple App Store as a calm, beginner-friendly
"notice birds, go outside" companion — a *category of one*, not a weaker Merlin.

**Strategy in one line:** Lean into the wellbeing wedge, stop competing with Merlin
on identification accuracy, keep the joyful/exploratory mechanics (regions, gentle
nudges), and remove the pressuring ones (streak-guilt, leaderboards, grind).

**How to use this doc:** Work top to bottom. Each chunk is ~one focused session,
self-contained, with a clear "Done when." Check items off as we go. Phases 0–3 make
the app *worth* shipping; Phase 4 ships it; Phase 5 is post-launch.

**Where we are (28 Dec 2026):** newest version on a branch (its number is in CONTEXT.md, section 0), v93 live. Phases 0 to 3 and offline packs are done, and
we're in Phase 4. The ordered to-do list is in `CONTEXT.md` section 0; this file keeps the history and detail.

Legend: `[ ]` todo · `[~]` in progress · `[x]` done

---

## Keep / Change / Cut — the guardrail for every decision

**KEEP (the good parts):**
- Regions & per-region species counts ("how many birds you've spotted in X") — framed
  as *exploration & discovery*, not completion pressure.
- Small, warm encouragements to go outside (the quotes, "today's invitation", nudges).
- "Bird of the Day" / daily content (reason to open the app).
- Beginner-first tone ("even a pigeon counts").
- Photo ID (Claude since v94; it was iNaturalist).
- The life list, map, and eBird "spotted nearby" radar.

**CHANGE (resolve the ethos contradiction):**
- Make XP/levels secondary and reframe stats around *presence & exploration*, not accumulation.
- Turn region counts into a discovery feature, not a % completion grind.

**CUT (anti-wellbeing or broken):**
- Streak-*reminder notifications* (the "don't break your streak!" guilt loop).
- Leaderboards / friends / social comparison (future schema) — drop from roadmap.
- Grind-tier achievements ("95% of a region", 10-country lister).
- The dead, undeployed Claude photo-fallback code path.
- Sound ID as currently built (sleeping free HuggingFace Space) — fix properly or cut.

---

## Phase 0 — Stabilize what's live  *(mostly done)*

Goal: a trustworthy baseline before building on it.

- [x] Fix TDZ crash blocking the whole app (`_lastScrollPos` init order)
- [x] New Supabase project + schema + RLS, wired in & deployed
- [x] Map tiles fixed (CARTO → OpenStreetMap)
- [x] Photo-fetch concurrency gate (blank thumbnails on big imports)
- [x] Sync hardening (counters can't lie; errors surface as toasts)
- [x] Two-way sync on sign-in (pull then push)
- [x] Gentler GPS-denied UX
- [x] **Photo performance overhaul** (user priority): persistent localStorage URL
      cache (used online, not just offline), single-request thumbnail resolver,
      and lazy-load via IntersectionObserver — fixes slow loads + ~40% blank cards
- [ ] **Verify end-to-end:** sign up on 2 devices, import CSV, confirm counts converge
- [x] **"Confirm email" is off** in Supabase (checked 18 Dec 2026). Keep it off.
- [x] Automated checks: 35 Playwright files in `tests/`

**Done when:** two devices show the same life list after a sign-in round-trip, with no console errors.

---

## Phase 1 — Fix or cut the broken ID features

Goal: no half-wired or embarrassing-in-review features.

### 1a. Remove the dead Claude photo-fallback  *(small)*  ✅ DONE
- [x] Deleted unreachable `else if` branch + the undeployed `identify-bird` call + unused `b64`.

### 1b. Decide the Sound ID question  ✅ DONE — **cut for v1**
- [x] Decision: **cut for v1** (sleeping free HF Space made it slow/unreliable + bad in review).
- [x] Removed the mic-button entry point (so no mic permission is requested) and the two
      now-unachievable Sound ID achievements. `_ftb*`/`openFTB` code left dormant for an easy,
      properly-hosted revival in **Phase 5** (persistent BirdNET 2.4 / Perch 2.0).
- A Merlin Sound ID link already exists in-app as the recommended alternative.

### 1c. (Optional) Deploy a real photo fallback  *(medium)*
- [x] v94: photo ID is back, through our own server to Claude. iNaturalist closed its endpoint, so this
      replaces it rather than backing it up. Crop, three suggestions, confirm before saving, 5 a day.
- [x] v95: Rare first follows the labels on the cards, smaller photo tiles, binoculars go straight to
      Identify, Your places in Reflections, folding Settings and Offline regions, Share an idea, eBird credit.
- [x] v96: a switch to turn photo ID off, toasts no longer jump, logging a bird uses the one vibration the phone can feel.
- [x] v97: every day worked out from a sighting uses the phone's local date, including older timed rows from the account.
- [x] v98: Early Bird, Night Owl, Dawn Chorus, Lunch Break and Golden Hour use the hour a bird was really logged.
- [x] v99: account sightings readable only by their owner; community numbers and feed through two functions. Migration applied and checked 18 Dec 2026.
- [x] v100: Share moment rebuilt. One finished picture, openly licensed photo with credit, place off by default.
- [x] v101: "Forgot password?" note, Change password in Settings, Apple encryption answer and privacy manifest. Better Share moment photos.
- [x] v102: community numbers and feed hidden until 10 people have joined. (Feed removed in v107.)
- [x] v103: eBird key moved to a server function, live 19 Dec 2026 with a new key. Left: retire the old key once v103 is everywhere (`docs/EBIRD_PROXY.md`).
- [x] v104: reminder quotes are never cut short (whole quotes only, about two lines).
- [x] v105: bird pages can't be changed by others, network text is always escaped, old Friends code removed.
- [x] Apply `20261221_lock_down.sql` (bird text, friendships, usernames, faster checks). Applied and checked 21 Dec 2026.
- [x] v106 part one: private community feed (region or country only), no coordinates in place names, regions sent to
      the account, Discover fallback stays local, Wikipedia credit and 6-second fallback, eBird daily total, privacy
      manifest filled, Larger Text, website zoom, 44 pt tap areas, room below the binoculars button.
- [x] v106 part two: onboarding words, UK counties, capped photo cache, endemics sheet, separate photo and close
      buttons, "is it around, and where to look", undo after logging, remembered place, photo date and place,
      place search, call play/stop with credit, whole-bird photos.
- [x] Applied `20261222_feed_and_regions.sql`, ran `docs/sql/remove_duplicate_sightings.sql` (192 → 175, unique index
      added) and redeployed `ebird`. All checked 21 Dec 2026.
- [ ] Later: a 12-month strip on the bird card (which months it's reported near you), from eBird's
      historic or bar-chart data, cached per area. Park until the "where to look" line has been tried on the iPhone.
- [x] v107: "Map sighting" removed; "Where to look" is one soft card (wrapping names, "4 km away · 2 days ago",
      chevrons, 44 pt rows, inner lines, credit inside). Removing a sighting in the card sticks after the app is
      closed (saved at once, account changes after Undo). Call button by the name, recordings from Wikimedia
      Commons (open licences only, credited). Gallery controls show at once, with one gentle peek. Community
      Sightings feed removed (numbers stay). Location arrow, one photo for photo ID, one-tap buttons in the place
      and offline lists, Where beside search on My Birds.
      Simulator follow-up: Download/Resume and "Use where I am now" now respond at once ("Getting the species
      list…", "Finding you…"), repeat taps are ignored, gallery dots clear the photo credit. Cancel beside Pause on
      new downloads (removes what was saved; asks first on a resumed one; not shown while updating).
- [x] v108: only openly licensed photos, each credited on its own slide; Macaulay photos removed (`ALLOW_NC`
      must be false before any paid plan). Profiles owner-only with `username_available()`. Privacy page gains
      who's responsible, lawful basis, retention, rights, where data is stored, children, and a Malay copy.
      90-day retention job. Guests' list kept in a file on iPhone. New accounts use `@birden.invalid`. OSM tiles
      without subdomains, "Near you", App Store keywords and age rating.
- [x] Both v108 migrations applied and checked 21 Dec 2026.
- [x] v108: kingfisher account picture, a slightly different colour for every account. Privacy page names
      Migara Tennakoon.
- [ ] Owner: get the Malay page checked; confirm the kingfisher SVG's licence on SVG Repo.
- [x] v109: Wikipedia's lead photo first (thumbnails and slide 1), then adult iNaturalist photos from
      research-grade observations; iNaturalist's other names found (Wren → Nannus troglodytes).
- [x] v110: search finds the area's 30-day and checklist birds (Malkoha in Penang); a failed area list is
      tried again; Chestnut-breasted Malkoha and Greater Coucal show for Medium + blue + brown.
- [x] v111: Describe colours for nearly every species, weights never matched across families, long light birds
      count as the size they look, "also reported" colours, pink. Sightings test 83% Best matches (v110: 64%).
- [x] v112: paintings, plates and specimens from Wikipedia are skipped as bird photos; iNaturalist instead.
- [x] v113: area-list birds' cards say "Area list" or "This month", not "Common · Seen often here".
- [x] v114: retrying keeps area lists that had loaded; moving place drops the old place's birds at once.
- [x] v115: Places to explore, a map of public birding spots with Most likely, Seen lately and Rarest, and directions in Google Maps.
- [x] v116: Describe finds sunbirds and other small birds; a colour in a bird's own name always counts.
- [x] v117: a calmer map in our own colours (OpenFreeMap), and quiet places filled with the area's birds.
- [x] v118: fairer Most likely and Rarest at quiet places, and more patience with busy regions.
- [x] v119: picking a place no longer opens whatever was behind the search box.
- [x] v120: places open on Seen lately, and Most likely and Rarest load about twice as fast.
- [x] v121: the place search finds places while you type.
- [x] v122: Describe has "In a tree", behaviour works for nearly every bird, and a place no longer hides the right bird.
- [x] v123: Places to explore is ready before it's opened, places can be saved with a heart, and Describe has true colours and six simple answers.
- [x] v124: Favourite birds and places in Reflections, side by side with regulars and places, and synced to the account. "Where you've seen it" maps every sighting of a bird.
- [x] v125: A bird's times spotted, places and history sit together on its card, with a Map button. Places that share a name in different countries stay separate.
- [x] v126: Smoother on the iPhone: photos load ahead of the scroll, Most likely opens sooner at quiet places, the Live dot rests, and reminders are left alone when nothing changed.
- [x] v127: Reminders are set once at launch, not twice.
- [x] v128: The last of the levels is gone. Regions and places are counted from every sighting, milestones show one number, and dates and distances read calmly.
- [x] v129: Evening colours, with Off, Automatic and On in Settings. The maps, launch screen, clock and keyboard follow.
- [x] v130: Softer evening colours: deeper green buttons with white words, warmer background and cards, quieter photo buttons.
- [x] v131: Search finds birds however the name is typed (hyphens, accents, grey or gray); drawings stay out of bird photos.
- [x] v132: Report a bird photo from its card (⋯). Reports are gone through with each update.
- [x] v133: Drawn Reflections with monthly cards, flag stamps, and a small profile bird coloured like your top regular.
- [x] v134: Past months in Reflections, and quiet drawings for the first bird, missing photos, empty lists and the welcome. No more confetti.
- [x] v135: Tap a month's card to see its days, new birds, places or bird. With no signal, a remembered photo that can't load shows a feather instead of a blank box.
- [x] v136: Everything drawn by hand in pencil and paint: little scenes in the quiet places, painted flags, a redrawn profile bird, and a bird that looks over the saved card. Reflections opens with "Your December", and the month stays until the next one.
- [ ] Later: a yearly look back at the end of December, in the same drawn style.
- [ ] Before a paid plan: `ALLOW_NC = false`; replace ipwho.is, ipapi.co and Open-Meteo with paid tiers or drop
      them; consider a tile provider instead of OSM's free tiles; plan photo ID's daily total for launch weekend.
- [x] Dropped the unused `community_feed()` database function (`20261223_drop_community_feed.sql`). Applied and checked 21 Dec 2026.
- [ ] Calls for birds with no Commons recording (e.g. Sri Lanka Junglefowl) need another open source; xeno-canto's
      v3 API needs a key, which would have to live on our server like the eBird one.
- [ ] Charging is deliberately not built. Every photo's tokens are logged (`photo_id_log`), so we can
      see what it really costs and decide later.
- **Done when:** the right bird is in the three suggestions for at least 95% of the owner's test photos.

### 1d. Describe filters rank, not exclude  *(medium)*  ✅ DONE
- [x] The "How big was it?" chips were hard ANDs — one slightly-off answer gave "0 matches"
      (Tiny + black + flying hid the Siskin). Replaced boolean `getFiltered()` with a `scoreBird()`
      ranking (size exact +3 / one-step +1 / unknown neutral; +2 per colour, −1 only if known
      colours all miss; behaviour/habitat +1, never excluding; big boost for birds reported nearby,
      scaled by count; commons edge rarities). Always shows a ranked "Closest matches" top-10 with a
      calm one-line "why", rest under "Show more". No percentages/confidence shown.
- [x] "Flying overhead" → "Only saw it flying", weighted low. eBird birds no longer default to
      size "medium" (left undefined = neutral); added an offline `TRAIT_HINTS` table (common UK/EU +
      Sri Lanka garden birds, incl. "flying" as a typical view) + a family-size fallback by name.
- [x] Also fixed a latent TDZ bug from 3b (restore-location called `fetchEB()` before `let _ebRaw`
      was initialised — now deferred).
- **Done when:** every chip combination returns a sensible ranked list, never "0 matches".
      Covered by `tests/discover.spec.mjs` (mocked December Manchester list; Siskin/Great Tit rank top).

---

## Phase 2 — Align mechanics with the ethos  ✅ DONE

Goal: the app's *behaviour* matches its *words* ("No counts. No timers. Worry less.").

### 2a. Neutralise the pressure loops  *(medium)*  ✅ DONE
- [x] Removed streak-*reminder notifications* (`scheduleStreakReminder`) — kept gentle
      nature-timed dawn/dusk nudges (`scheduleBirdingTimeNotifs`) only.
- [x] Parked the friends & leaderboard UI — `openFriendModal` has no entry point,
      `loadFriendFeed`/`startFriendPresence` disabled, and the last live social hook
      (`checkLoggedTogether`) is commented out. Code deleted in v105, and the
      `friendships` table goes with `20261221_lock_down.sql`.
- [x] Pruned grind achievements: removed region-% completion ids 111/112/113; kept
      exploration-count milestones (just "got out to new places").
- **Done when:** nothing in the app creates FOMO, guilt, or comparison-to-others.

### 2b. Reframe stats around presence & exploration  *(medium)*  ✅ DONE
- [x] Profile hero now leads with **Days outside / Species / Places** (dropped Rank/level).
      Global header readout shows *days outside* instead of raw XP.
- [x] Kept & celebrate regions — "Places" tile + existing Regions modal/per-region counts.
- [x] Kept the gentle "go outside" encouragements (quotes, today's invitation).
- Note (the level-up modal and progress line were removed in v128; only each bird's stored `xp` is left): XP/level machinery still exists under the hood (level-up modal, achievement XP
      maths); it's just de-emphasised in the UI. Full removal is optional future work.
- **Done when:** opening the app rewards *having gone outside*, not *having accumulated points*.

### 2c. A light "nudge to go out" system  *(small–medium)*  ✅ DONE
- [x] Curated attributed quotes drive "Today's Thought" + are appended to dawn/dusk nudges.
- [x] Consolidated: one gentle outdoor nudge (walking-nudge) + Today's Thought + nature-timed
      dawn/dusk prompts. The rare-bird alert no longer dangles +XP/FOMO ("A lovely one to go
      and see"). Nothing scolds.
- [x] v91: the dawn/dusk prompts became one daily reminder at a time the person picks (weekdays by
      default, never 21:00–07:00), asked after a first break or bird. The walking-nudge box gave way
      to the "Step outside" card at the top of Discover.
- [x] v93: removing a bird sticks, on the phone and in the account, including when signed out,
      offline, or leaving the app straight away. "Step outside" (v91) was taken out to keep Birden
      simple; the daily reminder and in-season Bird of the Day stay.
- **Done when:** there is exactly one encouraging nudge, and it never scolds.

### 2d. Make Reflections genuinely reflective  *(medium)*  ✅ DONE
- [x] Reflections rebuilt: optional "On this day" → "Your regulars" → **earned milestones only**
      → a calm date-grouped **timeline of sightings**, each with an optional one-line note
      (`editReflectNote`, stored on the life-list entry). Locked-achievement wall removed.
- **Done when:** Reflections reads as a calm journal, not a trophy cabinet.

### 2e. Missions become invitations  *(small–medium; includes a bug fix)*  ✅ DONE
- [x] Dropped XP labels and the "N/3" counter; missions phrased as gentle invitations.
- [x] **Bug fixed:** mission checks now read *today's* sightings, not the whole life list,
      so they no longer stay permanently ticked. (Note: mission markup isn't currently mounted
      in the Discover DOM, so this is a correctness fix ready for when it's surfaced.)
- **Done when:** missions feel like a nudge for today, and reset correctly each day.

### 2f. "Your regulars"  *(medium; includes a sync gap)*  ✅ DONE
- [x] "Your regulars" section in Reflections — birds noticed on 3+ distinct days, shown as
      "Seen N times since <month>", counted by distinct days for cross-device consistency.
- [x] **Sync gap fixed:** `addSighting()` (repeat sighting) now calls `syncSightingsToCloud()`
      when signed in — previously it only updated local count/history and never reached the
      account, so repeats never synced. Pull reconstructs count from per-day cloud rows.
- **Done when:** regulars show correctly and match across devices.

### 2g. "On this day"  *(small)*  ✅ DONE
- [x] `_onThisDay()` surfaces the earliest past-year sighting sharing today's month+day
      ("A year ago you noticed the Kingfisher"), shown at the top of Reflections. Offline (LL).
- **Done when:** a gentle memory surfaces from past sightings, offline-capable.

### 2h. Calmer celebrations  *(small)*  ✅ DONE
- [x] Confetti only for a *first-ever* bird, gated by `prefers-reduced-motion` (`_reducedMotion()`).
      Routine logs get a quiet card; level-ups get a calm modal with no confetti.
- **Done when:** celebrations are rare, meaningful, and accessibility-safe.

### 2i. Condensed milestones  *(medium)*  ✅ DONE
- [x] For an active user, Reflections' "Milestones" was a wall of 60–80 near-duplicate chips.
      Pruned `ACH` (XP/level, streaks, duplicate species rungs 80–89, social, merged
      region/country/resight dups) and grouped the rest into ladder **families** via a `fam`
      field (+ `n` rung). Reflections now shows ONE chip per family (highest earned rung,
      "200 species · Master Birder"), ~6–9 chips, ordered species→days→places→regions→
      countries→rest, plus a collapsible **"Little discoveries · N"** row for one-off badges
      (open/closed remembered in localStorage). Tapping a chip toasts its description; no
      locked badges, no "X of N"; subtitle is "A few things you've noticed".
- [x] Removed the "Your timeline" section (it duplicated My Birds). **Notes moved to My Birds**:
      editable from the bird's detail sheet (`editBirdNote`) and shown as a one-line snippet on
      the list row. Existing notes preserved.
- [x] Notes sync when signed in, through the owner-only `sighting_private` table (v89).
- **Done when:** Reflections stays calm and compact at 200+ species; notes live with the bird.

---

## Phase 3 — Technical health (make it app-ready)

Goal: survivable code and resilient runtime before wrapping it as a native app.

### 3a. Resilience against third-party breakage  *(medium)*  ✅ DONE
- [x] Added an `API` config block (one place to see/swap every data endpoint) and a
      `fetchJSON()` helper: 8s default timeout, returns null/[] instead of throwing, and a
      calm one-time-per-service "taking a break" notice (`_serviceDownOnce`) — no error spam.
- [x] Routed every external data call through it: eBird (radar + region/spplist), iNat (taxa,
      vision, photos), Macaulay, Wikipedia (action + REST), Nominatim (search + reverse),
      Open-Meteo, sunrise, Xeno-canto, and the three IP-geolocation providers. Per-bird
      Wikipedia/iNat 404s stay silent (no false "service down").
- **Done when:** any single external service failing never white-screens or spams errors.

### 3b. Offline-first basics  *(medium — also required for App Store 4.2)*  ✅ DONE
- [x] Added a service worker (`sw.js`, cache `birden-shell-v77`): network-first for the HTML
      page (fresh when online, cached shell offline), stale-while-revalidate for Leaflet/fonts/
      Supabase/scripts, cache-first for images (bird photos + map tiles). Registered only over
      http/https so dev-from-disk (`file://`) is unaffected.
- [x] Last location now persists (`birden_loc` in localStorage via `saveLoc`/`setLocUI`) and is
      restored on boot (`restoreLoc`) before IP/GPS — offline launch shows your last place, and
      geo lookups are skipped entirely when `navigator.onLine` is false.
- [x] Life list + places already live in localStorage; recently-seen photos already cache to
      IndexedDB (`fieldCache`). Added a boot-time background cache of your own life-list photos
      (`proactivelyCacheBirds(LL)`) so My Birds shows images offline, not just radar birds.
- **Done when:** airplane-mode launch still shows your birds. ✅ Verified by
      `tests/offline.spec.mjs` (Playwright `setOffline` reload: shell + 3 birds + "Bristol" label,
      no JS errors).

### 3c. Split the monolith *(SKIPPED — conflicts with single-file-per-phase convention)*
- Decided against: the project ships one self-contained `birden_vNN.html` per phase (and a
      byte-identical `index.html`). Extracting CSS/JS into modules would break that and the
      Capacitor "bundle one web asset" plan. Resilience (3a) + offline (3b) already covered the
      technical-health goals that mattered for launch. (`sw.js` is the one unavoidable separate
      file — a service worker cannot be inline per the browser spec.)

### 3d. Minimal smoke test  *(small)*  ✅ DONE
- [x] `tests/smoke.spec.mjs` loads the page headless (Playwright) and asserts the key functions
      are defined, the `API` config is present, and there are no uncaught JS errors (network/CORS
      noise ignored). `tests/reflections.spec.mjs` covers the 2i Reflections behaviour.
- **Done when:** one command tells you the app at least boots cleanly.
      Run: `npm i -D playwright && npx playwright install chromium && node tests/smoke.spec.mjs`.

---

## Phase 4 — Ship to the App Store 🎯

Goal: Birden live on iOS. Prereq: Phases 1–2 done (no broken/embarrassing features),
3b (offline) done ✅ to clear Apple's 4.2 "minimum functionality" bar.

### 4a. Native shell with Capacitor  *(medium)*  🔶 IN PROGRESS (v78)
- [x] Scaffolding committed: `package.json` (Capacitor 6 + plugins), `capacitor.config.json`
      (appId `app.birden.mobile`, `webDir: www`), `scripts/build-web.mjs` (buildless copy of
      `index.html`+`sw.js` → `www/`). See `docs/CAPACITOR_SETUP.md`.
- [x] Web-side native integration in `birden_v78.html`: a dormant-on-web `BirdenNative` layer
      + a `navigator.geolocation` shim (routes all GPS call sites through native CoreLocation),
      light-tap Haptics on log, splash-hide + status-bar on launch. Verified web/PWA path is
      unchanged (`BirdenNative.on === false`, geolocation un-shimmed on web).
- [x] Builds in Xcode, runs in the Simulator and on the owner's iPhone with a free Personal Team.
- [x] Camera for photo ID and the daily reminder go through native plugins.
- [x] "Take a photo" works on the real iPhone (18 Dec 2026, v99).
- [ ] On the real iPhone: see the daily reminder arrive.
- **Done when:** the app runs as a native build in the Simulator with native location/camera.

### 4b. Store assets & compliance  *(medium)*
- [x] App icon set + splash screen — generated from `birden_logo_cream.png` (wordmark on cream) via `@capacitor/assets` into `ios/App/App/Assets.xcassets/` (source `assets/icon.png`).
- [x] **Privacy policy** hosted at `/privacy/` (v82, photo ID added v94).
- [x] Reminder wording corrected and the contact address is now `birden.app@gmail.com` (18 Dec 2026).
- [ ] Get it checked by someone who knows UK/EU law.
- [ ] **App Privacy "nutrition label"** answers in App Store Connect.
- [x] Info.plist usage strings for location, camera and photos. No microphone.
- [ ] 6.5" + 5.5" screenshots, description, keywords, category (Health & Fitness or Lifestyle).
- **Done when:** App Store Connect listing is complete and compliant.

### 4c. Account & enrolment  *(small, external)*
- [ ] Enrol in Apple Developer Program ($99/yr) — user action.
- [ ] Signing certificates / provisioning via Xcode.
- **Done when:** you can archive a signed build.

### 4d. TestFlight → Review → Launch  *(medium)*
- [ ] Upload to TestFlight; test on a real device.
- [ ] Fix anything that reads as a "thin wrapper" (lean on offline + native plugins).
- [ ] Submit for review; respond to any rejection.
- **Done when:** Birden is live on the App Store. 🎉

---

## Phase 5 — Post-launch / future (park until live)

- [ ] Sound ID upgrade (if cut for v1): persistent BirdNET 2.4 / Perch 2.0 host.
- [ ] Android via the same Capacitor project (Google Play).
- [ ] Nature-prescription framing / partnership angle (RSPB-style "notice nature" prompts).
- [ ] Richer Reflections (optional journaling tied to sightings — on-ethos).
- [ ] Widen the hand-maintained `POOL` reliance → more eBird/iNat-driven species data.

---

## Phase 4 polish — fixes (v78, branch `phase4-fixes`)
Done in one pass (web + native share the same file):
- **Sign-in copy** — login tagline is now a plain sentence ("Sign in to keep your sightings safe on any device."), no quote/joke.
- **Regions modal** — dropped the "N of 980 species" totals and the progress bars; each row just shows "N species", countries sorted by species count. (eBird region-total fetches removed from the modal.)
- **XP fully off the surface** — removed "+N xp" pills from radar/discover/life-list cards, "Double XP · +N xp" from the log confirmation (now "Today's bird · added to your list"), "+N XP" from the share card, and the header rank pill ("Master Birder") is now presence-based (username when signed in, else "N days out"). XP/level machinery still runs internally.
- **Security / stored-XSS** — added `escapeHTML()` and escaped every user/remote string put into innerHTML: community feed username + location, eBird common/location names (radar + rare strip), and CSV-imported bird names/cities. (Notes were already escaped via `_escNote`.)
- Test: `tests/fixes.spec.mjs`.

## Phase 4 polish — UK county regions (v78, branch `phase4-uk-regions`, stacked on `phase4-fixes`)
GB "Regions Birded" is now county-level instead of England/Scotland/Wales/NI:
- A shared `_regionFromAddr(address)` derives a `{code,label}` identity. GB buckets by
  **county** with the readable name baked into the key (`GB-<County>`), so the regions
  modal shows counties and country milestones still read the first segment (`GB`).
- Wired into all three region-assignment paths: live GPS (`detectRegionFromCoords`),
  manual location search (`pickLoc`), and **CSV import** (new `County` column → `GB-<County>`).
- Entries/history carry `subdivisionLabel`; the modal prefers it for display.
- **One-time migration** (`_migrateGbRegions`, runs once at boot when online): re-resolves
  legacy `GB-ENG/SCT/WLS/NIR` entries to county via Nominatim reverse, throttled ~1 req/sec,
  coord-cached. Coord-less entries bucket to "Somewhere in &lt;nation&gt;". If a coord-bearing
  entry can't be resolved online it's left for a later launch (flag not set).
- Test: `tests/uk-regions.spec.mjs`.

## Phase 4 polish — monthly recap (v78, branch `phase4-recap`, stacked on `phase4-uk-regions`)
A gentle month-in-review card at the top of Reflections:
- `_monthRecap(year,mi)` → `{days,newBirds,companion}`, computed offline from the life
  list (days outside = distinct calendar days across `date` + every `history[].date`;
  new birds = species whose first-ever sighting falls in that month; companion = bird
  noticed the most distinct days). `_recapText()` phrases it kindly ("a day" for 1,
  drops the clause at 0 new birds, nothing for an empty month — never scolds or ranks).
- Card uses `--green-lt`, uppercase "Your &lt;Month&gt;", shows the **previous** month
  until the next month's cards replace it (v136; before that, 7 days or until "×"). Bird names escaped.
- Profile shows a quiet "This month: N days outside".
- Test: `tests/recap.spec.mjs`.

### Suggested Supabase migration (still not applied, checked 18 Dec 2026)
Harden usernames at the DB so the feed can only ever carry safe values:
```sql
-- profiles.username: lowercase letters/digits/underscore, 3–20 chars
alter table profiles
  add constraint profiles_username_format
  check (username ~ '^[a-z0-9_]{3,20}$');
```
Apply only after confirming all existing usernames already satisfy it.

## Phase 4 polish — Identify icon, search rows, region backfill (v78, branch `phase4-polish2`)
- **Identify FAB** (`#id-fab`): binoculars glyph (white on the Birden-green FAB), no text
  label, `aria-label="Identify a bird from a photo"`. Same mark (in green) in the Identify
  sheet header.
- **Search overlay** (`soSearch`): fixed blank thumbnails (the `.so-thumb-ph` absolute
  overlay was covering loaded images — removed it and reused the Discover lazy path,
  `_thumbObserver` + `_resolveThumb`, so rows fetch a screenful at a time). Rows now show a
  plain trait line (`_birdTraitDesc`: size · up-to-2 colours · habitat; falls back to the
  first `learn` sentence) instead of the Latin name (still searchable). Dropped the
  "Common" label; only a soft "less common" for uncommon/rare; "nearby" kept.
- **Regions = 0 after cloud sync**: generalised `_migrateGbRegions()` →
  **`_backfillRegions()`** — reverse-geocodes (Nominatim, `_regionFromAddr`, throttled
  ~1 req/sec, coord-cached) any entry/history item with lat/lng but no region, for all
  countries. Runs after boot and after each cloud pull; retries offline items later.
  `syncSightingsToCloud`/`pullSightingsFromCloud` now write/read `iso_subdivision` +
  `subdivision_label`, with a graceful fallback if those columns don't exist yet.
- Tests: `tests/polish2.spec.mjs`.

### Supabase migration (applied)
Persist region fields so a fresh device keeps its regions straight from the cloud (the
local backfill is the fallback until this runs):
```sql
alter table sightings add column if not exists iso_subdivision text;
alter table sightings add column if not exists subdivision_label text;
```

## Privacy & support pages (v82)

- ✅ `privacy/index.html` and `support/index.html` are public pages at `/privacy/` and `/support/`. They're self-contained in Birden's style, with local fonts, no scripts and nothing loaded from other sites.
- The policy covers: the community feed (username, place names and dates, web only), deleting your account (Profile → Delete account), IP location (ipwho.is, ipapi.co), the services that get your location (eBird, iNaturalist, OpenFreeMap, OpenStreetMap, Open-Meteo for place names, Sunrise-Sunset), photos you identify going to iNaturalist, offline packs staying on the device, CC0/BY/BY-SA and Wikipedia credits, and no ads, ad tracking or selling data.
- Profile has a "Privacy · Support" footer. `docs/APPSTORE_LISTING.md` review notes now carry both URLs and the deletion steps.
- ✅ The contact address is set on both pages (`birden.app@gmail.com` since 18 Dec 2026).
- Test: `tests/privacy-pages.spec.mjs` (18 checks).

## Native-ready offline shell (v81)

- ✅ **No CDN.** Leaflet 1.9.4, Supabase JS 2.120.0 (UMD), html2canvas 1.4.1 and the Lora/DM Sans fonts are served from `vendor/` on the web and in the app. `build-web.mjs` copies `vendor/` to `www/`, and `sw.js` (`birden-shell-v81`) pre-caches it. The app still boots if Supabase is missing (`initSupabase` checks for it first).
- ✅ **Notifications.** A small `Notif` layer uses Capacitor Local Notifications in the iOS app (real dawn/dusk notifications scheduled for the next sunrise/sunset) and the guarded web `Notification` API in browsers. `maybeNotifyRareBird` is removed.
- ✅ **Native camera.** `triggerCamera` uses `Camera.takePhoto` and `triggerUpload` uses `Camera.chooseFromGallery` (v94; `getPhoto` failed on iOS). Both go to the same photo-ID path, `handleImg`.
- ✅ **Sound ID removed.** The FTB screens, `toggleSoundID`, `_ftb*`, the BirdNET URL and the "keep listening" button are gone, so nothing can request the microphone. The `_packAudioFor` songs hook stays.
- ✅ **Pack storage diagnostics.** `_packLogStorage` logs whether storage is persistent and how much is used after each pack download. The eviction test steps are in `docs/CAPACITOR_SETUP.md`.
- Test: `tests/native-offline.spec.mjs` (16 checks). It boots with every outside host blocked, fakes Capacitor, and checks there are no `https://` scripts or stylesheets.
- Noticed: the My Birds empty state (`.empty` / `.empty-t` / `.empty-b`) has no styles. This was already the case before v81.

## Release compliance (v80) — App Store blockers

- ✅ **Account deletion (Apple 5.1.1(v)).** Profile → "Delete account" appears when you're signed in. An in-app sheet explains what's removed (username and synced sightings) and what stays on the phone (birds and offline regions). It calls the RPC `delete_my_account()`, then signs out with a calm toast; errors also get a calm toast.
  ✅ `docs/migrations/delete_my_account.sql` was applied to Supabase on 9 Dec 2026 (`SECURITY DEFINER`; only `authenticated` can run it). Tested end to end with a throwaway account on 18 Dec 2026.
- ✅ **User-generated content (Apple 1.2).** There is no community sightings feed (removed in v107, app and website). Only the community numbers remain.
- ✅ **Plainer copy.** The sign-in note now reads "Username only. No email, no ads." The ip-api.com fallback is removed (no HTTPS on its free plan, and commercial use isn't allowed).
- ✅ `birdenConfirm()` is the one in-app confirm sheet. Offline regions "Remove" uses it too, so the app has no `window.confirm` left.
- Test: `tests/compliance.spec.mjs` (18 checks).

## Phase 5 (shipped in v79) — Offline region packs ("download a country")

Goal: download a per-country pack (UK, Sri Lanka, …) so every bird in that country is
browsable with no signal, à la Merlin bird packs. New phase → new `birden_v79.html`
version file + own branch; too big to fold into Phase 4.

**Acceptance (keep this exact test):** download the UK pack → airplane mode → reload →
search, browse, and open any UK bird with its photo + info; live-only features (photo ID,
radar, songs) show one calm line, no errors, no blank cards.

### Resolve these BEFORE writing code — they reshape the design

1. **Photo licensing is the headline requirement, not a footnote.** An offline pack bundled
   into an App Store build is **redistribution** — the exact case the gallery code already
   flags (`birden_v78.html:3859`: "A deeper per-image attribution would be needed if this
   gallery is publicly redistributed"). Today the app only grabs `default_photo.medium_url`
   / `taxon_photos[].photo.medium_url` and shows a blanket "Photos: iNaturalist · Macaulay
   Library" credit (`:3863`) — it captures **no** `license_code` or `attribution`. The pack
   builder MUST:
   - fetch each candidate photo's `photo.license_code` + `photo.attribution`,
   - keep only license-clean photos — **DECIDED: strict CC0 / CC-BY / CC-BY-SA only** (no
     NC, so the pack stays safe even if Birden ever monetises); **skip ARR / ND / NC**,
   - fall back to Wikipedia image (CC-BY-SA, also needs attribution) or the built-in POOL
     art when nothing clean exists,
   - store the credit string beside each blob and render per-photo attribution in the
     offline detail sheet.
   This gate is more work than the rest of the feature combined. Scope it first.

   **Spike result (UK `spplist`, 980 species, sampled):** using iNat's auto-picked
   `default_photo`, only ~15% are CC0/BY/BY-SA (60% are NC-only — iNat's default skews
   non-commercial). But **scanning all `taxon_photos[]` and taking the first clean one
   raises strict-clean coverage to ~67% (≈83% of non-hybrid species), with 0% left with
   no usable photo.** Design consequences: (a) the pack builder must fetch the full taxon
   record and scan `taxon_photos[]` for a CC0/BY/BY-SA photo — NOT rely on `default_photo`;
   (b) filter to full species first (sampled hybrids like "Mareca penelope x Anas crecca"
   have no iNat taxon and don't belong in a pack); (c) NC-only species are fine if the app
   stays free/non-commercial, else fall back to Wikipedia (CC-BY-SA) / POOL art. Feature is
   viable — no blank cards — provided (a) and (b) are done. Spike scripts:
   `scratchpad/license-spike*.mjs`.

2. **eBird is already integrated — lower risk, but verify key volume.** (Since v103 the key is on our server, and shared
   answers cut the number of calls.) At the time, `EBIRD_KEY` was a single hardcoded client-side key (`birden_v78.html:1725`) already used for radar / region
   counts / All Birds Near You. Pack downloads turn occasional live lookups into systematic
   "every species in a country" pulls across all users on one shared key. Confirm the key's
   account permits that volume before shipping (CARTO already broke this way — see §9
   fragility map).

### Build notes (once the above are settled)

3. **Storage: IndexedDB/Cache API first, Filesystem later.** Reject localStorage (~5 MB).
   Ship IndexedDB (text/metadata) + Blobs (IndexedDB or Cache API) — identical on web +
   native — and prove the whole flow before adding Capacitor Filesystem as a native-only
   optimisation. Don't build both backends in v1. Call `navigator.storage.persist()`.
   **iOS WKWebView can evict storage under pressure even after `persist()`** — test actual
   eviction in the simulator; if blobs vanish, the calm promise breaks, which may push
   Filesystem-on-native sooner than planned.
4. **Resumable download = a persisted job manifest, ~60% of the work.** "Downloading 212 of
   540" surviving reload/cancel/offline needs a per-pack manifest in IndexedDB tracking each
   species' state (pending/fetched/failed), idempotent re-runs, and partial-pack usability.
   Don't underestimate this line of the brief. Reuse the existing 4–6 concurrency gate +
   `_resolveThumb`/`_fetchOneThumb`.
5. **Offline fallback:** when a request fails or `navigator.onLine` is false, lists, search,
   describe filters, and detail sheets fall back to pack data. Live-only features show one
   gentle line ("This needs a connection. Your downloaded birds are still here.").
6. **Honest size estimates** before download (species count × avg photo size, or a manifest
   pass) — don't show a number you then blow past.
7. **Songs out of scope**; leave a clean hook for an optional "include songs" add-on.
8. **Tone:** calm, plain, no streaks/pressure.

### Progress (branch `phase-5`, `birden_v79.html`; index.html still v78)
- ✅ `_packResolvePhoto`: scans `taxon_photos` for strict CC, with a Wikipedia fallback that checks the Commons licence. Test: `tests/pack-photo.spec.mjs`.
- ✅ IndexedDB storage + manifest (`birden-packs`: packs / species / photos). Test: `tests/pack-storage.spec.mjs`.
- ✅ `_packFetchSpeciesList` / `_packPrepare`: eBird spplist + chunked taxonomy, species only. Test: `tests/pack-ebird.spec.mjs`.
- ✅ `_packDownload` / `_packCancel`: gated worker pool, per-item progress, resumable, cancellable. Test: `tests/pack-download.spec.mjs`.
- ✅ Offline fallback wiring: an in-memory pack index (loaded at boot and after a download or removal). The list, search, describe text, thumbnails and detail sheet use saved birds, photos and text, with per-photo credit plus "Text: Wikipedia (CC BY-SA)". Nearby sightings and photo ID show the calm line; the call button says "Calls need a connection"; `_packAudioFor` is the songs hook. Cards with no photo offline show a soft silhouette. Acceptance test (download → airplane mode → reload): `tests/pack-offline.spec.mjs` (17 checks).
- ✅ "Offline regions" UI in Profile (country list, current country first, size estimate, Download / Update / Remove, progress).
- **Real size data point:** a live download of 3 UK species gave ~76 KB per species (iNat `medium` 44–128 KB + text), so a full UK pack (~900 species) is roughly **65–70 MB**. Use this for the size estimate. If that's too heavy, consider iNat `small` (~240 px) for pack photos, which should roughly halve it.

## Reference — current stack (so future-me remembers)
- **Single file:** the newest `birden_vNN.html` (identical to `index.html`).
- **Hosting:** GitHub `miggytennakoon/Birden` → Netlify auto-deploy (`birden-app.netlify.app`).
- **Backend:** Supabase project `lkbwrphnwanvwgcjkmjd` (Mumbai) — profiles, sightings, bird_info_cache.
- **Photo ID:** Claude, through the `identify-bird` edge function (v94). **Sound ID:** removed (v81).
- **Data:** eBird (nearby/radar), iNaturalist (photos), Wikipedia (bird info), Xeno-canto (audio), Nominatim (geocode).
- **Map:** Leaflet, drawn from OpenFreeMap data by protomaps-leaflet, with OpenStreetMap tiles as the fallback (v117).

## iOS project (v83)

- Capacitor 9 + Swift Package Manager; `ios/` committed (build output ignored).
- Info.plist: location-when-in-use, camera, photo library strings. No microphone.
- Icon + splash from `assets/` via `@capacitor/assets` (cream `#F7F4EF`).
- Geolocation shim now runs in `<head>`, before boot calls `gpsLocate`, so iOS shows its own
  prompt instead of WKWebView's "localhost" one.
- Status bar: `Style.Light` (dark text on the cream background).
- Photo ID opens from the Identify card on Discover; the binoculars button scrolls there (v95).
