// v81 — native-ready offline shell:
//   A. no CDN: index has no https:// <script src> or stylesheet <link>; vendor files exist
//   B. boots with ALL external hosts blocked (fonts, map lib, Supabase, html2canvas local)
//   C. no Notification API (like iOS WKWebView): nothing throws
//   D. native (faked Capacitor): Local Notifications schedules the daily reminder (v91) for the future
//   E. native camera: Camera.takePhoto / chooseFromGallery → same photo-ID path (handleImg)
//   F. Sound ID gone: no getUserMedia / MediaRecorder / BirdNET in the file
// Run: node tests/native-offline.spec.mjs   (server on :8777 serving repo root)
import pkg from 'playwright';
import { readFileSync, existsSync } from 'fs';
const { chromium } = pkg;
const FILE = 'index.html';
const BASE = 'http://localhost:8777/' + FILE;
const root = new URL('../', import.meta.url);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYPgPAAEDAQAIicLsAAAAAElFTkSuQmCC', 'base64');

const run = async () => {
  const src = readFileSync(new URL(FILE, root), 'utf8');
  const results = {};

  // ---- A + F: static checks ----
  results.A_noRemoteScripts = !/<script[^>]+src=["']https?:/i.test(src);
  results.A_noRemoteStyles = !/<link[^>]+rel=["']stylesheet["'][^>]*href=["']https?:|<link[^>]+href=["']https?:[^>]*rel=["']stylesheet/i.test(src);
  results.A_vendorFiles = ['vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'vendor/supabase.js', 'vendor/html2canvas.min.js', 'vendor/fonts.css', 'vendor/fonts/lora-latin-400-normal.woff2', 'vendor/fonts/dm-sans-latin-400-normal.woff2']
    .every(f => existsSync(new URL(f, root)));
  results.F_noMicrophone = !/getUserMedia|MediaRecorder|birdnet|BIRDNET|openFTB|toggleSoundID/.test(src);
  results.F_noRareNotify = !/maybeNotifyRareBird/.test(src);
  results.F_songsHookKept = /_packAudioFor/.test(src);

  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));

  // ---- B + C: web, every non-local host blocked, no Notification API ----
  {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await ctx.route(u => !/^http:\/\/localhost:8777\//.test(u.href), r => r.abort());
    await page.addInitScript(() => {
      delete window.Notification;
      localStorage.setItem('birden_loc', JSON.stringify({ loc: { lat: 51.45, lng: -2.59, label: 'Bristol', cc: 'GB' }, locRegion: 'uk' }));
      localStorage.setItem('birden_ob_v', '78');
    });
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(async () => {
      const out = {};
      out.leaflet = typeof L !== 'undefined' && !!L.map;
      out.supabase = typeof supabase !== 'undefined' && !!supabase.createClient;
      out.html2canvas = typeof html2canvas === 'function';
      await document.fonts.ready;
      out.fonts = document.fonts.check('600 16px Lora') && document.fonts.check('400 14px "DM Sans"');
      out.noNotificationApi = typeof Notification === 'undefined';
      try {
        await onNotifBellTap(); await scheduleBirdingTimeNotifs();
        out.bellToast = document.getElementById('toast-msg')?.textContent || '';
        out.notifNoThrow = true;
      } catch (e) { out.notifNoThrow = String(e); }
      out.listed = allB.length > 0;
      return out;
    });
    results.B_bootsWithAllHostsBlocked = r.listed && errors.length === 0;
    results.B_libsLocal = r.leaflet && r.supabase && r.html2canvas;
    results.B_fontsLocal = r.fonts;
    results.C_noNotificationApiNoCrash = r.noNotificationApi && r.notifNoThrow === true && /aren't available/.test(r.bellToast);
    results._errorsWeb = errors;
    await ctx.close();
  }

  // ---- D + E: faked native (Capacitor bridge + plugins) ----
  {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await ctx.route(u => !/^http:\/\/localhost:8777\//.test(u.href), route => {
      const url = route.request().url();
      if (/sunrise-sunset/.test(url)) {
        const now = Date.now();
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ status: 'OK', results: { sunrise: new Date(now - 3 * 3600e3).toISOString(), sunset: new Date(now + 5 * 3600e3).toISOString() } }) });
      }
      return route.abort();
    });
    await page.route('**/fake-photo.png', r => r.fulfill({ contentType: 'image/png', body: PNG }));
    await page.addInitScript(() => {
      delete window.Notification;
      localStorage.setItem('birden_loc', JSON.stringify({ loc: { lat: 51.45, lng: -2.59, label: 'Bristol', cc: 'GB' }, locRegion: 'uk' }));
      localStorage.setItem('birden_ob_v', '78');
      window.__ln = { scheduled: [], cancelled: [], perm: 'prompt' };
      window.__cam = { calls: [] };
      window.Capacitor = {
        isNativePlatform: () => true,
        Plugins: {
          LocalNotifications: {
            checkPermissions: async () => ({ display: window.__ln.perm }),
            requestPermissions: async () => { window.__ln.perm = 'granted'; return { display: 'granted' }; },
            schedule: async ({ notifications }) => { window.__ln.scheduled.push(...notifications); return {}; },
            cancel: async ({ notifications }) => { window.__ln.cancelled.push(...notifications); },
          },
          Geolocation: {
            getCurrentPosition: async () => { window.__geoCalls = (window.__geoCalls || 0) + 1; return { coords: { latitude: 51.45, longitude: -2.59, accuracy: 10 }, timestamp: Date.now() }; },
          },
          StatusBar: { setStyle: async (o) => { window.__sbStyle = o.style; } },
          SplashScreen: { hide: async () => {} },
          Camera: {
            takePhoto: async () => { window.__cam.calls.push('take'); return { webPath: location.origin + '/fake-photo.png' }; },
            chooseFromGallery: async (o) => { window.__cam.calls.push('choose' + o.mediaType); return { results: [{ webPath: location.origin + '/fake-photo.png' }] }; },
            // the real plugin rejects this one: Info.plist has no NSPhotoLibraryAddUsageDescription
            getPhoto: async () => { throw new Error('You are missing NSPhotoLibraryAddUsageDescription in your Info.plist file.'); },
          },
        },
      };
    });
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    const r = await page.evaluate(async () => {
      const out = { native: !!window.BirdenNative?.on, geoShimEarly: window.__birdenGeoShim === true, geoCalls: window.__geoCalls || 0, sbStyle: window.__sbStyle };
      // v91: the bell opens the reminder picker → Turn on → permission → the next weekdays at 12:30
      await onNotifBellTap();
      await nudgeSave();
      await new Promise(r => setTimeout(r, 600));
      const sch = window.__ln.scheduled;
      out.ids = sch.map(n => n.id).sort();
      out.allFuture = sch.length > 0 && sch.every(n => new Date(n.schedule.at).getTime() > Date.now());
      out.lunchtime = sch.length > 0 && sch.every(n => { const d = new Date(n.schedule.at); return n.id >= 1101 && n.id <= 1107 && d.getHours() === 12 && d.getMinutes() === 30 && d.getDay() > 0 && d.getDay() < 6; });
      out.bellActive = document.getElementById('notif-bell')?.classList.contains('active') ?? null;
      // Camera
      triggerCamera();
      await new Promise(r => setTimeout(r, 1500));
      
      out.cropReady = document.getElementById('ai-step-crop').style.display === 'block';
      triggerUpload(); await new Promise(r => setTimeout(r, 800));
      out.cropReady &&= document.getElementById('ai-step-crop').style.display === 'block';
      out.camCalls = window.__cam.calls;
      out.aiOpen = document.getElementById('ai-modal').classList.contains('open');
      return out;
    });
    results.D_nativeDetected = r.native;
    results.D_geoShimInstalledInHead = r.geoShimEarly && r.geoCalls > 0;
    results.D_statusBarDarkText = r.sbStyle === 'LIGHT';
    results.D_reminderScheduled = r.ids.length >= 4 && r.allFuture;
    results.D_weekdaysAtLunch = !!r.lunchtime;
    results.E_nativeCamera = JSON.stringify(r.camCalls) === '["take","choose0"]' && r.aiOpen;
    results.E_photoReachesPhotoID = r.cropReady;
    results.DE_noPageErrors = errors.length === 0;
    results._errorsNative = errors;
    await ctx.close();
  }

  await browser.close();
  const errs = { web: results._errorsWeb, native: results._errorsNative };
  delete results._errorsWeb; delete results._errorsNative;
  console.log(JSON.stringify({ results, errs }, null, 2));
  const pass = Object.values(results).every(Boolean);
  console.log(pass ? '\n✅ NATIVE OFFLINE PASSED' : '\n❌ NATIVE OFFLINE FAILED');
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
