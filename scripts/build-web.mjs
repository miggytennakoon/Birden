// Build the Capacitor web asset dir (www/) from the single-file app.
// Birden is deliberately buildless: the "build" is just copying the self-contained
// index.html + service worker into www/, which capacitor.config.json points at as
// webDir. Run before `npx cap sync`. (npm run build:web / cap:sync do this for you.)
import { mkdirSync, copyFileSync, rmSync, existsSync, cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const www = join(root, 'www');

// Files that make up the web app shell. index.html is the entry; sw.js is the
// offline service worker. vendor/ holds Leaflet, Supabase JS, html2canvas and the
// fonts, served locally so the native app works offline (no CDN, no service worker).
const ASSETS = ['index.html', 'sw.js'];
const DIRS = ['vendor', 'data'];

rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });

for (const name of ASSETS) {
  const src = join(root, name);
  if (!existsSync(src)) {
    console.error(`[build-web] missing asset: ${name}`);
    process.exit(1);
  }
  copyFileSync(src, join(www, name));
  console.log(`[build-web] copied ${name} -> www/${name}`);
}
for (const d of DIRS) {
  const src = join(root, d);
  if (!existsSync(src)) { console.error(`[build-web] missing dir: ${d}`); process.exit(1); }
  cpSync(src, join(www, d), { recursive: true });
  console.log(`[build-web] copied ${d}/ -> www/${d}/`);
}
console.log('[build-web] done. webDir "www" is ready for `npx cap sync`.');
