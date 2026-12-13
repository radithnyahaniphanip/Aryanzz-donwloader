# Downloader Next • preview
Open /downloader-next.html on this branch's Worker preview. No navigation, service worker, tool catalog, production deploy or legacy code is changed. Uses existing same-origin public APIs; no new providers or credentials.

Link, title search, and individual playlist items converge on a single check → select → receive → validate → handoff flow. No batch downloads. The preview caps in-memory downloads at 96 MiB, rejects unknown totals and truncated bodies, checks source signature, checks MP4 height when shown, and verifies fixed original manifests by SHA-256. It does not upscale, relabel audio as MP3, or imply a creator allows downloads based on an embed. Public audio comes in its actual checked format. Photo candidates verify on Save; displays at most 12 per album. LIVE requires a published archive. External limits remain.

Run from repo root:
- node tests/downloader-next-discovery.mjs
- node tests/downloader-next-playlist.mjs
- ARYANZZ_TAP_PLAYWRIGHT=<module path> ARYANZZ_CHROMIUM_PATH=<executable> node tests/downloader-next-browser.mjs (requires ffmpeg)

Before cutover: test on physical Android, verify public-source behavior and restart/abort, extend exact bitrate conversions beyond the scoped open source and add remaining gallery/media support, confirm coverage and attribution. Never replace production solely on fixture success.

## Licensed audio conversion
The exact original Sintel trailer FLAC (verified manifest and SHA-256) now offers 128, 192, 256, and 320 kbps CBR MP3. Encoder and original source attribution are embedded; the UI also links licensing for the unmodified LAME.js 1.2.1 distribution. The encoder runs on the device in a cancellable Web Worker. The application checks exact bitrate and complete browser decoding before any download. No MP3 transcode is offered for other sources by this change. Original FLAC download remains available.

Optional browser test: set NEXT_TEST_FLAC and NEXT_TEST_MANIFEST to the exact open-audio file and manifest, set the Playwright/Chromium variables above, and run `node tests/downloader-next-mp3-browser.mjs`. Add NEXT_TEST_LIVE=1 for the deployed preview. It independently checks the output with FFmpeg and ffprobe.

## Bounded transfer recovery (13 December 2026)
Shared link, title and individual playlist transfer: a 20-second total header budget, at most one retry for explicit 502/503/504 without Retry-After, no retry on 429 or authorization failure, 12-second no-data deadline, cancellation even if a reader fails to settle, and safe integer size validation before allocation. Overall transfer budget remains ten minutes to allow larger valid files. The 96 MiB preview cap stays. File signature, length, existing MP4 resolution and required TikTok audio checks, and exact licensed MP3 validation are not relaxed. No new extraction provider or bitrate conversion for unverified sources. Run `node --test tests/downloader-next-bounded-transfer.mjs`. Six tests passed locally with copied helper code and synthetic responses/streams under Node 22; full branch/browser/live platform matrix has not been run. No production cutover. Live quality and speed depend on authorized source availability, provider limits, bandwidth, and processing capacity.

## Whole-platform diagnostics
The PR validation workflow now runs the Downloader Next unit/platform suite and Android-sized Chromium browser fixtures for this branch. It also runs the existing read-only production provider matrix and uploads `aryanzz-live-platform-matrix`. The matrix reports actual catalog coverage: individually configured providers, aliases, and generic auto-detect entries are listed separately. For media candidates it checks the server-side format/signature probe and a bounded first-chunk GET of the same-origin download proxy; this is not a complete file download or a claim that every catalog entry is supported. Generic `aio` entries remain unverified unless a real public sample is available. No production deployment is triggered by this PR.
