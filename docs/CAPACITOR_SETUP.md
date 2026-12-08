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
- `scripts/build-web.mjs` — copies `index.html` + `sw.js` into `www/` (our buildless
  "build"; `www/` is git-ignored).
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
- (Local notifications don't need a plist string; permission is requested at runtime.)
- (No microphone string — Sound ID is cut for v1.)

## What's wired vs. still to wire

**Wired now** (feature-detected, web fallback intact):
- Geolocation → native CoreLocation via a `navigator.geolocation` shim (covers
  `tryGPS`, `gpsLocate`, and the radar locate automatically).
- Haptics → light tap on logging a bird (falls back to `navigator.vibrate` on web).
- Splash screen hide + status-bar style on launch.

**Next increment** (add once the shell runs on a device/Simulator — easier to verify
there):
- Camera → route the "Identify a bird" photo capture through `@capacitor/camera`
  (`Camera.getPhoto`) on native, feeding the same iNaturalist CV path.
- Local notifications → the birding-time nudges via `@capacitor/local-notifications`
  (request permission, schedule) instead of the web Notification API.

## Verify (the Simulator run can be driven from a Claude session with Xcode present)

Once `ios/` exists and builds, a Claude Code session on a Mac with Xcode can launch it
in the Simulator and screenshot to confirm native location/camera prompts appear —
that's the BLUEPRINT 4a "done when" bar.
