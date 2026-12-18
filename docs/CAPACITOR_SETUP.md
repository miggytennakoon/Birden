# Capacitor iOS — setup & build runbook

This is the **native build**. It needs a Mac with full **Xcode 26**. Capacitor 9 uses
Swift Package Manager (`ios/App/CapApp-SPM`), so there is no CocoaPods step and no Pods/.
`ios/` is committed (since v83); build output, `App/App/public` and the copied
`capacitor.config.json` are ignored by `ios/.gitignore`.

## What's already in the repo (done on the `phase-4` branch)

- `package.json` — Capacitor core + CLI + iOS + plugins (geolocation, camera,
  haptics, local-notifications, status-bar, splash-screen, app). Capacitor **9.x**
  (core/ios/cli 9.1), plus `@capacitor/assets` and `playwright` as dev dependencies.
- `ios/App/App/Info.plist` — location-when-in-use, camera and photo-library strings
  (no microphone).
- `assets/icon-only.png` + `assets/logo.png` — sources for the icon and splash, generated with
  `npx capacitor-assets generate --ios --iconBackgroundColor '#F7F4EF' --splashBackgroundColor '#F7F4EF' --logoSplashScale 0.35`
  (same for the `Dark` variants).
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

## After changing `capacitor.config.json`

Native settings (for example the SplashScreen plugin: since v86 `launchAutoHide: false`,
`launchFadeOutDuration: 400`) are copied into the iOS project only by a sync. Run
`npx cap sync ios` (or `npm run cap:sync`) before building in Xcode, or the old values stay.
Because auto-hide is off, the web app must call `SplashScreen.hide()`: `BirdenNative.boot()`
does it once the intro overlay has painted. `launchShowDuration` does not apply while
auto-hide is off, so if the page ever fails to load the splash would stay up.

**Launch screen (v88):** `LaunchScreen.storyboard` is a cream view with one `Splash-logo`
image (200 pt wide, centred on the Safe Area); the web intro centres the same 200 px logo in
the viewport, which is the safe area because of `contentInset: "always"`. The old `Splash`
image set stays in the catalogue but is unused. **After editing the storyboard, delete
Birden from the phone once before reinstalling** (iOS caches launch screens), then
`npx cap sync ios` and build.

## Checking vibration and notifications on the phone (v89)

1. `npx cap sync ios`, then build from Xcode. The Simulator has no haptics; use the phone.
2. **Profile → Test vibration** plays two soft taps, even if Gentle vibrations is off. If the
   app says it sent them and you felt nothing, check iOS Settings → Sounds & Haptics →
   System Haptics. "Vibration isn't available here" means the plugin isn't in the build.
3. Turn on **Profile → Notifications**. iOS asks for permission only at this point. The row
   shows the next time iOS really has scheduled (`LocalNotifications.getPending()`).
4. **Send a test notification**, then go to the Home Screen within 5 seconds. **Birden must be
   in the background to see the banner.**
5. If it was refused, the row says "Blocked in iOS Settings" with a button to open them
   (`app-settings:`; the App plugin has no `openUrl` in Capacitor 9).

## One-time prerequisites (your Mac)

```bash
xcode-select --install          # if needed; better: install full Xcode from the App Store
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
```

## Generate and run the iOS app

```bash
cd /path/to/Birden
npm install                     # resolves package.json (writes package-lock.json)
npm run cap:sync                # build:web → copy into ios/ (ios/ is already committed)
npm run cap:open:ios            # opens ios/App/App.xcodeproj in Xcode
```

In Xcode: pick a Simulator (e.g. iPhone 17 Pro Max) and press ▶. For a device build:
App target → **Signing & Capabilities** → tick *Automatically manage signing* → choose your
**Team** (bundle id `app.birden.mobile`).

Notes: geolocation is shimmed in `<head>` (v83) so the very first location call goes to the
native plugin; without it WKWebView shows a "localhost would like to use your location" prompt.
Don't use `Camera.getPhoto`: it is deprecated in Capacitor 9, and on iOS it refuses to run unless
`Info.plist` has `NSPhotoLibraryAddUsageDescription`. Use `takePhoto` / `chooseFromGallery`.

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
- Haptics → a short vibration on logging a bird (v96: `vibrate()` only) (falls back to `navigator.vibrate` on web).
- Splash screen hide + status-bar style on launch.
- Camera (v81) → "Take a photo" uses `Camera.takePhoto`, and "Choose
  a photo" uses `Camera.chooseFromGallery` (not the older `getPhoto`, which fails here). Either way the photo goes into the same
  photo-ID path (`handleImg`: crop, then Claude). If you cancel, nothing happens.
- Local notifications (v81) → the daily reminder (v91, was dawn/dusk) is a real scheduled notification
  (ids 1101–1107), via the `Notif` layer. Turning it on requests permission. The web keeps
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

## Testing "Share → Birden" for eBird data (v84)

Birden registers as an *Alternate* handler for zip/csv files (`CFBundleDocumentTypes` in
`ios/App/App/Info.plist`, `LSSupportsOpeningDocumentsInPlace = NO`, so iOS copies the file
into the app's Inbox).

1. Get a MyEBirdData zip onto the phone: AirDrop it, or save it to Files (or use the real
   eBird email: *Get my eBird data* → eBird emails a link → download the zip).
2. In Files (or Mail), long-press the zip → **Share** → **Birden**.
3. Birden opens on My Birds with the eBird sheet and the import preview. Nothing is imported
   until you tap **Import**. A non-eBird file shows "That file doesn't look like eBird data."

The handler (`_nativeOpenSharedFile` in the `BirdenNative` block) listens for `appUrlOpen`
and checks `App.getLaunchUrl()` for a cold start, reads the file with
`@capacitor/filesystem`, passes it to `_ebImportBuffer`, then deletes the Inbox copy.
