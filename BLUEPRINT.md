# Birden — Build Blueprint

**North star:** Ship Birden to the Apple App Store as a calm, beginner-friendly
"notice birds, go outside" companion — a *category of one*, not a weaker Merlin.

**Strategy in one line:** Lean into the wellbeing wedge, stop competing with Merlin
on identification accuracy, keep the joyful/exploratory mechanics (regions, gentle
nudges), and remove the pressuring ones (streak-guilt, leaderboards, grind).

**How to use this doc:** Work top to bottom. Each chunk is ~one focused session,
self-contained, with a clear "Done when." Check items off as we go. Phases 0–3 make
the app *worth* shipping; Phase 4 ships it; Phase 5 is post-launch.

Legend: `[ ]` todo · `[~]` in progress · `[x]` done

---

## Keep / Change / Cut — the guardrail for every decision

**KEEP (the good parts):**
- Regions & per-region species counts ("how many birds you've spotted in X") — framed
  as *exploration & discovery*, not completion pressure.
- Small, warm encouragements to go outside (the quotes, "today's invitation", nudges).
- "Bird of the Day" / daily content (reason to open the app).
- Beginner-first tone ("even a pigeon counts").
- Photo ID (iNaturalist CV) — it's good and free.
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
- [ ] **Turn off "Confirm email"** in Supabase (manual dashboard step — user)
- [ ] Add a tiny automated smoke check (see Phase 3) so regressions get caught

**Done when:** two devices show the same life list after a sign-in round-trip, with no console errors.

---

## Phase 1 — Fix or cut the broken ID features

Goal: no half-wired or embarrassing-in-review features.

### 1a. Remove the dead Claude photo-fallback  *(small)*
- [ ] Delete unreachable `else if (birds.length>0 && …<0.40)` branch (~line 3995) and the
      `/.netlify/functions/identify-bird` call that was never deployed.
- [ ] *Either* fully remove it, *or* (better) deploy a real low-confidence fallback later (1c).
- **Done when:** the photo-ID path has no dead code and no reference to an undeployed endpoint.

### 1b. Decide the Sound ID question  *(decision + medium)*
This is the weakest feature. Pick ONE:
- **Option A — Fix it:** host BirdNET on a persistent instance (~$7/mo) so it's instant;
  upgrade to BirdNET 2.4.0 / evaluate Google Perch 2.0. Keep the feature as a differentiator.
- **Option B — Cut it:** remove the sound pipeline; for sound, point users to Merlin.
  Ship faster, smaller review surface.
- [ ] Make the call (recommendation: **B for v1 launch, A as a fast-follow** if sound proves wanted)
- [ ] Execute chosen option
- **Done when:** sound ID is either instant & reliable, or cleanly gone (no sleeping-Space UX).

### 1c. (Optional) Deploy a real photo fallback  *(medium)*
- [ ] Stand up a server-side vision fallback (Claude or similar) for low-confidence iNat results.
- **Done when:** photos iNat scores <40% get a second opinion instead of "no bird detected."

---

## Phase 2 — Align mechanics with the ethos

Goal: the app's *behaviour* matches its *words* ("No counts. No timers. Worry less.").

### 2a. Neutralise the pressure loops  *(medium)*
- [ ] Remove streak-*reminder notifications* (`scheduleStreakReminder`) — keep streak *display*
      optional if you like it, but never nag.
- [ ] Remove/park the friends & leaderboard schema and UI hooks (`addFriend`, `searchFriends`,
      `startFriendPresence`, `friendships` table stays in DB but no social-comparison UI).
- [ ] Prune grind achievements (region-% and multi-country listers) from the `ACH` array.
- **Done when:** nothing in the app creates FOMO, guilt, or comparison-to-others.

### 2b. Reframe stats around presence & exploration  *(medium)*
- [ ] Make XP/level secondary: lead the profile with *"days outside this week"* / *"places you've
      noticed birds"* rather than "Level 7 · 340 XP".
- [ ] **Keep & celebrate regions** — reframe per-region counts as a *map of where you've been*
      and *discovery* ("You've noticed 12 birds around Nuwara Eliya"), not a completion bar.
