# Downloader Next • preview
Open /downloader-next.html on this branch's Worker preview. No navigation, service worker, tool catalog, production deploy or legacy code is changed. Uses existing same-origin public APIs; no new providers or credentials.

Link, title search, and individual playlist items converge on a single check → select → receive → validate → handoff flow. No batch downloads. The preview caps in-memory downloads at 96 MiB, rejects unknown totals and truncated bodies, checks source signature, checks MP4 height when shown, and verifies fixed original manifests by SHA-256. It does not upscale, relabel audio as MP3, or imply a creator allows downloads based on an embed. Public audio comes in its actual checked format. Photo candidates verify on Save; displays at most 12 per album. LIVE requires a published archive. External limits remain.

Run from repo root:
- node tests/downloader-next-discovery.mjs
- node tests/downloader-next-playlist.mjs
- ARYANZZ_TAP_PLAYWRIGHT=<module path> ARYANZZ_CHROMIUM_PATH=<executable> node tests/downloader-next-browser.mjs (requires ffmpeg)

Before cutover: test on physical Android, verify public-source behavior and restart/abort, add the legacy exact bitrate conversions and remaining gallery/media support, confirm coverage and attribution. Never replace production solely on fixture success.
