# Aryanzz Downloader V3
Independent test workspace. No V2 JavaScript, social player, scraper, account, or Railway backend is used here.

- Tautan: independently verified open originals, CORS-enabled HTTPS files (up to 48 MiB), or local files. Social-page URLs are not confused with downloadable files.
- Cari Judul: searches the included authorized catalog, not all social-platform titles.
- Playlist: local queue of up to 12 individual links. No remote playlist extraction.
- For the catalog the Worker only fetches pinned originals, checks size and SHA-256, and delivers an inline source or a separate attachment with Range support. Other URL checks run in the browser without sending entered links to the Aryanzz server.
- Original MP3/FLAC/MP4 downloads do not change quality. Local MP3 conversion to 128/192/256/320 kbps uses LAME in a separate worker when the browser can decode the source track, with a 48 MiB and 10-minute cap. It does not extract restricted social streams.
- Run local: `npm ci && npm run dev`; test: `node --test tests/worker.test.mjs`; separate Cloudflare preview config is `wrangler.toml`. Do not redirect production to this workspace until the release scope and real-origin matrix are signed off.

Public original credits are shown beside each asset.

Build with `npm ci && npm run build` before a Workers preview. The replaceable LAME module is @breezystack/lamejs 1.2.7, LGPL-3.0, from https://github.com/breezystack/lamejs (unmodified). Its build entry is `build.mjs`, which only copies the encoder and its notice into the static assets. Upstream LAME: https://lame.sourceforge.io/.

### Release verification

Build first with `npm ci && npm run build`. With Chromium, FFmpeg, FFprobe and Playwright available, run
`NODE_USE_ENV_PROXY=1 PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs CHROMIUM_PATH=/path/to/chromium node tests/live-browser.mjs`.
The live test fetches authorized Blender, NASA and Xiph originals, checks saved bytes and decodes the files. Its social checks deliberately prove the supported unavailable state, not a successful extraction from those platforms. Treat an upstream error or an unverified Android device as open evidence, not a passed release.

### Platform link checks

V3 recognizes legacy platform host names without loading the V2 extractors. A recognized link is not a download guarantee. One verified publisher mapping is available: the official Blender Sintel **trailer** YouTube post opens the separately hosted CC BY original from Blender. The full film link does not get silently substituted with the trailer. This does not enable generic YouTube or social downloading.

Run the V3 legacy-domain and authorized publisher link matrix with the same browser settings:
`NODE_USE_ENV_PROXY=1 PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs CHROMIUM_PATH=/path/to/chromium node tests/platform-matrix.mjs`.
A passing host matrix proves detection and honest no-file states, not download support for those hosts.
