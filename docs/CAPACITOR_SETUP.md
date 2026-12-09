# Capacitor iOS — setup & build runbook

This is the **native build**, which must run on a Mac with full **Xcode** installed
(the dev environment where this was scaffolded only had the Command Line Tools, so
`cap add ios`, CocoaPods, and the Simulator couldn't run there).

## What's already in the repo (done on the `phase-4` branch)

- `package.json` — Capacitor core + CLI + iOS + plugins (geolocation, camera,
  haptics, local-notifications, status-bar, splash-screen, app). Versions are
  Capacitor **6.x** ranges; run `npm install` to lock them (or upgrade — see below).
- `capacitor.config.json` — appId `app.birden.mobile`, appName `Birden`,
  `webDir: "www"`, light splash/status-bar matching the app background `#F7F4EF`.
- `scripts/build-web.mjs` — copies `index.html`, `sw.js` and `vendor/` into `www/` (our
  buildless "build"; `www/` is git-ignored).
- `vendor/` (v81) — Leaflet, Supabase JS, html2canvas and the Lora/DM Sans fonts, served
  locally. The service worker never runs inside the native app, so nothing may come from a
  CDN; `tests/native-offline.spec.mjs` fails if an `https://` script or stylesheet comes back.
- Web-side integration in `index.html` / `birden_v78.html` (the `BirdenNative` block
  + a `navigator.geolocation` shim) — **dormant on web, active only in the native
  webview**. Verified it doesn't change the web/PWA behaviour.

## One-time prerequisites (your Mac)

```bash
xcode-select --install          # if needed; better: install full Xcode from the App Store
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
sudo gem install cocoapods      # or: brew install cocoapods
```

## Generate and run the iOS app

```bash
cd /path/to/Birden
npm install                     # resolves package.json (writes package-lock.json)
npm run cap:add:ios             # build:web → cap add ios → cap sync ios
npm run cap:open:ios            # opens ios/App/App.xcworkspace in Xcode
```

In Xcode: pick a Simulator (e.g. iPhone 15) and press ▶. For a device build you'll
need the Apple Developer account + a signing team (Phase 4c).

After any change to `index.html`: `npm run cap:sync` (rebuilds `www/` and copies it
into the native project).

> **Upgrade to Capacitor 7 (optional):** if you'd rather be on the latest major,
> `npm install @capacitor/core@latest @capacitor/cli@latest @capacitor/ios@latest`
> and the plugins `@latest`, then `npm run cap:add:ios`. The web-side code uses only
> the stable `window.Capacitor.Plugins.*` bridge, so it's unaffected by the major.

## Info.plist usage strings (add in Xcode, under ios/App/App/Info.plist)

Native permission prompts need honest descriptions:

- `NSLocationWhenInUseUsageDescription` —
  "Birden uses your location to show birds being seen near you."
- `NSCameraUsageDescription` —
  "Birden uses the camera so you can photograph a bird to identify it."
- `NSPhotoLibraryUsageDescription` —
  "Birden lets you choose a bird photo from your library to identify it."
- (Local notifications don't need a plist string; permission is requested at runtime.)
- (No microphone string — Sound ID is cut for v1.)

## What's wired vs. still to wire

**Wired now** (feature-detected, web fallback intact):
- Geolocation → native CoreLocation via a `navigator.geolocation` shim (covers
  `tryGPS`, `gpsLocate`, and the radar locate automatically).
- Haptics → light tap on logging a bird (falls back to `navigator.vibrate` on web).
- Splash screen hide + status-bar style on launch.
- Camera (v81) → "Take a photo" uses `Camera.getPhoto({source:"PROMPT"})`, and "Choose
  from library" uses `source:"PHOTOS"`. Either way the photo goes into the same
  iNaturalist photo-ID path (`handleImg`). If you cancel, nothing happens.
- Local notifications (v81) → the dawn/dusk nudges are real scheduled notifications
  (ids 1001/1002), via the `Notif` layer. The bell requests permission. The web keeps
  its `Notification` API, and every use of it is guarded, so nothing throws in the
  web view.
- No microphone anywhere (Sound ID code removed in v81).

**Still to verify on a device/Simulator:** the permission prompts, a notification
actually firing, and the pack storage test below.

## Pack storage on iOS (offline regions)

Offline packs live in IndexedDB inside WKWebView. iOS can clear web-view storage under
storage pressure, even after `navigator.storage.persist()`. After each pack download the
app logs a line like
`[Birden] pack GB saved · storage persisted=true · used 68.4 MB of …`
(Safari → Develop → Simulator → Birden → Console).

To test whether packs get cleared:
1. In the Simulator, download a pack (e.g. Sri Lanka) in Profile → Offline regions.
2. Quit the app (swipe it away), then relaunch with airplane mode on. Check the saved birds are still there.
3. Simulate storage pressure: fill the Simulator's disk (e.g. drag a few large video
   files into Photos), or use *Device → Erase* on a spare simulator for a baseline. Relaunch.
4. If packs vanish, the fix is a native store via `@capacitor/filesystem` (not built yet).

## Verify (the Simulator run can be driven from a Claude session with Xcode present)

Once `ios/` exists and builds, a Claude Code session on a Mac with Xcode can launch it
in the Simulator and screenshot to confirm native location/camera prompts appear —
that's the BLUEPRINT 4a "done when" bar.
