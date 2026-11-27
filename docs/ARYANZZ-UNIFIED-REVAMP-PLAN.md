# ARYANZZ Unified Revamp — Engineering Plan
Date: 2026-11-27
Target: ARYANZZ Downloader V2 production on Cloudflare Workers

## Non-negotiable release rules
- Preserve the current production `main` branch while work is developed on `revamp/aryanzz-unified-workspace-2026-11`.
- Do not claim a feature is working until its backend, UI state, error handling, and regression test are verified.
- Keep provider credentials server-side (Worker secrets); never expose tokens in browser bundles.
- Do not strip copyright notices, watermarks, ownership metadata, DRM, paywalls, login gates, or platform access controls.
- Downloads are enabled only for user-owned content, public-domain/appropriately licensed media, or sources whose terms/API explicitly permit downloading.
- Spotify catalog lookup/metadata and permitted playback may be integrated through official interfaces; no ripping or conversion of protected Spotify streams to MP3.
- Prefer in-app playback and downloads where technically and contractually supported; external navigation is not a substitute for a missing implementation.

## Workstreams

### A. ARYANZZ Tube
1. Separate long-form video and Shorts feeds, routes, component state, and aspect-ratio behavior.
2. Use official/authorized catalog APIs for search, channel details, playlists, thumbnails, durations, and metadata.
3. Use one player abstraction with native in-app playback, correct media source handling, captions where available, playback controls, and clear unsupported-source states.
4. Implement download queue with real byte progress when a downloadable response exposes content length/streaming; otherwise show indeterminate progress, never fabricated percentages.
5. Add library/history/favorites and resilient mobile background audio behavior where browser/platform policies allow it.
6. Add smoke/regression tests for search, feed separation, duration/metadata, playback errors, queue, and authorized download behavior.

### B. ARYANZZ AI
1. Consolidate provider adapters behind one server-side gateway and a normalized message/tool/file contract.
2. Preserve conversation context with explicit conversation IDs, bounded history, summaries, and provider-specific context limits.
3. Add streaming response events for status, reasoning phase (without exposing hidden chain-of-thought), tool progress, file processing, partial text, completion, and recoverable errors.
4. Build file ingestion with MIME/size validation, text extraction, structured spreadsheet/document parsing, image understanding, and explicit user consent before upload.
5. Add artifact generation/export for supported formats; return real files and report unsupported conversions honestly.
6. Add retries, timeouts, cancellation, usage metering, provider fallbacks, and security tests (prompt injection, file parsing, SSRF, secret leakage).

### C. Audio Finder
1. Split audio search from video/image search with dedicated filters and normalized metadata.
2. Search title, artist, album, and playlist only through authorized catalog/search interfaces.
3. Provide an in-site player and queue for sources that permit embedding/playback; respect source-origin restrictions and playback entitlements.
4. Enable MP3 export only for user uploads/owned audio, original generated audio, public-domain material, or licensed downloadable sources.
5. Add accurate track metadata, cover art, duration, queue persistence, and playback failure states.

### D. Experience and release
1. Mobile-first visual system, accessible controls, responsive layout, meaningful loading skeletons, and motion that respects reduced-motion preferences.
2. No dead controls or decorative fake progress.
3. Keep existing auth, D1, membership, billing, and unrelated tools stable unless a tested migration is required.
4. Run targeted tests first, then `npm test` and the release test suite; inspect deployment workflow and preview before production rollout.
5. Release only after acceptance checks pass; retain rollback to the prior production build.

## Acceptance checklist
- [ ] Tube long-form and Shorts are separate and correctly sized.
- [ ] Search metadata (duration, title, thumbnail, channel, playlist) is source-accurate.
- [ ] In-app playback works for supported sources and gives actionable errors otherwise.
- [ ] Download queue uses real progress and only permits authorized media.
- [ ] AI retains conversation context across multiple turns.
- [ ] AI streams status and text; cancellation/errors are handled.
- [ ] Uploaded files can be read and transformed into actual downloadable artifacts.
- [ ] Audio Finder search/player/queue work without requiring Spotify app navigation where official playback permits.
- [ ] Spotify-protected streams are not ripped or DRM-stripped.
- [ ] Mobile/desktop smoke tests pass; no regressions in auth, membership, billing, or PWA updates.

## Verification snapshot — 2026-11-28

The current candidate has passed the PR release suite, manual syntax validation, a stable-signed Android APK build, Android emulator install/launch/navigation/search smoke, the live production YouTube Home-feed probe, and the Cloudflare preview build. These results do not mean production deployment or every media path is complete.

Still pending: merge and production deployment; owner-side Google OAuth audience/verification configuration; physical-device checks; live MP4/MP3 transfer tests against an authorized source; and source-by-source Anime/Donghua playback verification. The CI live MP4/MP3 probes were skipped in this run.
