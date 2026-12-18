# Phase 4 execution plan — ship Birden to the App Store

> **History, written around v78.** Kept for the record. For what is true now, see `CONTEXT.md` section 0.

Expands the BLUEPRINT Phase 4 skeleton into concrete steps, flags what needs **your**
decision or Apple account, and sequences the work. Prereqs (Phases 1–3) are done;
offline (3b) clears Apple Guideline 4.2.

## Decisions needed before any code (please answer when back)

1. **Bundle identifier** — e.g. `app.birden.ios` or `com.<you>.birden`. Needs to match
   your Apple Developer account. _(blocker for 4a)_
2. **Display name & category** — "Birden"; App Store category (Lifestyle vs
   Health & Fitness — BLUEPRINT leans either).
3. **Apple Developer Program** — enrolled? ($99/yr, your action; blocker for signing).
4. **Level ladder** (see AUDIT §2) — keep "Master Birder"-style ranks, soften, or hide?
   Worth settling before store screenshots.
5. **Account deletion** — App Store requires apps with sign-in to offer account/data
   deletion. Decide the mechanism (in-app button hitting Supabase vs email request).

## 4a. Native shell with Capacitor

**Approach that fits the single-file convention:** Capacitor wraps a `www/` web
directory. Keep `index.html` (+ `sw.js`, logo assets) as the web asset — no bundler,
no framework. The repo stays buildless; Capacitor just adds an `ios/` native project
and a tiny `capacitor.config.*`.

Steps (run after the v78 base exists and decisions above are made):
1. `npm init -y` (if no package.json) and add Capacitor:
   `npm i @capacitor/core @capacitor/cli @capacitor/ios`.
2. `npx cap init Birden <bundle-id> --web-dir=.` (or point `webDir` at a `www/` copy —
   decide whether to serve the repo root or a copied folder; a copied `www/` keeps
   native noise out of the web root).
3. Native plugins to add and wire (swap the web fallbacks, keep them for the PWA):
   - `@capacitor/geolocation` → replace `navigator.geolocation` calls in `tryGPS`/`gpsLocate`.
   - `@capacitor/camera` → the "Identify a bird" photo path (currently file input → iNat CV).
   - `@capacitor/local-notifications` (+ push later) → the birding-time nudges.
   - `@capacitor/haptics` → light taps on log/confetti (respect `prefers-reduced-motion`).
   - `@capacitor/app` + `@capacitor/status-bar` + `@capacitor/splash-screen` for polish.
4. Feature-detect: `if (Capacitor.isNativePlatform())` use native plugin, else the
   existing web API — so the same `index.html` still works as the PWA.
5. `npx cap add ios` → `npx cap sync` → open in Xcode / run in Simulator.

**Verifiable here:** the iOS Simulator can be driven from this environment, so once the
`ios/` project builds, I can launch it, screenshot, and confirm native location/camera
prompts appear. Enrolment/signing (4c) is **not** needed just to run in the Simulator.

**Risk — "thin wrapper" (Guideline 4.2):** our mitigations are offline-first (3b),
native geolocation/camera/notifications/haptics, and the on-device describe-ranking ID
aid. Lead with those in the review notes.

## 4b. Store assets & compliance

- **Icon + splash:** generate from the existing `birden_logo_*`. Produce the full iOS
  icon set (use `@capacitor/assets` or an icon generator) + splash. _(I can prep the
  source SVG/PNG and the generator config; final 1024² icon is a design call.)_
- **Privacy policy:** draft is in `docs/PRIVACY.md` — needs your review, the TODO
  fields, and **hosting at a public URL** (App Store Connect requires a link; the
  Netlify site can host `/privacy`).
- **App Privacy "nutrition label":** answers map to `PRIVACY.md` — location (approx,
  linked to account only if synced), user content (photos→iNat), identifiers
  (username). No tracking, no ads.
- **Info.plist usage strings** (clear, honest): `NSLocationWhenInUseUsageDescription`,
  `NSCameraUsageDescription`, (mic only if Sound ID returns — it's cut for v1),
  and notifications.
- **Screenshots:** 6.5" + 5.5"; drive the Simulator to capture Discover, a bird detail,
  My Birds, Reflections. Description + keywords draft — I can write these.

## 4c. Account & enrolment _(your action, external)_

- Enrol in Apple Developer Program.
- Xcode: signing team, certificates, provisioning profile → archive a signed build.

## 4d. TestFlight → Review → Launch

- Upload to TestFlight, test on a real device (the device-only checks in AUDIT §4).
- Address any thin-wrapper feedback.
- Submit; respond to rejections.

## What I can safely do autonomously now (no account, no PR conflicts)

- ✅ This plan, the privacy draft, and the audit (done).
- Next, if you want (all new files, no `v77` edits): draft the **App Store listing
  copy** (description/keywords/subtitle), the **review notes**, and a **web app
  manifest** (`manifest.webmanifest`) + icon source so Birden is an installable PWA —
  though the manifest `<link>` tag does touch `index.html`, so I'd hold that one line
  until v78 to avoid clashing with PRs #2/#3.

## Sequencing summary

```
merge PR #1,#2,#3 → cut v78 → apply AUDIT ethos fixes (E1–E3) →
decisions (bundle id, dev account, level ladder) → 4a Capacitor + native plugins →
4b assets/compliance → 4c enrol/sign → 4d TestFlight → review → launch
```
