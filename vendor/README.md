# vendor/ — third-party files served locally

So the iOS app (no service worker) and the web app work offline with no CDN.
Fetched from the npm registry with `npm pack`; versions pinned:

| File | Package | Licence |
|---|---|---|
| leaflet/leaflet.js, leaflet.css, images/ | leaflet@1.9.4 | BSD-2 |
| protomaps/protomaps-leaflet.js, LICENSE | protomaps-leaflet@5.1.0 (draws the calm map inside Leaflet) | BSD-3 |
| html2canvas.min.js | html2canvas@1.4.1 | MIT |
| supabase.js (UMD) | @supabase/supabase-js@2.120.0 | MIT |
| flags/*.webp, LICENSE | flag-icons@7.10.0, redrawn in pencil and watercolour (v136) | MIT |
| fonts/*.woff2 + fonts.css | @fontsource/lora@5.3.1, @fontsource/dm-sans@5.3.1 (latin) | SIL OFL 1.1 |

To update: `npm pack <pkg>@<ver>`, copy the same files, bump the sw.js cache.