- [ ] Keep the gentle "go outside" encouragements (quotes, today's invitation) — these are on-ethos.
- **Done when:** opening the app rewards *having gone outside*, not *having accumulated points*.

### 2c. A light "nudge to go out" system  *(small–medium)*
- [x] Curated attributed quotes drive "Today's Thought" + are appended to dawn/dusk nudges
      ("A good time to step outside. Adopt the pace of nature…").
- [ ] Consolidate toward ONE kind, well-timed nudge (good-weather + daylight window), opt-in,
      never guilt-based. Tie to the nature-prescription evidence (20 min/day).
- **Done when:** there is exactly one encouraging nudge, and it never scolds.

### 2d. Make Reflections genuinely reflective  *(medium)*
- [ ] Replace locked "X of 80" achievements with a **quiet timeline of your sightings**;
      only earned milestones show; each sighting can carry an optional one-line note.
- **Done when:** Reflections reads as a calm journal, not a trophy cabinet.

### 2e. Missions become invitations  *(small–medium; includes a bug fix)*
- [ ] Drop XP and the "0/3" counter from missions; phrase them as gentle invitations.
- [ ] **Bug:** missions currently check the *whole life list* instead of *today*, so some
      stay permanently ticked. Fix to evaluate against today's sightings.
- **Done when:** missions feel like a nudge for today, and reset correctly each day.

### 2f. "Your regulars"  *(medium; includes a sync gap)*
- [ ] Surface birds seen repeatedly ("seen 14 times since March") — celebrates familiarity,
      on-ethos.
- [ ] **Verify/fix:** repeat sightings (history rows) sync across devices (our species+date
      sync should cover this now — confirm counts/history reconstruct on pull).
- **Done when:** regulars show correctly and match across devices.

### 2g. "On this day"  *(small)*
- [ ] "A year ago you noticed your first Kingfisher." Works offline (uses local history).
- **Done when:** a gentle memory surfaces from past sightings, offline-capable.

### 2h. Calmer celebrations  *(small)*
- [ ] Confetti only for a *first* bird (not every log); respect `prefers-reduced-motion`.
- **Done when:** celebrations are rare, meaningful, and accessibility-safe.

---

## Phase 3 — Technical health (make it app-ready)

Goal: survivable code and resilient runtime before wrapping it as a native app.

### 3a. Resilience against third-party breakage  *(medium)*
- [ ] Wrap every external API call with graceful fallback + a user-visible-but-calm failure state
      (CARTO taught us this). Candidates: iNat, eBird, Nominatim, Wikipedia, Xeno-canto, geolocators.
- [ ] Add a tiny config block at top of file for all endpoints/keys (one place to swap).
- **Done when:** any single external service failing never white-screens or spams errors.

### 3b. Offline-first basics  *(medium — also required for App Store 4.2)*
- [ ] Cache the life list, last location, and recently-seen bird photos for offline viewing.
- [ ] App opens and is useful with no connection (life list, profile, cached photos).
- **Done when:** airplane-mode launch still shows your birds.

### 3c. Split the monolith *(large — do incrementally, optional before launch)*
- [ ] Extract CSS → `styles.css`, JS → a few modules (`data.js`, `id.js`, `sync.js`, `ui.js`).
- [ ] Keep it buildless (plain `<script type="module">`) to avoid toolchain overhead.
- **Done when:** no single file >~2k lines; a change touches one concern at a time.

### 3d. Minimal smoke test  *(small)*
- [ ] A single script that loads the page headless and asserts "no console errors, key functions defined."
- **Done when:** one command tells you the app at least boots cleanly.

---

## Phase 4 — Ship to the App Store 🎯

Goal: Birden live on iOS. Prereq: Phases 1–2 done (no broken/embarrassing features),
3b (offline) done to clear Apple's 4.2 "minimum functionality" bar.

### 4a. Native shell with Capacitor  *(medium)*
- [ ] Add Capacitor; point it at the existing HTML as the web asset (bundled, offline).
- [ ] Swap web APIs for native plugins: Geolocation, Camera, Local/Push Notifications, Haptics.
- [ ] Confirm it runs in the iOS Simulator (we can drive this from here).
- **Done when:** the app runs as a native build in the Simulator with native location/camera.

### 4b. Store assets & compliance  *(medium)*
- [ ] App icon set + splash screen (you have `birden_logo_*` already).
- [ ] **Privacy policy** (hosted page) — mandatory: covers accounts (username only), location, camera, mic.
- [ ] **App Privacy "nutrition label"** answers in App Store Connect.
- [ ] Info.plist usage strings for location / camera / microphone / notifications.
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

## Reference — current stack (so future-me remembers)
- **Single file:** `birden_v76.html` (also copied to `index.html` for Netlify root).
- **Hosting:** GitHub `miggytennakoon/Birden` → Netlify auto-deploy (`birden-app.netlify.app`).
- **Backend:** Supabase project `lkbwrphnwanvwgcjkmjd` (Mumbai) — profiles, sightings, bird_info_cache, friendships.
- **Photo ID:** iNaturalist Computer Vision (location-biased). **Sound ID:** BirdNET on HF Space (to fix/cut).
- **Data:** eBird (nearby/radar), iNaturalist (photos), Wikipedia (bird info), Xeno-canto (audio), Nominatim (geocode).
- **Map:** Leaflet + OpenStreetMap tiles.
